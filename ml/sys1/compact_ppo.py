"""Self-play PPO for the small scorer (`compact.py`).

    .venv/bin/python -m sys1.compact_ppo --init checkpoints/compact-bc --out checkpoints/compact-ppo

The text scorer trains on a few hundred decisions a second against a policy
gradient whose noise scale is tens of thousands of decisions; this trainer
exists to spend samples instead. The small model plays both seats of most
games (`--rules` is the share against a rules agent, kept so the evaluations'
opponent stays in the mix), and both seats' decisions are trained on, so a
self-play game gives twice the data of a game against a frozen opponent.

Games are split into two groups that alternate: the GPU scores one group's
decisions while the bridge workers play the other's forward. Each decision
keeps the probability and value of the weights that chose it, so a game can
span an update; decisions more than `MAX_STALENESS` versions old are not
trained on. Rewards are the result alone, +1 or -1: see `ppo.outcome`.

Three game kinds share the slots: self-play, `--rules` against a rules agent,
and `--league` against a frozen checkpoint (`League`), the learner's seat
only. `--pilot-decks` narrows the decks the learner is trained piloting while
its opponents keep drawing from the whole pool: see `Rollouts.next_spec`.

A run can be stopped and continued: it writes `<out>/resume` after every
`--resume-every` iterations, and after the iteration in progress when it is
sent SIGTERM or SIGINT, and the same command run again continues from there
(`resume_identity`, `save_resume`).
"""

from __future__ import annotations

import argparse
import copy
import glob as globlib
import json
import math
import os
import queue
import shutil
import signal
import sys
import threading
import time
from functools import partial
from pathlib import Path

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
import numpy as np
from mlx.utils import tree_flatten, tree_map, tree_unflatten

from .card_text_encoder import CardTextEncoder, DEFAULT_MAX_LEN, encode_card_facts, encode_card_table
from .compact import (AUX_DIM, CARD_NUMBERS, CARD_VECTORS_FILE, COMPACT_VERSION, DATA, GLOBAL_NUMBERS, HIDDEN_INDICES, KINDS,
                      OPTION_NUMBERS, V2_ZONES, ZONES, CompactCorpus, CompactPolicy, CompactScorer, V6_ZONES, add_lora, cards_of,
                      check_version, collate, globals_of, kinds_of, known_cards, known_globals, known_options, known_zones, load_card_vectors,
                      load_widened, merge_lora, options_of, size_order, zones_of)
from .evaluate import catalog, deck_leaders, deck_variants, head_to_head, paired_difference, play_vs_rules, read_deck_list
from .ppo import gae, outcome
from . import timers
from .timers import timed


def learning_rate(schedule: str, iteration: int, iterations: int, peak: float, final: float, start: float, warmup: float) -> float:
    """The rate for `iteration` (from 1) of `iterations`.

    "onecycle" is Smith's one-cycle as PyTorch's `OneCycleLR` draws it: a
    cosine rise from `start` to `peak` over the first `warmup` share of the
    run, then a cosine fall to `final`. The rise is what lets a warm restart
    reach a peak it could not start at: a trained student's first updates at
    full rate overshoot the KL guard and spend the run's entropy.
    """
    t = (iteration - 1) / max(iterations - 1, 1)
    if schedule == "constant":
        return peak
    if schedule == "linear":
        return peak + (final - peak) * t
    if t < warmup:
        return start + (peak - start) * (1 - math.cos(math.pi * t / warmup)) / 2
    return final + (peak - final) * (1 + math.cos(math.pi * (t - warmup) / max(1 - warmup, 1e-9))) / 2


class League:
    """Frozen opponents for the learner, picked by prioritised fictitious
    self-play (AlphaStar's PFSP): member `m` is drawn with weight
    `(1 - P[learner beats m]) ** power`, so the games go to the opponents the
    learner has not yet beaten, and one it beats every time is left alone
    without being forgotten.

    P is read off the training games themselves, sampled play on both sides,
    as a decayed count with a uniform prior: the learner moves, so an old
    result should fade. Members are kept as policies, and one evicted while a
    game against it is in flight still finishes that game.
    """

    def __init__(self, rng, power: float = 2.0, decay: float = 0.995, size: int = 16):
        self.rng, self.power, self.decay, self.size = rng, power, decay, size
        self.members: dict[str, dict] = {}

    def add(self, name: str, policy, path: Path | None = None) -> None:
        # `path`, the member's checkpoint, is what a resumed run reloads it from.
        self.members[name] = {"policy": policy, "path": str(path.resolve()) if path else None, "wins": 0.0, "games": 0.0}
        if len(self.members) > self.size:
            # The one the learner beats most teaches least. The newcomer has
            # only its prior, so it is not the one judged.
            del self.members[max((n for n in self.members if n != name), key=self.win_rate)]

    def win_rate(self, name: str) -> float:
        m = self.members[name]
        return (m["wins"] + 1) / (m["games"] + 2)

    def pick(self) -> tuple[str, object]:
        names = list(self.members)
        weights = np.array([(1 - self.win_rate(n)) ** self.power for n in names])
        name = names[int(self.rng.choice(len(names), p=weights / weights.sum()))]
        return name, self.members[name]["policy"]

    def record(self, name: str, won: bool) -> None:
        if name in self.members:
            m = self.members[name]
            m["wins"] = m["wins"] * self.decay + won
            m["games"] = m["games"] * self.decay + 1

    def table(self) -> dict[str, list[float]]:
        return {n: [round(self.win_rate(n), 3), round(m["games"], 1)] for n, m in self.members.items()}

    def state(self) -> dict:
        # In order: `pick` draws an index into the members as they were added.
        return {"rng": self.rng.bit_generator.state,
                "members": [[n, m["path"], m["wins"], m["games"]] for n, m in self.members.items()]}

    def restore(self, state: dict, load) -> None:
        """The members, their results and the generator `state` recorded;
        `load` reads a member's policy back from its checkpoint."""
        self.rng.bit_generator.state = state["rng"]
        self.members = {name: {"policy": load(Path(path)), "path": path, "wins": wins, "games": games}
                        for name, path, wins, games in state["members"]}


class Rivals:
    """Deck adapters trained side by side as one another's opponents (`--rivals`).

    `root/<name>/builds.txt` holds each adapter's decks, and every run writes
    its adapter to `root/<name>/iter-NNNN` after each iteration. A frozen
    opponent on a rival's deck is that rival: its latest round with
    probability `latest`, otherwise one of the `keep` rounds before it or the
    base, so no adapter tunes itself to one version of a matchup. Round k
    waits for every rival's round k - 1, so which versions meet is fixed by
    the round rather than by which process ran faster.
    """

    def __init__(self, root: Path, base: Path, rng, latest: float = 0.5, keep: int = 4):
        self.root, self.rng, self.latest, self.keep = root, rng, latest, keep
        self.names = sorted(p.name for p in root.iterdir() if (p / "builds.txt").exists())
        self.of = {deck: name for name in self.names for deck in read_deck_list(root / name / "builds.txt")}
        base_policy = CompactPolicy(base)
        self.pool: dict[str, list[tuple[str, object]]] = {name: [("base", base_policy)] for name in self.names}
        # Games started against each rival version since the last log line.
        self.games: dict[str, int] = {}

    def advance(self, iteration: int) -> None:
        """The versions iteration `iteration` plays: every rival's up to round
        `iteration - 1`, read from disk, so a run resumed between rounds plays
        the pool it would have."""
        for name in self.names:
            paths = [self.root / name / f"iter-{k:04d}" for k in range(max(iteration - 1 - self.keep, 1), iteration)]
            for path in paths:
                while not (path / "done").exists():
                    if (self.root / name / "FAILED").exists():
                        raise SystemExit(f"rival {name} failed")
                    time.sleep(10)
            loaded = {version: policy for version, policy in self.pool[name]}
            def load_rival(p: Path) -> CompactPolicy:
                pol = CompactPolicy(p)
                merge_lora(pol.model)
                # Folding the update leaves a lazy expression per layer; MLX
                # refuses to evaluate an array built on another thread's stream,
                # and the rival is scored in the collector thread. Materialise
                # the merged weights here, on the thread that built them.
                mx.eval(pol.model.parameters())
                pol.refresh()
                return pol

            self.pool[name] = [self.pool[name][0]] + [
                (path.name, loaded.get(path.name) or load_rival(path)) for path in paths]

    def pick(self, deck: str) -> tuple[str, object] | None:
        name = self.of.get(deck)
        if name is None:
            return None
        return self.pick_named(name)

    def pick_leader(self, leader: str) -> tuple[str, object] | None:
        """A replay start knows only each seat's Leader; rivals are named by theirs."""
        return self.pick_named(leader) if leader in self.pool else None

    def pick_named(self, name: str) -> tuple[str, object]:
        pool = self.pool[name]
        version, policy = pool[-1] if self.rng.random() < self.latest else pool[int(self.rng.integers(max(len(pool) - 1, 1)))]
        self.games[f"{name}/{version}"] = self.games.get(f"{name}/{version}", 0) + 1
        return f"{name}/{version}", policy

    def take(self) -> dict[str, int]:
        games, self.games = dict(sorted(self.games.items())), {}
        return games


class LivePolicy(CompactPolicy):
    """`CompactPolicy` over a model being trained, rather than one loaded from disk."""

    def __init__(self, model: CompactScorer, card_ids: mx.array | None = None,
                 zones: int = ZONES, globs: int = GLOBAL_NUMBERS, opts: int = OPTION_NUMBERS, card_nums: int = CARD_NUMBERS):
        self.model = model
        self.zones = zones
        self.globs = globs
        self.opts = opts
        self.card_nums = card_nums
        self.render = None
        self.card_ids = card_ids
        self.refresh()

    def refresh(self) -> None:
        if self.model.text_encoder is not None and self.card_ids is not None:
            self.model.refresh_card_cache(self.card_ids)
        self._forward = mx.compile(lambda b: self.model(b), inputs=[self.model.state])


def losses(model, batch, ent_w, clip: float, value_coef: float, aux_coef: float = 0.0, kick_coef: float = 0.0,
           card_facts_coef: float = 0.0):
    use_facts = bool(card_facts_coef and model.card_facts_head is not None and model.card_facts is not None)
    if aux_coef and use_facts:
        logits, values, aux, facts_pred = model(batch, with_aux=True, with_card_facts=True)
        aux_loss = ((aux - batch["aux_target"]) ** 2).mean()
    elif aux_coef:
        logits, values, aux = model(batch, with_aux=True)
        aux_loss = ((aux - batch["aux_target"]) ** 2).mean()
        facts_pred = None
    elif use_facts:
        logits, values, facts_pred = model(batch, with_card_facts=True)
        aux_loss = mx.array(0.0)
    else:
        logits, values = model(batch)
        aux_loss = mx.array(0.0)
        facts_pred = None
    if facts_pred is not None:
        if "unique_card_rows" in batch:
            target = model.card_facts[batch["unique_card_rows"]]
            mask = batch["unique_card_mask"]
        else:
            rows = mx.where(batch["card_idx"][..., 0] < 0, model.unknown, batch["card_idx"][..., 0])
            target = model.card_facts[rows]
            mask = batch["card_mask"]
        card_facts_loss = (mask * ((facts_pred - target) ** 2).mean(axis=-1)).sum() / mx.maximum(mask.sum(), 1)
    else:
        card_facts_loss = mx.array(0.0)
    logp_all = logits - mx.logsumexp(logits, axis=-1, keepdims=True)
    logp = mx.take_along_axis(logp_all, batch["chosen"][:, None].astype(mx.int32), axis=-1).squeeze(-1)
    log_ratio = logp - batch["old_logp"]
    ratio = mx.exp(log_ratio)
    advantage = batch["advantage"]
    policy_loss = -mx.minimum(ratio * advantage, mx.clip(ratio, 1 - clip, 1 + clip) * advantage).mean()
    value_loss = ((values - batch["returns"]) ** 2).mean()
    probs = mx.exp(logp_all) * batch["option_mask"]
    entropy = -(probs * mx.where(batch["option_mask"], logp_all, 0.0)).sum(axis=-1).mean()
    approx_kl = ((ratio - 1) - log_ratio).mean()
    clipped = (mx.abs(ratio - 1) > clip).mean()
    # Kickstarting (`--teacher`): on a decision whose deck has a specialist,
    # `probs` holds the specialist's policy and the learner is pulled toward
    # it by cross-entropy; every other row's `probs` is zero and adds nothing.
    # Averaged over the whole batch, so each such row weighs what a PPO row does;
    # `kick_w` is this iteration's weight (`--kick` annealed to `--kick-final`).
    kick_rows = -(batch["probs"] * mx.where(batch["option_mask"], logp_all, 0.0)).sum(axis=-1)
    kick_loss = kick_rows.mean()
    kick_term = (batch["kick_w"] * kick_rows).mean() if kick_coef else mx.array(0.0)
    loss = (
        policy_loss
        + value_coef * value_loss
        - ent_w * entropy
        + aux_coef * aux_loss
        + card_facts_coef * card_facts_loss
        + kick_term
    )
    return loss, (policy_loss, value_loss, entropy, approx_kl, clipped, aux_loss, kick_loss, card_facts_loss)


def replay_value_losses(model, batch, coef: float, trunk_grad_scale: float):
    """Value-only calibration MSE on recorded match corpora (`--replay-value-corpus`).

    Uses `model.value_only` so policy weights are never touched.
    """
    values = model.value_only(batch, trunk_grad_scale=trunk_grad_scale)
    mse = ((values - batch["outcome"]) ** 2).mean()
    return coef * mse, mse


def human_bc_losses(model, batch, coef):
    """Small auxiliary cross-entropy anchor on winning-player replay decisions (`--human-bc-corpus`)."""
    logits, _ = model(batch)
    logp_all = logits - mx.logsumexp(logits, axis=-1, keepdims=True)
    nll = -mx.take_along_axis(logp_all, batch["chosen"][:, None].astype(mx.int32), axis=-1).squeeze(-1).mean()
    return coef * nll, nll


def load_replay_starts(path: Path) -> list[dict]:
    """Load `TableSnapshot` entries from `midgame-starts.jsonl` (`--replay-starts`)."""
    snapshots: list[dict] = []
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        row = json.loads(line)
        snap = row["snapshot"] if isinstance(row, dict) and "snapshot" in row else row
        if isinstance(snap, dict) and "players" in snap:
            snapshots.append(snap)
    return snapshots


def load_replay_value_corpus(pattern: str, split: float = 1.0) -> tuple[CompactCorpus, dict] | None:
    """Load recorded match compact corpora from a file path or glob (`--replay-value-corpus`).

    Files are sorted chronologically by path; when `split < 1.0` (e.g. `0.8` for
    chronological held-out gating), only the earliest `split` fraction of matched
    files is loaded.
    """
    candidates = sorted(globlib.glob(pattern))
    if not candidates:
        repo_root = Path(__file__).resolve().parent.parent.parent
        candidates = sorted(globlib.glob(str(repo_root / pattern)))
    paths = [Path(p) for p in candidates if Path(p).is_file()]
    if not paths:
        return None
    if 0.0 < split < 1.0 and len(paths) > 1:
        keep_n = max(1, int(len(paths) * split))
        paths = paths[:keep_n]
    npz_paths = [p for p in paths if p.suffix == ".npz"]
    jsonl_paths = [p for p in paths if p.suffix == ".jsonl"]
    if npz_paths and not jsonl_paths:
        corpus = CompactCorpus.load(npz_paths)
    else:
        records: list[dict] = []
        for p in jsonl_paths:
            for line in p.read_text().splitlines():
                if line.strip():
                    row = json.loads(line)
                    if "compact" in row and "outcome" in row:
                        records.append(row)
        if not records:
            return None
        corpus = CompactCorpus.from_records(records)
    if len(corpus) == 0:
        return None
    return corpus, {"outcome": corpus.outcome.astype(np.float32)}


def load_human_bc_corpus(path: Path, leaders: set[str] | None = None) -> tuple[CompactCorpus, dict, np.ndarray] | None:
    """Load `human-teacher-compact.npz` (`--human-bc-corpus`), optionally filtered by Leader."""
    if not path.exists():
        return None
    part = np.load(path)
    if "glob" not in part or len(part["glob"]) == 0:
        return None
    corpus = CompactCorpus.load([path])
    chosen = np.asarray(part["chosen"], dtype=np.int32)
    if leaders and "leaders" in part:
        row_leaders = np.asarray(part["leaders"]).astype(str)
        valid = np.flatnonzero(np.isin(row_leaders, sorted(leaders))).astype(np.int64)
    else:
        valid = np.arange(len(corpus), dtype=np.int64)
    if len(valid) == 0:
        return None
    return corpus, {"chosen": chosen}, valid


class Schedule:
    """Which decks meet, as a plan rather than a draw (`--schedule N`).

    A cycle is every ordered pairing (the learner's deck, the deck across
    from it) of the pilot pool against the whole pool, each played `repeats`
    times or more, in an order shuffled with the run's generator; when it
    runs out the next is built. A deck the weights favour gets its pairings
    played more often in the next cycle rather than drawn more often, so
    every pairing is still met at least `repeats` times a cycle, and the
    weights are read again at each cycle's start (`weights`), which is when
    `--deck-power`'s training win rates move them.

    With `mirror`, each deck also meets itself, repeated so that mirrors are
    about that share of its games, as `--mirror` makes them when drawn.

    A game in flight when the run stops is dropped, and its pairing would
    be with it: `state` records the pairings started but not finished, and
    a resumed run plays those first, so the plan is kept to the game.
    """

    def __init__(self, rng, pilots: list[str], decks: list[str], repeats: int, mirror: float):
        self.rng, self.pilots, self.decks, self.repeats, self.mirror = rng, pilots, decks, repeats, mirror
        self.column = {d: j for j, d in enumerate(decks)}
        self.cycle, self.order, self.cursor = 0, [], 0
        self.requeue: list[tuple[int, int]] = []
        # Games finished per (pilot row, deck column), over the run.
        self.played = np.zeros((len(pilots), len(decks)), dtype=np.int64)

    def plan(self, weights: np.ndarray | None) -> np.ndarray:
        """Games per (pilot, deck) cell this cycle: `repeats` times each
        pilot's weight (`Rollouts.cycle_weights`), rounded, and never fewer
        than `repeats`."""
        scale = np.ones(len(self.pilots)) if weights is None else weights
        per_pilot = np.maximum(self.repeats, np.rint(self.repeats * scale)).astype(np.int64)
        counts = np.repeat(per_pilot[:, None], len(self.decks), axis=1)
        for i, deck in enumerate(self.pilots):
            j = self.column[deck]
            # A mirror share m of a deck's games: m / (1 - m) times its other pairings.
            counts[i, j] = round(per_pilot[i] * (len(self.decks) - 1) * self.mirror / (1 - self.mirror)) if self.mirror else 0
        return counts

    def build(self, weights: np.ndarray | None) -> None:
        counts = self.plan(weights)
        cells = np.repeat(np.arange(counts.size), counts.ravel())
        self.rng.shuffle(cells)
        self.order = [divmod(int(c), len(self.decks)) for c in cells]
        self.cursor = 0
        self.cycle += 1

    def next(self, weights) -> tuple[int, int]:
        """The next pairing as (pilot row, deck column); `weights` is called
        for the pilots' weights only when a new cycle is built."""
        if self.requeue:
            return self.requeue.pop(0)
        if self.cursor >= len(self.order):
            self.build(weights())
        pairing = self.order[self.cursor]
        self.cursor += 1
        return pairing

    def names(self, pairing: tuple[int, int]) -> tuple[str, str]:
        return self.pilots[pairing[0]], self.decks[pairing[1]]

    def record(self, pairing: tuple[int, int]) -> None:
        self.played[pairing] += 1

    def log(self) -> dict:
        planned = self.played[self.cells()]
        return {"cycle": self.cycle, "cursor": self.cursor, "length": len(self.order),
                "played_min": int(planned.min()), "played_max": int(planned.max())}

    def cells(self) -> np.ndarray:
        """The cells a cycle plans games in."""
        mask = np.ones(self.played.shape, dtype=bool)
        if not self.mirror:
            for i, deck in enumerate(self.pilots):
                mask[i, self.column[deck]] = False
        return mask

    def state(self, unfinished: list[tuple[int, int]]) -> dict:
        return {"cycle": self.cycle, "order": [list(p) for p in self.order], "cursor": self.cursor,
                "requeue": [list(p) for p in unfinished + self.requeue], "played": self.played.tolist()}

    def restore(self, state: dict) -> None:
        self.cycle, self.cursor = state["cycle"], state["cursor"]
        self.order = [tuple(p) for p in state["order"]]
        self.requeue = [tuple(p) for p in state["requeue"]]
        self.played = np.array(state["played"], dtype=np.int64)


class Rollouts:
    """`concurrent` games in flight in two alternating groups.

    Each move sent carries the spec of the game to start in its slot should
    the move end the one there (server.ts `step`'s `next`), so no reset is ever
    sent while the other group's step is in flight. A slot whose replacement
    fails to start is relaunched by `relaunch`, once nothing is in flight.

    `league` (with a `league_share` of games) and `pilot` are optional: with
    neither, every game is self-play or against a rules agent on decks the
    server draws. `deck_ids` is the whole pool, needed only with `pilot`.
    """

    def __init__(
        self, env, concurrent: int, workers: int, rules: float, rng, seed: str,
        league: League | None = None, league_share: float = 0.0,
        pilot: list[str] | None = None, deck_ids: list[str] | None = None,
        mirror: float = 0.0, close: float = 0.0, opponent_pilot: list[str] | None = None,
        deck_weights: dict[str, float] | None = None, matchup_power: float = 0.0, deck_power: float = 0.0,
        teachers: dict[str, object] | None = None,
        variants: dict[str, list[str]] | None = None, variant_share: float = 0.0,
        schedule: int = 0, rivals: Rivals | None = None,
        opponent_weights: dict[str, float] | None = None, opponent_temper: float = 0.7, opponent_floor: float = 0.15,
        leaders_map: dict[str, str] | None = None,
        replay_starts: list[dict] | None = None, replay_prob: float = 0.0,
    ):
        self.env, self.concurrent, self.workers, self.rules, self.rng, self.seed = env, concurrent, workers, rules, rng, seed
        self.rivals = rivals
        self.league, self.league_share = league, league_share if league else 0.0
        self.pilot, self.deck_ids = pilot, deck_ids
        self.mirror, self.close = mirror, close
        # A league opponent pilots only these (a deck-specific exploiter's target).
        self.opponent_pilot = opponent_pilot
        # Opponent deck -> [learner wins, games] in league games, decayed:
        # with `matchup_power`, a target deck is drawn with weight
        # (1 - P[learner beats it]) ** power, PFSP over decks rather than pilots.
        self.matchup_power = matchup_power
        self.vs_deck: dict[str, list[float]] = {}
        # Deck -> the specialist whose policy the learner is pulled toward
        # whenever it pilots that deck (`--teacher`).
        self.teachers = teachers or {}
        # Python draws both decks (rather than the server) whenever the pairing
        # is chosen, so every trajectory knows the deck it piloted.
        # A drawn deck is played as one of its variants (`--variant-share`):
        # another real build of it. Everything that keys on a deck -- weights,
        # teachers, matchup rates, per-deck normalisation -- keeps the base.
        self.variants = {base: ids for base, ids in (variants or {}).items() if ids}
        self.variant_share = variant_share if self.variants else 0.0
        self.base_of = {v: base for base, ids in self.variants.items() for v in ids}
        # Slots whose game in flight plays a variant, counted when it ends.
        self.varied: set[int] = set()
        self.replayed: set[int] = set()
        self.draws = bool(pilot or mirror or close or opponent_pilot or deck_weights or deck_power or teachers
                          or self.variant_share or schedule or opponent_weights)
        self.leaders_map = leaders_map or {}
        self.replay_prob = float(replay_prob) if replay_starts else 0.0
        self.replay_pool: list[tuple[dict, tuple[str, ...]]] = []
        if replay_starts and self.replay_prob > 0.0:
            pilot_leaders = {
                self.leaders_map.get(d) or self.leaders_map.get(d.split(" ~ ", 1)[0], "")
                for d in (pilot or ())
            } - {""}
            for snap in replay_starts:
                p1_leader = snap.get("players", {}).get("p1", {}).get("leader", {}).get("cardNumber", "")
                p2_leader = snap.get("players", {}).get("p2", {}).get("leader", {}).get("cardNumber", "")
                if pilot_leaders:
                    matching = tuple(
                        s for s, ldr in (("p1", p1_leader), ("p2", p2_leader)) if ldr in pilot_leaders
                    )
                    if matching:
                        self.replay_pool.append((snap, matching))
                else:
                    self.replay_pool.append((snap, ("p1", "p2")))
        self.opp_pilot_base_p: np.ndarray | None = None
        self.opp_pool_w: dict[str, float] | None = None
        if opponent_weights:
            def _leader_of(d: str) -> str:
                return self.leaders_map.get(d) or self.leaders_map.get(d.split(" ~ ", 1)[0], "")
            if self.opponent_pilot:
                l_counts: dict[str, int] = {}
                for d in self.opponent_pilot:
                    L = _leader_of(d)
                    l_counts[L] = l_counts.get(L, 0) + 1
                raw = np.array([
                    (opponent_weights.get(d, opponent_weights.get(_leader_of(d), 0.001)) ** opponent_temper)
                    / max(l_counts.get(_leader_of(d), 1), 1)
                    for d in self.opponent_pilot
                ], dtype=np.float64)
                norm = raw / raw.sum()
                self.opp_pilot_base_p = (1.0 - opponent_floor) * norm + opponent_floor / len(self.opponent_pilot)
            if deck_ids:
                l_counts_all: dict[str, int] = {}
                for d in deck_ids:
                    L = _leader_of(d)
                    l_counts_all[L] = l_counts_all.get(L, 0) + 1
                raw_all = np.array([
                    (opponent_weights.get(d, opponent_weights.get(_leader_of(d), 0.001)) ** opponent_temper)
                    / max(l_counts_all.get(_leader_of(d), 1), 1)
                    for d in deck_ids
                ], dtype=np.float64)
                norm_all = raw_all / raw_all.sum()
                mixed_all = (1.0 - opponent_floor) * norm_all + opponent_floor / len(deck_ids)
                self.opp_pool_w = {d: float(mixed_all[i]) for i, d in enumerate(deck_ids)}
        # How often each deck is the learner's: weighted where it is piloted
        # furthest behind (`--deck-weights`), otherwise uniform.
        # With `deck_power` the weights follow training instead: each draw
        # multiplies a deck's fixed weight by (1 - its win rate in training
        # games) ** power, so the decks losing most are piloted most, and one
        # stops being favoured as soon as it starts winning.
        self.pilot_p = None
        self.deck_power = deck_power
        self.pilot_pool = pilot or deck_ids
        self.pilot_w = None
        if deck_weights or deck_power:
            self.pilot_w = np.array([(deck_weights or {}).get(d, 1.0) for d in self.pilot_pool], dtype=np.float64)
            self.pilot_p = self.pilot_w / self.pilot_w.sum()
        if self.draws and not deck_ids:
            raise ValueError("drawing decks needs the whole pool")
        # With `schedule`, which decks meet is planned rather than drawn
        # (`Schedule`); `slot -> pairing` holds each scheduled game's from its
        # start to its end, when it is counted played.
        self.schedule = Schedule(rng, list(self.pilot_pool), list(deck_ids), schedule, mirror) if schedule else None
        self.pairing: dict[int, tuple[int, int]] = {}
        # deck -> [wins, games], decayed: how the deck fares in training games,
        # whoever pilots it, for choosing close matchups (`--close`).
        self.strength: dict[str, list[float]] = {}
        self.generation = [0] * concurrent
        # slot -> seats the learner plays; trajectories per (slot, seat)
        self.learner: dict[int, set[str]] = {}
        self.steps: dict[tuple[int, str], list[dict]] = {}
        self.open: dict[int, dict] = {}
        # slot -> the game to start there next ({seats, spec, kind, opponent}), made once and kept until used
        self.upcoming: dict[int, dict] = {}
        self.dead: list[int] = []
        # slot -> the seed of the game in it, carried on its decisions
        self.game: dict[int, str] = {}
        # slot -> "self", "rules" or "league"
        self.kind: dict[int, str] = {}
        # slot -> seat -> the deck id the spec named ("random": the server draws)
        self.decks: dict[int, dict[str, str]] = {}
        # slot -> (seat, member name, policy) of a league game's frozen opponent
        self.opponent: dict[int, tuple[str, str, object]] = {}
        self.results = {"self_games": 0, "rules_games": 0, "rules_won": 0, "league_games": 0, "league_won": 0,
                        "truncated": 0, "failed": 0, "variant_games": 0, "replay_games": 0}

    def group(self, slot: int) -> int:
        # Each worker holds games of both groups, so neither phase idles half of them.
        return (slot // self.workers) % 2

    def next_spec(self, slot: int) -> dict:
        """The game to start in `slot` next.

        With `pilot`, the learner's seat gets one of those decks and the other
        seat any deck of the pool: the specialist is trained piloting only the
        lists it is for, against everything it may meet. A self-play game's
        other seat is still played by the learner, but is trained on only if
        its deck is a pilot deck too.
        """
        if slot not in self.upcoming:
            draw = self.rng.random()
            if draw < self.rules + self.league_share or self.draws:
                seat = "p1" if self.rng.random() < 0.5 else "p2"
            else:
                seat = "p1"
            other = "p2" if seat == "p1" else "p1"
            opponent = None
            if draw < self.rules:
                kind, seats, rules = "rules", {seat}, other
            elif draw < self.rules + self.league_share:
                kind, seats, rules = "league", {seat}, "none"
                opponent = (other, *self.league.pick())
            else:
                kind, seats, rules = "self", {"p1", "p2"}, "none"
            decks = {"p1": "random", "p2": "random"}
            pairing = None
            if self.draws and kind in ("league", "rules") and self.opponent_pilot:
                # The frozen/rules opponent pilots a target deck; the learner pilots its own.
                base_w = self.opp_pilot_base_p if self.opp_pilot_base_p is not None else np.ones(len(self.opponent_pilot), dtype=np.float64)
                if self.matchup_power:
                    w = base_w * np.array([(1 - self.vs_rate(self.base_of.get(d, d))) ** self.matchup_power for d in self.opponent_pilot])
                else:
                    w = base_w
                p = w / w.sum()
                theirs = str(self.rng.choice(self.opponent_pilot, p=p))
                decks = {seat: str(self.rng.choice(self.pilot_pool, p=self.pilot_probs())), other: theirs}
            elif self.draws:
                if self.schedule:
                    pairing = self.schedule.next(self.cycle_weights)
                    mine, theirs = self.schedule.names(pairing)
                elif self.pilot and kind == "self":
                    # An adapter's self-play stays within its own builds so the
                    # adapter never pilots an out-of-distribution opponent deck,
                    # and both seats produce valid training trajectories.
                    mine = str(self.rng.choice(self.pilot_pool, p=self.pilot_probs()))
                    theirs = str(self.rng.choice(self.pilot))
                else:
                    mine = str(self.rng.choice(self.pilot_pool, p=self.pilot_probs()))
                    theirs = self.opponent_deck(mine)
                decks = {seat: mine, other: theirs}
                if self.pilot and kind == "self" and decks[other] not in self.pilot:
                    seats = {seat}
            if self.variant_share:
                decks = {seat: self.vary(deck) for seat, deck in decks.items()}
            if kind == "league" and self.rivals and (rival := self.rivals.pick(decks[other])):
                opponent = (other, *rival)
            spec = {"id": slot, **decks, "rules": rules, "seed": f"{self.seed}-{slot}-{self.generation[slot]}"}
            if self.replay_pool and self.replay_prob > 0.0 and self.rng.random() < self.replay_prob:
                snap, matching_seats = self.replay_pool[int(self.rng.integers(len(self.replay_pool)))]
                r_seat = matching_seats[int(self.rng.integers(len(matching_seats)))]
                r_other = "p2" if r_seat == "p1" else "p1"
                if kind == "rules" or (kind == "self" and self.pilot and len(matching_seats) < 2 and not self.league):
                    kind, seats, rules = "rules", {r_seat}, r_other
                elif kind == "league" or (kind == "self" and self.pilot and len(matching_seats) < 2 and self.league):
                    kind, seats, rules = "league", {r_seat}, "none"
                    # The rival drawn above pilots the deck drawn above; the
                    # snapshot's own Leader decides which rival sits here.
                    their_leader = snap["players"][r_other]["leader"]["cardNumber"]
                    rival = self.rivals.pick_leader(their_leader) if self.rivals else None
                    opponent = (r_other, *(rival or self.league.pick()))
                else:
                    seats = set(matching_seats) if self.pilot else {"p1", "p2"}
                    rules = "none"
                p1_l = snap["players"]["p1"]["leader"]["cardNumber"]
                p2_l = snap["players"]["p2"]["leader"]["cardNumber"]
                spec = {
                    "id": slot,
                    "p1": f"replay:{p1_l}",
                    "p2": f"replay:{p2_l}",
                    "rules": rules,
                    "seed": f"{self.seed}-{slot}-{self.generation[slot]}",
                    "snapshot": snap,
                }
                pairing = None
            self.generation[slot] += 1
            self.upcoming[slot] = {"seats": seats, "spec": spec, "kind": kind, "opponent": opponent, "pairing": pairing}
        return self.upcoming[slot]

    def pilot_probs(self) -> np.ndarray | None:
        if not self.deck_power:
            return self.pilot_p
        w = self.pilot_w * np.array([(1 - self.deck_rate(d)) ** self.deck_power for d in self.pilot_pool])
        return w / w.sum()

    def cycle_weights(self) -> np.ndarray | None:
        """Each pilot deck's weight for a new `Schedule` cycle, 1 for the
        least: its `--deck-weights` weight over the smallest, times, with
        `deck_power`, (1 - its training win rate) ** power over the mean of
        those, so the decks losing most get the most extra games."""
        if self.pilot_w is None:
            return None
        weights = self.pilot_w / self.pilot_w.min()
        if self.deck_power:
            losing = np.array([(1 - self.deck_rate(d)) ** self.deck_power for d in self.pilot_pool])
            weights = weights * losing / losing.mean()
        return weights

    def pilot_table(self) -> dict[str, list[float]]:
        """Each pilot deck's training win rate and its share of the learner's draws."""
        p = self.pilot_probs()
        return {d: [round(self.deck_rate(d), 3), round(float(p[i]), 4)] for i, d in enumerate(self.pilot_pool)}

    def vary(self, deck: str) -> str:
        ids = self.variants.get(deck)
        if ids and self.rng.random() < self.variant_share:
            return str(self.rng.choice(ids))
        return deck

    def vs_rate(self, deck: str) -> float:
        wins, games = self.vs_deck.get(deck, (0.0, 0.0))
        return (wins + 1) / (games + 2)

    def vs_table(self) -> dict[str, list[float]]:
        return {d: [round(self.vs_rate(d), 3), round(g[1], 1)] for d, g in sorted(self.vs_deck.items())}

    def deck_rate(self, deck: str) -> float:
        wins, games = self.strength.get(deck, (0.0, 0.0))
        return (wins + 1) / (games + 2)

    def opponent_deck(self, mine: str) -> str:
        """The deck across from `mine`: itself (`--mirror`), the closest of
        eight in training win rate (`--close`), or any other.

        A game whose result the value head can already call -- a weak deck
        against a strong one -- gives its decisions advantages near zero; a
        mirror or an even matchup is open by construction, so every pilot's
        decisions carry signal there."""
        draw = self.rng.random()
        if draw < self.mirror:
            return mine
        pool = [d for d in self.deck_ids if d != mine]
        if draw < self.mirror + self.close:
            candidates = [str(d) for d in self.rng.choice(pool, size=min(8, len(pool)), replace=False)]
            return min(candidates, key=lambda d: abs(self.deck_rate(d) - self.deck_rate(mine)))
        if self.opp_pool_w is not None:
            pw = np.array([self.opp_pool_w.get(d, 1e-6) for d in pool], dtype=np.float64)
            return str(self.rng.choice(pool, p=pw / pw.sum()))
        return str(self.rng.choice(pool))

    def record_decks(self, decks: dict[str, str] | None, winner: str | None, decay: float = 0.999) -> None:
        if not decks or decks["p1"] == decks["p2"] or "random" in decks.values() or winner is None:
            return
        for seat, deck in decks.items():
            entry = self.strength.setdefault(deck, [0.0, 0.0])
            entry[0] = entry[0] * decay + (winner == seat)
            entry[1] = entry[1] * decay + 1

    def begin(self, slot: int) -> None:
        """The slot's upcoming game has started: its seats and trajectories begin."""
        upcoming = self.upcoming.pop(slot)
        self.learner[slot] = upcoming["seats"]
        self.game[slot] = upcoming["spec"]["seed"]
        self.kind[slot] = upcoming["kind"]
        played = {seat: upcoming["spec"][seat] for seat in ("p1", "p2")}
        self.decks[slot] = {seat: self.base_of.get(deck, deck) for seat, deck in played.items()}
        if any(deck in self.base_of for deck in played.values()):
            self.varied.add(slot)
        if "snapshot" in upcoming["spec"]:
            self.replayed.add(slot)
        if upcoming["opponent"]:
            self.opponent[slot] = upcoming["opponent"]
        if upcoming["pairing"]:
            self.pairing[slot] = upcoming["pairing"]
        for seat in upcoming["seats"]:
            self.steps[(slot, seat)] = []

    def relaunch(self) -> list[list[dict]]:
        """Start games in dead slots; call only with no step in flight."""
        slots, self.dead = self.dead, []
        if not slots:
            return []
        specs = [self.next_spec(slot)["spec"] for slot in slots]
        for slot in slots:
            self.begin(slot)
        return self.settle(self.env.reset(specs))

    def settle(self, results: list[dict]) -> list[list[dict]]:
        finished = []
        queue = list(results)
        while queue:
            r = queue.pop()
            if not r["done"]:
                self.open[r["id"]] = r
                continue
            slot = r["id"]
            seats = self.learner.pop(slot, set())
            kind = self.kind.pop(slot, None)
            decks = self.decks.pop(slot, None)
            if slot in self.varied:
                self.varied.discard(slot)
                self.results["variant_games"] += 1
            if slot in self.replayed:
                self.replayed.discard(slot)
                self.results["replay_games"] += 1
            if "failed" not in r and not r["truncated"]:
                self.record_decks(decks, r["winner"])
            opponent = self.opponent.pop(slot, None)
            pairing = self.pairing.pop(slot, None)
            if pairing:
                self.schedule.record(pairing)
            trajectories = [self.steps.pop((slot, seat), []) for seat in seats]
            if "failed" in r:
                self.results["failed"] += 1
            elif seats:
                truncated = r["truncated"] or r["winner"] is None
                self.results["truncated"] += int(truncated)
                if kind == "self":
                    self.results["self_games"] += 1
                else:
                    won = not truncated and r["winner"] in seats
                    self.results[f"{kind}_games"] += 1
                    self.results[f"{kind}_won"] += int(won)
                    if opponent and not truncated:
                        self.league.record(opponent[1], won)
                        if decks and opponent[0] in decks:
                            entry = self.vs_deck.setdefault(decks[opponent[0]], [0.0, 0.0])
                            entry[0] = entry[0] * 0.995 + won
                            entry[1] = entry[1] * 0.995 + 1
                for seat, steps in zip(seats, trajectories):
                    if steps:
                        steps[-1]["reward"] = outcome(r, seat)
                        finished.append(steps)
            if "next" in r:
                self.begin(slot)
                queue.append(r["next"])
            else:
                self.dead.append(slot)
        return finished

    def start(self) -> list[list[dict]]:
        self.dead = list(range(self.concurrent))
        return self.relaunch()

    def play(self, policy, version: int, group: int) -> list[int] | None:
        """Score `group`'s open decisions and send its moves; returns the workers to read."""
        mine = [r for slot, r in self.open.items() if self.group(slot) == group]
        if not mine:
            return None
        for r in mine:
            del self.open[r["id"]]
        # The learner's decisions in one batch, each frozen opponent's in its own.
        by_policy: dict[int, tuple[object, list[dict]]] = {id(policy): (policy, [])}
        for r in mine:
            opponent = self.opponent.get(r["id"])
            chooser = opponent[2] if opponent and opponent[0] == r["seat"] else policy
            by_policy.setdefault(id(chooser), (chooser, []))[1].append(r)
        actions, nexts = {}, {}
        # Every policy's forward passes queued, then one wait on the GPU: a
        # league member scores a few dozen decisions a group, and waiting on
        # each in turn costs more than computing them.
        choosing = [(chooser, decisions, chooser.dispatch(decisions)) for chooser, decisions in by_policy.values() if decisions]
        with timed("gpu"):
            mx.eval([scoring["arrays"] for *_, scoring in choosing])
        for chooser, decisions, scoring in choosing:
            probs, values = chooser.finish(scoring)
            with timed("sample"):
                # One uniform draw per decision, read against its cumulative
                # probabilities: `rng.choice` per decision costs more than the rest of this loop.
                draws = self.rng.random(len(decisions))
                for r, p, v, u in zip(decisions, probs, values, draws):
                    cumulative = np.cumsum(p, dtype=np.float64)
                    action = min(int(np.searchsorted(cumulative, u * cumulative[-1], side="right")), len(p) - 1)
                    actions[r["id"]] = action
                    nexts[r["id"]] = self.next_spec(r["id"])["spec"]
                    if chooser is policy and r["seat"] in self.learner[r["id"]]:
                        hidden = {"hidden": np.asarray(r["privileged"], dtype=np.float32)[list(HIDDEN_INDICES)]} if "privileged" in r else {}
                        self.steps[(r["id"], r["seat"])].append({**hidden,
                            "compact": r["compact"], "seat": r["seat"], "game_seed": self.game[r["id"]], "deck": self.decks[r["id"]][r["seat"]], "chosen": action, "old_logp": float(np.log(max(p[action] / cumulative[-1], 1e-12))),
                            "value": float(v), "reward": 0.0, "version": version,
                        })
        return self.env.send_step(actions, nexts)

    def collect(self, policy, version: int, decisions: int, batch: list[list[dict]],
                until: threading.Event | None = None) -> list[list[dict]]:
        """Play until `batch` holds `decisions` decisions from finished games,
        or until `until` is set; returns it with nothing left in flight, so the
        caller may update the weights. Games still running carry on into the
        next call."""
        collected = sum(map(len, batch))
        pending: list[list[int] | None] = [None, None]
        while collected < decisions and not (until is not None and until.is_set()):
            # Group 0 scored while group 1's moves are played, and the other way round.
            for group in (0, 1):
                if pending[group] is not None:
                    results = self.env.receive(pending[group])
                    with timed("settle"):
                        finished = self.settle(results)
                    pending[group] = None
                    batch.extend(finished)
                    collected += sum(map(len, finished))
                pending[group] = self.play(policy, version, group)
            if pending == [None, None]:
                # Nothing open and nothing in flight: every slot is waiting on
                # a relaunch, which is safe only now.
                finished = self.relaunch()
                batch.extend(finished)
                collected += sum(map(len, finished))
                if not self.open:
                    raise RuntimeError("no game could be started")
        # Nothing may be in flight while the slots that failed to restart
        # are relaunched, or a reset would read a step's reply.
        for group in (0, 1):
            if pending[group] is not None:
                batch.extend(self.settle(self.env.receive(pending[group])))
        batch.extend(self.relaunch())
        return batch

    def take_results(self) -> dict:
        out = self.results
        self.results = {k: 0 for k in out}
        return out

    def state(self) -> dict:
        """What accumulates across collections. The games in flight are not
        part of it: a resumed run starts fresh ones, and since each slot's
        generation counter carries on, no seed is played twice. The generator
        is the trainer's own and is saved with it."""
        out = {"generation": self.generation, "results": self.results, "strength": self.strength,
               "vs_deck": self.vs_deck}
        if self.schedule:
            # Games in flight, and those drawn for a slot but not yet started,
            # are dropped if the run stops here: their pairings are replayed.
            unfinished = [self.pairing[slot] for slot in sorted(self.pairing)]
            unfinished += [u["pairing"] for _, u in sorted(self.upcoming.items()) if u["pairing"]]
            out["schedule"] = self.schedule.state(unfinished)
        return out

    def restore(self, state: dict) -> None:
        self.generation = list(state["generation"])
        self.results = dict(state["results"])
        self.strength = {d: list(v) for d, v in state["strength"].items()}
        self.vs_deck = {d: list(v) for d, v in state["vs_deck"].items()}
        if self.schedule and state.get("schedule"):
            self.schedule.restore(state["schedule"])


class Collector:
    """Every collection on a thread of its own, so that one can run while the
    main thread trains.

    MLX streams belong to the thread that made them, and so does what a
    compiled forward pass traced on one; every policy that scores rollout
    games (the learner, its snapshot, league members, teachers) is therefore
    only ever called here. The main thread never touches the rollouts while
    a job runs: it waits for `result` before reading them.
    """

    def __init__(self):
        self.jobs: queue.Queue = queue.Queue()
        self.done: queue.Queue = queue.Queue()
        self.thread = threading.Thread(target=self._run, name="collector", daemon=True)
        self.thread.start()

    def _run(self) -> None:
        with mx.stream(mx.new_stream(mx.gpu)):
            while (job := self.jobs.get()) is not None:
                try:
                    self.done.put((job(), None))
                except BaseException as error:  # handed to the main thread, which raises it
                    self.done.put((None, error))

    def submit(self, job) -> None:
        self.jobs.put(job)

    def result(self):
        value, error = self.done.get()
        if error is not None:
            raise error
        return value

    def close(self) -> None:
        self.jobs.put(None)


def breakdown(wall: float, workers: int) -> dict:
    """Where a collection's `wall` seconds went (`timers`): this process's
    stages, `other` for the rest of its loop, and with `--profile` each
    worker's own stages as a mean over the workers, `idle` being the rest of
    `wall` (a worker's own idle count would include the update before)."""
    mine, theirs = timers.take()
    out = {stage: round(seconds, 2) for stage, seconds in sorted(mine.items())}
    out["other"] = round(wall - sum(mine.values()), 2)
    theirs.pop("idle", None)
    if theirs:
        busy = {stage: seconds / workers for stage, seconds in sorted(theirs.items())}
        out["worker"] = {**{stage: round(s, 2) for stage, s in busy.items()}, "idle": round(wall - sum(busy.values()), 2)}
    return out


def normalised(adv: np.ndarray, records: list[dict], per_deck: bool) -> np.ndarray:
    """Advantages scaled to unit variance: across the batch, or with
    `per_deck` within each pilot deck. A deck whose games the value head
    mostly calls right has small advantages, and across the batch its
    decisions barely move the update; within its own deck they count as much
    as any other deck's. A deck with too few decisions this update for a
    stable spread is scaled with the batch."""
    out = (adv - adv.mean()) / (adv.std() + 1e-8)
    if per_deck:
        decks = np.array([r.get("deck", "random") for r in records])
        for deck in np.unique(decks):
            mask = decks == deck
            if deck != "random" and mask.sum() >= 256:
                a = adv[mask]
                out[mask] = (a - a.mean()) / (a.std() + 1e-8)
    return out.astype(np.float32)


# A decision is trained on only while it is at most this many updates behind
# the weights the iteration holds. Games are played on while an update trains
# (`Collector`), under the weights from before it, so a decision is one
# version older when trained on than it would be otherwise: two keeps the
# decisions one would keep without the overlap.
MAX_STALENESS = 2


# The arguments a resumed run must share with the one it continues: the
# learning-rate and `--kick` schedules are functions of the iteration and of
# `--iterations`, the generation counters are one per `--concurrent` slot, the
# weights saved have the shape `--lora` and `--aux-hidden` give the model, and
# the league is restored rather than rebuilt from `--league-seed`.
RESUME_ARGS = ("init", "out", "iterations", "lr", "lr_final", "lr_schedule", "lr_div", "warmup", "kick", "kick_final",
               "concurrent", "lora", "lora_alpha", "aux_hidden", "league", "league_seed", "schedule",
               "text_encoder", "text_layers", "text_heads", "text_max_len", "card_facts_coef", "freeze_encoder",
               "gamma", "entropy_final")


def resume_identity(args: argparse.Namespace, schedule: str, lr_final: float) -> dict:
    """`RESUME_ARGS` as this command gives them, with the schedule's defaults
    resolved and paths made absolute, so the same run named another way matches."""
    values = {k: getattr(args, k) for k in RESUME_ARGS}
    if not args.schedule:
        # Recorded only for a scheduled run: a run from before the flag
        # existed resumes as it would have.
        del values["schedule"]
    if not args.text_encoder:
        for k in ("text_encoder", "text_layers", "text_heads", "text_max_len"):
            del values[k]
    if not args.card_facts_coef:
        del values["card_facts_coef"]
    if not args.freeze_encoder:
        del values["freeze_encoder"]
    if args.gamma == 1.0:
        del values["gamma"]
    if args.entropy_final is None:
        del values["entropy_final"]
    values.update(lr_schedule=schedule, lr_final=lr_final, init=str(Path(args.init).resolve()),
                  out=str(Path(args.out).resolve()), league_seed=[str(Path(p).resolve()) for p in args.league_seed])
    return values


def resume_mismatches(recorded: dict, current: dict) -> list[str]:
    """Each argument that differs, as `--flag: recorded -> current`."""
    return [f"--{k.replace('_', '-')}: {recorded.get(k)!r} -> {current[k]!r}"
            for k in current if recorded.get(k) != current[k]]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--init", required=True, help="a compact checkpoint (sys1.compact train)")
    parser.add_argument("--out", required=True)
    parser.add_argument("--iterations", type=int, default=200)
    parser.add_argument("--decisions", type=int, default=196608, help="decisions per update")
    parser.add_argument("--minibatch", type=int, default=8192, help="decisions an optimizer step averages")
    parser.add_argument("--micro", type=int, default=1024, help="decisions per forward/backward pass")
    parser.add_argument("--lr", type=float, default=3e-5)
    parser.add_argument("--new-columns-lr", type=float, default=1.0,
                        help="step multiplier for the input columns --init lacked (zero-started by load_widened)")
    parser.add_argument("--lr-final", type=float, default=None)
    parser.add_argument(
        "--lr-schedule", choices=["constant", "linear", "onecycle"], default=None,
        help="default: linear to --lr-final if given, else constant. onecycle: cosine rise from --lr/--lr-div "
             "to --lr over --warmup of the run, then cosine fall to --lr-final (default --lr/10)",
    )
    parser.add_argument("--lr-div", type=float, default=10.0, help="onecycle: the starting rate is --lr over this")
    parser.add_argument("--warmup", type=float, default=0.3, help="onecycle: the share of iterations spent rising")
    parser.add_argument("--clip", type=float, default=0.2)
    parser.add_argument("--value-coef", type=float, default=0.5)
    parser.add_argument("--entropy-coef", type=float, default=0.01)
    parser.add_argument("--entropy-final", type=float, default=None, help="linearly anneal --entropy-coef to this at the last iteration")
    parser.add_argument("--gamma", type=float, default=1.0, help="per-decision GAE discount factor (1.0: undiscounted)")
    parser.add_argument("--save-every", type=int, default=0, help="save iter-NNNN snapshot every N iterations without adding to league (0: off)")
    parser.add_argument("--replay-starts", help="midgame-starts.jsonl of verified TableSnapshots for branching self-play")
    parser.add_argument("--replay-prob", type=float, default=0.0, help="probability of resetting a slot from --replay-starts")
    parser.add_argument("--replay-value-corpus", help="glob or path to recorded match training-compact.jsonl / .npz for value-only calibration")
    parser.add_argument("--replay-value-coef", type=float, default=0.10, help="weight of the --replay-value-corpus MSE loss")
    parser.add_argument("--replay-value-batch", type=int, default=64, help="recorded match rows sampled per PPO minibatch step")
    parser.add_argument("--replay-value-trunk-scale", type=float, default=0.0, help="gradient scale into shared trunk for value calibration (0.0: head only)")
    parser.add_argument("--replay-value-split", type=float, default=1.0, help="chronological fraction of matched corpus files to train on (e.g. 0.8)")
    parser.add_argument("--human-bc-corpus", help="human-teacher-compact.npz of winning-player replay decisions for auxiliary BC anchoring")
    parser.add_argument("--human-bc-coef", type=float, default=0.05, help="initial cosine weight of --human-bc-corpus (capped at 0.05)")
    parser.add_argument("--human-bc-final", type=float, default=0.01, help="final cosine weight of --human-bc-corpus (capped at 0.05)")
    parser.add_argument("--human-bc-batch", type=int, default=32, help="winning-player replay rows sampled per PPO minibatch step")
    parser.add_argument("--human-bc-leaders", nargs="*", default=None, help="optional Leader codes to filter --human-bc-corpus")
    parser.add_argument("--lam", type=float, default=0.95)
    parser.add_argument("--target-kl", type=float, default=0.02)
    parser.add_argument("--rules", type=float, default=0.15, help="share of games against a rules agent")
    parser.add_argument("--concurrent", type=int, default=1024)
    parser.add_argument("--workers", type=int, default=14)
    parser.add_argument("--eval-every", type=int, default=10, help="0: no checks, not even the start's")
    parser.add_argument("--eval-games", type=int, default=1240)
    parser.add_argument("--eval-workers", type=int, default=6)
    parser.add_argument(
        "--h2h-back", type=int, default=20,
        help="each check also plays the checkpoint this many iterations older head to head (0: off)",
    )
    parser.add_argument("--h2h-games", type=int, default=2480)
    parser.add_argument(
        "--compute", choices=("bfloat16", "float32"), default="bfloat16",
        help="dtype of the blocks' activations in rollouts and updates; checks score the saved weights in float32",
    )
    parser.add_argument("--league", type=float, default=0.0, help="share of games against a frozen league member (0: off)")
    parser.add_argument("--league-seed", nargs="*", default=[], help="checkpoints the league starts with, beside --init")
    parser.add_argument("--league-every", type=int, default=10, help="add the learner to the league every this many iterations (0: never)")
    parser.add_argument("--league-size", type=int, default=16, help="members kept; past it the most-beaten one leaves")
    parser.add_argument("--league-power", type=float, default=2.0, help="PFSP weight (1 - win rate) ** this")
    parser.add_argument(
        "--pilot-decks",
        help="a deck list (one id a line): the learner is trained only piloting these, against the whole pool",
    )
    parser.add_argument(
        "--stop-league-win", type=float, default=None,
        help="end the run once the league win rate over the last --stop-window iterations reaches this "
             "(an exploiter's target: AlphaStar's 70%%)",
    )
    parser.add_argument("--stop-window", type=int, default=5)
    parser.add_argument("--mirror", type=float, default=0.0, help="share of games with the same deck on both seats")
    parser.add_argument(
        "--close", type=float, default=0.0,
        help="share of games against the deck, of eight drawn, closest in training win rate to the pilot's",
    )
    parser.add_argument("--deck-norm", action="store_true", help="normalise advantages within each pilot deck")
    parser.add_argument(
        "--text-encoder", action="store_true",
        help="replace the per-card ID embedding table with a CardTextEncoder trained end-to-end via batch deduplication",
    )
    parser.add_argument("--text-layers", type=int, default=2, help="transformer layers in CardTextEncoder")
    parser.add_argument("--text-heads", type=int, default=4, help="attention heads in CardTextEncoder")
    parser.add_argument("--text-max-len", type=int, default=DEFAULT_MAX_LEN, help="max token length per card for CardTextEncoder")
    parser.add_argument(
        "--freeze-encoder", action="store_true",
        help="freeze CardTextEncoder for the whole run: every forward pass, training included, reads the cached card "
             "matrix, so the policy learns against a stationary card representation and no encoder backward is computed",
    )
    parser.add_argument(
        "--card-facts-coef", type=float, default=0.0,
        help="weight of the dense card-facts auxiliary loss regularising CardTextEncoder (0: off)",
    )
    parser.add_argument(
        "--aux-hidden", type=float, default=0.0,
        help="weight of an auxiliary loss predicting what the seat cannot see (the opponent's hand and Life, its own "
             "Life and deck top) from the global token; dense targets for every decision, unused in play",
    )
    parser.add_argument(
        "--lora", type=int, default=0,
        help="train only a rank-N low-rank update of the blocks and heads (a deck adapter over a shared base; 0: off)",
    )
    parser.add_argument("--lora-alpha", type=float, default=32.0, help="the update's scale is this over --lora")
    parser.add_argument(
        "--deck-weights",
        help="a JSON {deck: weight}: how often each deck is the learner's (default 1); the decks it pilots worst",
    )
    parser.add_argument(
        "--opponent-decks",
        help="a deck list: league/rules opponents pilot only these (a deck-specific exploiter: the main on its weak decks)",
    )
    parser.add_argument(
        "--opponent-weights",
        help="JSON opponent play-share weights ({leaders: [{code, playRate}]} or {deck_or_leader: weight}) for weighted opponent sampling",
    )
    parser.add_argument(
        "--opponent-temper", type=float, default=0.7,
        help="exponent applied to --opponent-weights play shares before mixing with --opponent-floor (1.0: raw share)",
    )
    parser.add_argument(
        "--opponent-floor", type=float, default=0.15,
        help="uniform mixture floor blended with tempered --opponent-weights so rare opponents stay covered",
    )
    parser.add_argument(
        "--deck-power", type=float, default=0.0,
        help="draw the learner's deck with its --deck-weights weight times (1 - its training win rate) ** this (0: fixed weights)",
    )
    parser.add_argument(
        "--matchup-power", type=float, default=0.0,
        help="with --opponent-decks: draw a target deck with weight (1 - learner's win rate against it) ** this (0: uniform)",
    )
    parser.add_argument(
        "--teacher", nargs="*", default=[],
        help="deck=checkpoint or leader=checkpoint (a Leader card number: every deck of that Leader): whenever the learner pilots that deck, pull it toward that specialist's policy (kickstarting)",
    )
    parser.add_argument(
        "--train-cards", nargs="*", default=[],
        help="with --lora: also train these cards' card-table rows (cards only the adapter's deck plays)",
    )
    parser.add_argument(
        "--variant-share", type=float, default=0.0,
        help="share of drawn decks played as one of their variants (bridge/deck-variants.ts), where a deck has any",
    )
    parser.add_argument("--kick", type=float, default=1.0, help="weight of the --teacher cross-entropy")
    parser.add_argument(
        "--kick-final", type=float, default=None,
        help="the --teacher weight at the last iteration, reached linearly from --kick (default: --kick throughout): "
             "the learner copies the specialist first, then improves on it",
    )
    parser.add_argument("--resume-every", type=int, default=1, help="iterations between resume checkpoints in <out>/resume")
    parser.add_argument(
        "--schedule", type=int, default=0, metavar="N",
        help="play every ordered pairing of the pool at least N times a cycle, in a shuffled order, rather than "
             "drawing each game's decks; --deck-weights and --deck-power add repeats, --mirror adds mirrors (0: draw)",
    )
    parser.add_argument(
        "--rivals", metavar="DIR",
        help="with --lora and --league: adapters trained side by side, DIR/<name>/builds.txt each; a league "
             "opponent on a rival's deck is that rival's adapter, and this run's goes to DIR/<--rival>/iter-NNNN",
    )
    parser.add_argument("--rival", help="this run's name under --rivals")
    parser.add_argument("--rivals-keep", type=int, default=2, help="past rival rounds kept beside latest and base")
    parser.add_argument(
        "--pause-after", type=int, default=None, metavar="K",
        help="stop after iteration K, resumable, without changing the schedules --iterations sets: rivals too "
             "many to hold in memory at once take their rounds in turn",
    )
    parser.add_argument(
        "--profile", action="store_true",
        help="the bridge workers time their own stages too (engine, encoding, JSON, idle), in collect_breakdown.worker",
    )
    args = parser.parse_args()
    if args.rivals and not (args.rival and args.lora and args.league and args.opponent_decks):
        raise SystemExit("--rivals needs --rival, --lora, --league and --opponent-decks")
    if args.schedule and (args.close or args.opponent_decks):
        raise SystemExit("--schedule plays every pairing in turn; --close and --opponent-decks choose the deck across instead")
    schedule = args.lr_schedule or ("linear" if args.lr_final is not None else "constant")
    lr_final = args.lr_final if args.lr_final is not None else (args.lr / 10 if schedule == "onecycle" else args.lr)

    # A stopped run left `<out>/resume`; this command continues it, and only
    # if it is the same run. `resume.old` is the previous one, kept only
    # while a new one is moved into place (`save_resume`).
    out = Path(args.out)
    identity = resume_identity(args, schedule, lr_final)
    resume_dir, resume = out / "resume", None
    for candidate in (resume_dir, out / "resume.old"):
        if (candidate / "state.json").exists():
            resume = json.loads((candidate / "state.json").read_text())
            resume_from = candidate
            break
    if resume is not None:
        differ = resume_mismatches(resume["run"], identity)
        if differ:
            raise SystemExit(f"{resume_from} continues a run with other arguments:\n  " + "\n  ".join(differ)
                             + f"\nRun the command that started it to resume, or remove {resume_from} to start over.")
        if resume["done"]:
            print(f"{out} finished at iteration {resume['iteration']}/{args.iterations}; nothing to resume", flush=True)
            return

    # An uncapped buffer cache beside the bridge workers pushes the machine into swap.
    mx.set_cache_limit(8 << 30)
    os.environ["SYS1_RENDERS"] = "none"
    os.environ["SYS1_COMPACT"] = "1"
    if args.profile:
        os.environ["SYS1_PROFILE"] = "1"
    if args.aux_hidden:
        # The bridge sends each decision's full-state summary; only the
        # auxiliary head's targets are read from it.
        os.environ["SYS1_PRIVILEGED"] = "1"
    from .env import VectorEnv

    init = Path(args.init)
    config = json.loads((init / "config.json").read_text())
    check_version(config, init)
    init_widths = {"glob": globals_of(config), "option_num": options_of(config), "card_num": cards_of(config)}
    if zones_of(config) not in (V2_ZONES, V6_ZONES, ZONES):
        raise SystemExit(f"{init} reads {zones_of(config)} zones; train from a compact version 2 or {COMPACT_VERSION} checkpoint")
    if (globals_of(config) < GLOBAL_NUMBERS or zones_of(config) < ZONES or options_of(config) < OPTION_NUMBERS
            or cards_of(config) < CARD_NUMBERS or kinds_of(config) < KINDS):
        # Full-model runs widen input layers (`load_widened`) to the current
        # encoding; LoRA adapters stay at their frozen base pack's widths and
        # slice incoming rollout decisions to match.
        if not (config.get("lora") or args.lora):
            config = {**config, "compact_version": COMPACT_VERSION, "globals": GLOBAL_NUMBERS, "zones": ZONES,
                      "options": OPTION_NUMBERS, "card_numbers": CARD_NUMBERS, "kinds": KINDS}
    model_zones = zones_of(config)
    model_globs = globals_of(config)
    model_opts = options_of(config)
    model_card_nums = cards_of(config)
    model_kinds = kinds_of(config)
    if args.aux_hidden:
        config = {**config, "aux": AUX_DIM}
    use_text_encoder = bool(args.text_encoder or config.get("text_encoder"))
    text_encoder = None
    card_ids_np: np.ndarray | None = None
    card_ids_mx: mx.array | None = None
    facts_np: np.ndarray | None = None
    if use_text_encoder:
        existing_meta = config.get("text_encoder") or {}
        max_len = int(existing_meta.get("max_len", args.text_max_len))
        card_ids_np, vocab_size = encode_card_table(DATA / "cards.json", max_len=max_len)
        meta = {
            "vocab": int(existing_meta.get("vocab", vocab_size)),
            "d": config["d"],
            "layers": int(existing_meta.get("layers", args.text_layers)),
            "heads": int(existing_meta.get("heads", args.text_heads)),
            "max_len": max_len,
        }
        config = {**config, "cards": card_ids_np.shape[0] - 1, "text_encoder": meta}
        mx.random.seed(0)
        text_encoder = CardTextEncoder(
            vocab=meta["vocab"],
            d=meta["d"],
            layers=meta["layers"],
            heads=meta["heads"],
            max_len=meta["max_len"],
            compute=getattr(mx, args.compute),
        )
        card_ids_mx = mx.array(card_ids_np)
    if args.card_facts_coef > 0:
        facts_np = encode_card_facts(DATA / "cards.json", DATA / "card-features.json")
        config = {**config, "card_facts_dim": int(facts_np.shape[1])}
    # A start that reads frozen card vectors keeps reading the same ones.
    card_vectors_np = load_card_vectors(init) if config.get("card_vectors") else None
    model = CompactScorer(
        config["cards"],
        config["d"],
        config["layers"],
        config["heads"],
        compute=getattr(mx, args.compute),
        zones=model_zones,
        aux=config.get("aux", 0),
        globs=model_globs,
        opts=model_opts,
        card_nums=model_card_nums,
        text_encoder=text_encoder,
        facts_dim=config.get("card_facts_dim", 0),
        kinds=model_kinds,
        card_vectors=card_vectors_np,
    )
    if facts_np is not None:
        object.__setattr__(model, "card_facts", mx.array(facts_np))
    resumed = config.get("lora")
    if resumed:
        # Continuing a deck adapter: its factors load with its base's weights
        # and stay the only thing that trains. `base` names the pack it goes
        # over (export_adapter), which is no longer this run's start.
        if args.lora and args.lora != resumed["rank"]:
            raise SystemExit(f"{init} carries a rank-{resumed['rank']} adapter, not rank {args.lora}")
        add_lora(model, resumed["rank"], resumed["alpha"])
        config = {**config, "lora": {**resumed, "base": resumed.get("base", config["init"])}}
    # A start without the auxiliary head, text encoder, or card-facts head loads
    # everything else; the new modules start fresh.
    load_widened(
        model,
        init / "weights.safetensors",
        strict=not args.aux_hidden and not use_text_encoder and not (args.card_facts_coef > 0),
    )
    if args.lora and not resumed:
        # A deck adapter: the start's weights frozen, only the low-rank updates train.
        config = {**config, "lora": {"rank": args.lora, "alpha": args.lora_alpha, "base": args.init}}
        adapted = add_lora(model, args.lora, args.lora_alpha)
        trainable = sum(v.size for _, v in tree_flatten(model.trainable_parameters()))
        print(f"lora rank {args.lora} on {len(adapted)} layers: {trainable / 1e3:.0f}k trainable parameters", flush=True)
    # A deck adapter may also train the card-table rows of cards only its deck
    # plays: LoRA leaves the table frozen, and the general run, where the deck is
    # a few percent of games, barely moves a card no other list carries. Every
    # other row's gradient is zeroed, so no other deck's cards change.
    card_rows = None
    if args.train_cards:
        if not config.get("lora"):
            raise SystemExit("--train-cards trains rows beside a deck adapter (--lora)")
        if model.card is None:
            raise SystemExit("--train-cards requires a per-card ID table (incompatible with --text-encoder)")
        names = sorted(json.loads((DATA / "cards.json").read_text()))
        unknown = [c for c in args.train_cards if c not in names]
        if unknown:
            raise SystemExit(f"--train-cards: unknown cards {unknown}")
        model.card.unfreeze(keys=["weight"])
        mask = np.zeros((model.card.weight.shape[0], 1), dtype=np.float32)
        mask[[names.index(c) for c in args.train_cards]] = 1.0
        card_rows = mx.array(mask)
        config = {**config, "trained_cards": sorted(set(config.get("trained_cards", [])) | set(args.train_cards))}
    if resume is not None:
        # The model is built as the run built it (widened, adapter, aux head),
        # then takes the weights it had reached, adapter factors included.
        model.load_weights(str(resume_from / "weights.safetensors"))
    mx.eval(model.parameters())
    freeze_encoder = bool(args.freeze_encoder)
    if freeze_encoder:
        if model.text_encoder is None:
            raise SystemExit("--freeze-encoder needs --text-encoder, or an --init that carries one")
        model.text_encoder.freeze()
        if args.card_facts_coef:
            # The card-facts loss regularises the encoder's representation;
            # with the encoder frozen it would only train the probe head.
            print("frozen encoder: card-facts loss off", flush=True)
            args.card_facts_coef = 0.0
    policy = LivePolicy(model, card_ids=card_ids_mx, zones=model_zones, globs=model_globs, opts=model_opts, card_nums=model_card_nums)
    optimizer = optim.AdamW(learning_rate=args.lr, weight_decay=0.0)
    if resume is not None:
        # Before `apply` is compiled below: it captures `optimizer.state` as it
        # is defined. The moments and the step continue where they stopped.
        optimizer.state = tree_unflatten(list(mx.load(str(resume_from / "optimizer.safetensors")).items()))
        mx.eval(optimizer.state)
    grad_fn = nn.value_and_grad(model, partial(losses, clip=args.clip, value_coef=args.value_coef,
                                               aux_coef=args.aux_hidden,
                                               kick_coef=1.0 if args.teacher else 0.0,
                                               card_facts_coef=args.card_facts_coef))
    # One optimizer step averages `--minibatch` decisions, taken in chunks of
    # `--micro` in size order: a chunk pads only to its neighbours, where one
    # random minibatch would pad every row to its largest decision.
    @partial(mx.compile, inputs=[model.state], outputs=[model.state])
    def gradient(batch, ent_w):
        (loss, stats), grads = grad_fn(model, batch, ent_w)
        return loss, stats, grads

    rv_data = load_replay_value_corpus(args.replay_value_corpus, split=args.replay_value_split) if args.replay_value_corpus else None
    rv_rng = np.random.default_rng(11)
    rv_last_stats: list[float] = []
    if rv_data is not None:
        print(f"replay-value: {len(rv_data[0])} decisions from {args.replay_value_corpus} (coef={args.replay_value_coef}, batch={args.replay_value_batch}, trunk_scale={args.replay_value_trunk_scale}, split={args.replay_value_split})", flush=True)
        rv_grad_fn = nn.value_and_grad(
            model,
            partial(replay_value_losses, coef=args.replay_value_coef, trunk_grad_scale=args.replay_value_trunk_scale),
        )

        @partial(mx.compile, inputs=[model.state], outputs=[model.state])
        def rv_gradient(batch):
            (loss, mse), grads = rv_grad_fn(model, batch)
            return loss, mse, grads

    hbc_data = None
    hbc_rng = np.random.default_rng(13)
    hbc_last_stats: list[float] = []
    hbc_grad_fn = None
    hbc_gradient = None
    if args.human_bc_corpus:
        hbc_leaders_filter = set(args.human_bc_leaders) if args.human_bc_leaders else None
        hbc_data = load_human_bc_corpus(Path(args.human_bc_corpus), leaders=hbc_leaders_filter)
        if hbc_data is not None:
            print(f"human-bc: {len(hbc_data[2])} winning-player decisions from {args.human_bc_corpus} (coef={min(args.human_bc_coef, 0.05)}->{min(args.human_bc_final, 0.05)}, batch={args.human_bc_batch})", flush=True)
            hbc_grad_fn = nn.value_and_grad(model, human_bc_losses)

            @partial(mx.compile, inputs=[model.state], outputs=[model.state])
            def hbc_gradient(batch, coef_mx):
                (loss, nll), grads = hbc_grad_fn(model, batch, coef_mx)
                return loss, nll, grads

    state = [model.state, optimizer.state]

    # Columns `load_widened` added start at zero, and Adam moves a weight by
    # about the learning rate a step whatever its gradient: at a warm start's
    # rate they cannot reach the scale of the columns beside them in one run.
    # `--new-columns-lr` multiplies only their step.
    widths = {"glob": model_globs, "option_num": model_opts, "card_num": model_card_nums}
    new_columns = {} if args.new_columns_lr == 1 or config.get("lora") else {
        name: start for name, start in init_widths.items() if start < widths[name]}
    if new_columns:
        print(f"new input columns at {args.new_columns_lr}x the step: "
              + ", ".join(f"{name}[{start}:{widths[name]}]" for name, start in new_columns.items()), flush=True)

    @partial(mx.compile, inputs=state, outputs=state)
    def apply(grads):
        grads, _ = optim.clip_grad_norm(grads, 1.0)
        before = {name: getattr(model, name).layers[0].weight for name in new_columns}
        optimizer.update(model, grads)
        for name, start in new_columns.items():
            layer = getattr(model, name).layers[0]
            boosted = before[name] + args.new_columns_lr * (layer.weight - before[name])
            layer.weight = mx.concatenate([layer.weight[:, :start], boosted[:, start:]], axis=1)

    def step(indices: np.ndarray, extras: dict, ent_w: mx.array, hbc_coef: mx.array | None = None) -> np.ndarray:
        indices = size_order(corpus, indices)
        total, stats_sum = None, np.zeros(8)
        for c in range(0, len(indices), args.micro):
            chunk = indices[c : c + args.micro]
            share = len(chunk) / len(indices)
            # A frozen encoder is not in the training graph at all: the batch
            # reads the cached matrix, which is the same forward pass without
            # the encoder's forward and backward.
            batch = collate(corpus, chunk, extras, card_ids=None if freeze_encoder else card_ids_np, unknown=model.unknown)
            _, stats, grads = gradient(batch, ent_w)
            scaled = tree_map(lambda g: g * share, grads)
            total = scaled if total is None else tree_map(mx.add, total, scaled)
            mx.eval(total, stats)
            stats_sum += np.array([x.item() for x in stats]) * share
        if rv_data is not None:
            rv_corpus, rv_extras = rv_data
            rv_n = min(len(rv_corpus), args.replay_value_batch)
            rv_idx = rv_rng.choice(len(rv_corpus), size=rv_n, replace=False) if rv_n < len(rv_corpus) else np.arange(len(rv_corpus))
            rv_batch = collate(rv_corpus, rv_idx, rv_extras, card_ids=None if freeze_encoder else card_ids_np, unknown=model.unknown)
            _, rv_mse, rv_grads = rv_gradient(rv_batch)
            total = tree_map(mx.add, total, rv_grads)
            mx.eval(total, rv_mse)
            rv_last_stats.append(float(rv_mse.item()))
        if hbc_data is not None and hbc_gradient is not None and hbc_coef is not None:
            hbc_corpus, hbc_extras, hbc_valid = hbc_data
            hbc_n = min(len(hbc_valid), args.human_bc_batch)
            hbc_idx = hbc_rng.choice(hbc_valid, size=hbc_n, replace=False) if hbc_n < len(hbc_valid) else hbc_valid
            hbc_batch = collate(hbc_corpus, hbc_idx, hbc_extras, card_ids=None if freeze_encoder else card_ids_np, unknown=model.unknown)
            _, hbc_nll, hbc_grads = hbc_gradient(hbc_batch, hbc_coef)
            total = tree_map(mx.add, total, hbc_grads)
            mx.eval(total, hbc_nll)
            hbc_last_stats.append(float(hbc_nll.item()))
        if card_rows is not None:
            total["card"]["weight"] = total["card"]["weight"] * card_rows
        apply(total)
        mx.eval(model.parameters(), optimizer.state)
        return stats_sum

    out.mkdir(parents=True, exist_ok=True)
    history: list[dict] = resume["history"] if resume is not None else []

    def save(directory: Path) -> None:
        directory.mkdir(parents=True, exist_ok=True)
        model.save_weights(str(directory / "weights.safetensors"))
        if card_ids_np is not None:
            np.save(directory / "card_text_ids.npy", card_ids_np)
        if card_vectors_np is not None:
            np.save(directory / CARD_VECTORS_FILE, card_vectors_np)
        (directory / "config.json").write_text(json.dumps({**config, "init": args.init, "compact_ppo": history}))

    rng = np.random.default_rng(1)
    env = VectorEnv(args.workers)
    eval_env = VectorEnv(args.eval_workers)
    deck_ids, _ = catalog(env)
    pilot = None
    if args.pilot_decks:
        pilot = sorted(read_deck_list(Path(args.pilot_decks)))
        # A variant is piloted as itself: an adapter can be trained across
        # every build of its Leader.
        builds = {v for ids in deck_variants(env).values() for v in ids}
        unknown = set(pilot) - set(deck_ids) - builds
        if unknown:
            raise SystemExit(f"not training decks: {sorted(unknown)}")
    league = None
    if args.league > 0:
        league = League(np.random.default_rng(2), args.league_power, size=args.league_size)
        # AlphaStar's league starts from the supervised agent; here, the run's
        # start -- or, for a deck adapter, the base it goes over: the adapter
        # is tuned to its own deck, and as an opponent it would pilot every
        # other deck worse than the generalist does.
        start = Path(config["lora"]["base"]) if config.get("lora") else init
        if resume is not None:
            league.restore(resume["league"], CompactPolicy)
        else:
            league.add("init", CompactPolicy(start), start)
            for seed_path in map(Path, args.league_seed):
                if seed_path.resolve() == start.resolve():
                    continue
                league.add(f"{seed_path.parent.name}/{seed_path.name}", CompactPolicy(seed_path), seed_path)
    teachers = {}
    # A key is a training deck or a Leader card number, which stands for every
    # training deck of that Leader (and so every build drawn as one of their
    # variants); a checkpoint named twice is loaded once.
    leaders = deck_leaders(env) if (args.teacher or args.opponent_weights or args.replay_starts) else {}
    opp_weights_map: dict[str, float] | None = None
    if args.opponent_weights:
        raw_ow = json.loads(Path(args.opponent_weights).read_text())
        if isinstance(raw_ow, dict) and "leaders" in raw_ow:
            opp_weights_map = {row["code"]: float(row["playRate"]) for row in raw_ow["leaders"]}
        else:
            opp_weights_map = {k: float(v) for k, v in raw_ow.items()}
    loaded: dict[str, object] = {}
    for spec in args.teacher:
        key, _, path = spec.partition("=")
        decks = [key] if key in deck_ids else [d for d in deck_ids if leaders.get(d) == key]
        if not decks:
            raise SystemExit(f"--teacher {spec}: {key} is neither a training deck nor a training deck's Leader")
        if path not in loaded:
            teacher_policy = CompactPolicy(Path(path))
            merge_lora(teacher_policy.model)
            teacher_policy.refresh()
            loaded[path] = teacher_policy
        for deck in decks:
            teachers[deck] = loaded[path]
        if key not in deck_ids:
            teachers[f"replay:{key}"] = loaded[path]
        elif (ldr := leaders.get(key)) and f"replay:{ldr}" not in teachers:
            teachers[f"replay:{ldr}"] = loaded[path]
    replay_starts = load_replay_starts(Path(args.replay_starts)) if args.replay_starts else None
    if replay_starts is not None:
        print(f"replay-starts: {len(replay_starts)} snapshots from {args.replay_starts} (prob={args.replay_prob})", flush=True)
    rollouts = Rollouts(env, args.concurrent, args.workers, args.rules, rng, "cppo",
                        league=league, league_share=args.league, pilot=pilot, deck_ids=deck_ids,
                        mirror=args.mirror, close=args.close,
                        opponent_pilot=sorted(read_deck_list(Path(args.opponent_decks))) if args.opponent_decks else None,
                        deck_weights=json.loads(Path(args.deck_weights).read_text()) if args.deck_weights else None,
                        matchup_power=args.matchup_power, deck_power=args.deck_power, teachers=teachers,
                        variants=deck_variants(env) if args.variant_share else None, variant_share=args.variant_share,
                        schedule=args.schedule,
                        rivals=Rivals(Path(args.rivals), Path(config["lora"]["base"]), np.random.default_rng(3), keep=args.rivals_keep)
                        if args.rivals else None,
                        opponent_weights=opp_weights_map, opponent_temper=args.opponent_temper, opponent_floor=args.opponent_floor,
                        leaders_map=leaders, replay_starts=replay_starts, replay_prob=args.replay_prob)

    # Everything that carries from one iteration to the next, so a run that
    # stops and resumes is the run that did not: the weights, the optimizer's
    # moments and step, the iteration (which places the learning-rate and
    # `--kick` schedules and names the snapshots), the log so far, the
    # generator shared by the rollouts' draws and the update's minibatch
    # order, the rollouts' counters and deck statistics, and the league's
    # members, results and generator. Teachers and frozen opponents are
    # checkpoints read from disk and change nothing as they play. Written to
    # `resume.new` and then moved into place, so a process killed while
    # writing leaves the previous one whole.
    def save_resume(iteration: int, done: bool = False) -> None:
        new, old = out / "resume.new", out / "resume.old"
        shutil.rmtree(new, ignore_errors=True)
        new.mkdir()
        model.save_weights(str(new / "weights.safetensors"))
        mx.save_safetensors(str(new / "optimizer.safetensors"), dict(tree_flatten(optimizer.state)))
        (new / "state.json").write_text(json.dumps({
            "iteration": iteration, "done": done, "run": identity, "history": history,
            "rng": rng.bit_generator.state, "rollouts": rollouts.state(),
            "league": league.state() if league else None,
        }))
        shutil.rmtree(old, ignore_errors=True)
        if resume_dir.exists():
            resume_dir.rename(old)
        new.rename(resume_dir)
        shutil.rmtree(old, ignore_errors=True)

    first = 1
    if resume is not None:
        rng.bit_generator.state = resume["rng"]
        rollouts.restore(resume["rollouts"])
        first = resume["iteration"] + 1
        print(f"resumed {out} after iteration {resume['iteration']}/{args.iterations}", flush=True)
    else:
        if args.eval_every > 0:
            start_eval = play_vs_rules(CompactPolicy(init), eval_env, args.eval_games, seed="ceval-0")
            print(json.dumps({"iteration": 0, "eval_win_rate": start_eval["win_rate"]}), flush=True)
        save(out / "iter-0000")

    # A stop asked for is taken after the iteration in progress, whose games
    # and update are half done. A second signal is not caught, for a stop
    # that cannot wait: the run then resumes from the last iteration saved.
    stop = {"asked": False}

    def ask_stop(signum, frame) -> None:
        stop["asked"] = True
        signal.signal(signal.SIGTERM, signal.SIG_DFL)
        signal.signal(signal.SIGINT, signal.default_int_handler)

    signal.signal(signal.SIGTERM, ask_stop)
    signal.signal(signal.SIGINT, ask_stop)

    # Every collection runs on the collector's thread: the one that tops the
    # batch up before an update, with the live weights, and the one that plays
    # on through the update with `behaviour`, a snapshot of the weights from
    # before it. A snapshot shares the live model's arrays, which MLX never
    # changes in place, so taking one copies nothing.
    collector = Collector()
    # The trainer gives up the GIL at every GPU wait and needs it back to
    # queue the next step; at the default 5 ms, a collector busy in Python
    # holds it that long each time, and the GPU sits idle meanwhile.
    sys.setswitchinterval(0.0005)
    # (`compute`, an MLX dtype, does not deep-copy; it is shared as it is.)
    behaviour = LivePolicy(
        copy.deepcopy(model, {id(model.compute): model.compute}),
        card_ids=card_ids_mx,
        zones=model_zones,
        globs=model_globs,
        opts=model_opts,
        card_nums=model_card_nums,
    )

    def collect(policy, version: int, batch: list[list[dict]], until: threading.Event | None = None) -> list[list[dict]]:
        collector.submit(lambda: rollouts.collect(policy, version, args.decisions, batch, until))
        return collector.result()

    batch: list[list[dict]] = rollouts.start()
    iteration = first - 1
    try:
        for iteration in range(first, args.iterations + 1):
            version = iteration - 1
            if rollouts.rivals:
                rollouts.rivals.advance(iteration)
            timers.take()
            t0 = time.perf_counter()
            carried = sum(map(len, batch))
            batch = collect(policy, version, batch)
            t1 = time.perf_counter()
            collect_breakdown = breakdown(t1 - t0, args.workers)

            records = []
            for traj, steps in enumerate(batch):
                for record in steps:
                    record["traj"] = traj
                    records.append(record)
            batch = []
            # The update's weights are `version` until it ends: the games go on
            # under a snapshot of them, and what they finish is the start of
            # the next batch.
            behaviour.model.update(model.parameters())
            behaviour.refresh()
            until = threading.Event()
            collector.submit(lambda: rollouts.collect(behaviour, version, args.decisions, [], until))
            adv, returns = gae(records, args.lam, args.gamma)
            behind = version - np.array([r["version"] for r in records])
            keep = np.flatnonzero(behind <= MAX_STALENESS)
            records = [records[i] for i in keep]
            adv, returns = adv[keep], returns[keep]
            kick = None
            teacher_s = 0.0
            if args.teacher:
                final_kick = args.kick if args.kick_final is None else args.kick_final
                kick = args.kick + (final_kick - args.kick) * (iteration - 1) / max(args.iterations - 1, 1)
                if kick > 0:
                    t_teach0 = time.perf_counter()
                    by_teacher: dict[int, tuple[object, list[dict]]] = {}
                    for r in records:
                        teacher = teachers.get(r["deck"])
                        if teacher is not None:
                            by_teacher.setdefault(id(teacher), (teacher, []))[1].append(r)
                    for teacher, group in by_teacher.values():
                        tprobs, _ = teacher.score(group, chunk=512)
                        for r, t in zip(group, tprobs):
                            t = t.astype(np.float64)
                            r["probs"] = (t / t.sum()).astype(np.float32)
                    teacher_s = time.perf_counter() - t_teach0
            corpus_records = (
                known_cards(known_options(known_globals(known_zones(records, model_zones), model_globs), model_opts), model_card_nums)
                if (model_zones < ZONES or model_globs < GLOBAL_NUMBERS or model_opts < OPTION_NUMBERS or model_card_nums < CARD_NUMBERS)
                else records
            )
            corpus = CompactCorpus.from_records(corpus_records)
            extras = {
                "chosen": np.array([r["chosen"] for r in records], dtype=np.int32),
                "old_logp": np.array([r["old_logp"] for r in records], dtype=np.float32),
                "advantage": normalised(adv, records, args.deck_norm),
                "returns": returns.astype(np.float32),
                **({"aux_target": np.stack([r["hidden"] for r in records])} if args.aux_hidden else {}),
            }
            if args.teacher:
                extras["kick_w"] = np.full(len(records), kick, dtype=np.float32)
            optimizer.learning_rate = learning_rate(
                schedule, iteration, args.iterations, args.lr, lr_final, args.lr / args.lr_div, args.warmup)
            ent_final = args.entropy_coef if args.entropy_final is None else args.entropy_final
            ent_cur = args.entropy_coef + (ent_final - args.entropy_coef) * (iteration - 1) / max(args.iterations - 1, 1)
            ent_mx = mx.array(ent_cur, dtype=mx.float32)
            hbc_cur = 0.0
            hbc_mx = None
            if hbc_data is not None:
                c0 = min(args.human_bc_coef, 0.05)
                c1 = min(args.human_bc_final, 0.05)
                prog = (iteration - 1) / max(args.iterations - 1, 1)
                hbc_cur = c1 + 0.5 * (c0 - c1) * (1.0 + math.cos(math.pi * prog))
                hbc_mx = mx.array(hbc_cur, dtype=mx.float32)
            sums, n, stopped = np.zeros(8), 0, False
            # One pass over the batch: every decision is one gradient step.
            order = rng.permutation(len(records))
            kls = []
            for s in range(0, len(order) - args.minibatch + 1, args.minibatch):
                values = step(order[s : s + args.minibatch], extras, ent_mx, hbc_mx)
                sums += values
                n += 1
                # The KL is read on minibatches the update has not stepped on
                # yet, so it runs ahead of the drift; a short running mean
                # keeps one noisy minibatch from ending the update.
                kls = (kls + [values[3]])[-4:]
                if len(kls) >= 2 and np.mean(kls) > args.target_kl:
                    stopped = True
                    break
            rv_mse_mean = float(np.mean(rv_last_stats)) if rv_last_stats else None
            rv_last_stats.clear()
            hbc_nll_mean = float(np.mean(hbc_last_stats)) if hbc_last_stats else None
            hbc_last_stats.clear()
            if use_text_encoder:
                policy.refresh()
            t2 = time.perf_counter()
            until.set()
            batch = collector.result()
            overlap = {"overlap_decisions": sum(map(len, batch)),
                       "overlap_breakdown": breakdown(time.perf_counter() - t1, args.workers)}
            results = rollouts.take_results()
            n = max(n, 1)
            elapsed = time.perf_counter() - t0
            entry = {
                "iteration": iteration, "decisions": len(records), "stale_dropped": int((behind > MAX_STALENESS).sum()),
                **results,
                "rules_win_rate": results["rules_won"] / max(results["rules_games"], 1),
                **({"league_win_rate": results["league_won"] / max(results["league_games"], 1),
                    "league": league.table()} if league else {}),
                "policy_loss": sums[0] / n, "value_loss": sums[1] / n, "entropy": sums[2] / n,
                **({"replay_value_mse": round(rv_mse_mean, 5)} if rv_mse_mean is not None else {}),
                **({"human_bc_nll": round(hbc_nll_mean, 5), "human_bc_coef": round(hbc_cur, 5)} if hbc_nll_mean is not None else {}),
                "approx_kl": sums[3] / n, "clipped": sums[4] / n, "aux_loss": sums[5] / n,
                **({"card_facts_loss": sums[7] / n} if args.card_facts_coef > 0 else {}),
                **({"kick_loss": sums[6] / n, "kick": kick, "taught": sum("probs" in r for r in records),
                    "teacher_s": round(teacher_s, 1)} if args.teacher else {}),
                **({"vs_deck": rollouts.vs_table()} if args.matchup_power else {}),
                **({"rivals": rollouts.rivals.take()} if rollouts.rivals else {}),
                **({"pilot_deck": rollouts.pilot_table()} if args.deck_power else {}),
                **({"schedule": rollouts.schedule.log()} if rollouts.schedule else {}),
                "steps": n, "stopped_early": stopped,
                "collect_s": round(t1 - t0, 1), "train_s": round(t2 - t1, 1),
                "iter_s": round(elapsed, 1),
                "decisions_per_s": round(len(records) / max(elapsed, 1e-9)),
                "carried": carried, **overlap,
                "collect_breakdown": collect_breakdown,
                "lr": float(optimizer.learning_rate.item() if hasattr(optimizer.learning_rate, "item") else optimizer.learning_rate),
            }
            if args.eval_every > 0 and iteration % args.eval_every == 0:
                # The pool keeps playing on the bridge workers; evaluations use
                # their own. They read the checkpoint back in float32, as the
                # web pack runs it, whatever `--compute` trained it in.
                seed = f"ceval-{iteration}"
                save(out / f"iter-{iteration:04d}")
                current = CompactPolicy(out / f"iter-{iteration:04d}")
                now = play_vs_rules(current, eval_env, args.eval_games, seed=seed)
                start = play_vs_rules(CompactPolicy(init), eval_env, args.eval_games, seed=seed)
                gain, se, _ = paired_difference(now["outcomes"], start["outcomes"])
                entry.update({"eval_win_rate": now["win_rate"], "start_eval_win_rate": start["win_rate"],
                              "gain_vs_start": gain, "gain_vs_start_se": se})
                if pilot:
                    # The same games, only those the learner piloted a pilot deck in:
                    # the specialist's own claim, beside the whole-pool one above.
                    keys = {k for k, deck in now["piloted"].items() if deck in pilot}
                    mine = {k: now["outcomes"][k] for k in keys}
                    gain, se, _ = paired_difference(mine, {k: start["outcomes"][k] for k in keys & start["outcomes"].keys()})
                    entry.update({"pilot_eval_win_rate": float(np.mean(list(mine.values()))) if mine else None,
                                  "pilot_gain_vs_start": gain, "pilot_gain_vs_start_se": se, "pilot_eval_games": len(mine)})
                # Against the rules agents the gain can level off while the
                # policy keeps improving at what they do not punish: the
                # checkpoint `--h2h-back` iterations older is the other measure.
                older = out / f"iter-{iteration - args.h2h_back:04d}"
                if args.h2h_back > 0 and older.exists():
                    duel = head_to_head(current, CompactPolicy(older), eval_env, args.h2h_games, seed=f"ch2h-{iteration}")
                    entry.update({"h2h_back": older.name, "h2h_back_win_rate": duel["win_rate"], "h2h_back_ci95": duel["ci95"]})
            if args.save_every > 0 and iteration % args.save_every == 0:
                save(out / f"iter-{iteration:04d}")
            if args.rivals:
                snapshot = Path(args.rivals) / args.rival / f"iter-{iteration:04d}"
                save(snapshot)
                (snapshot / "done").touch()
            if league and args.league_every > 0 and iteration % args.league_every == 0:
                member = out / "league" / f"iter-{iteration:04d}"
                save(member)
                league.add(member.name, CompactPolicy(member), member)
            history.append(entry)
            print(json.dumps(entry), flush=True)
            (out / "config.json").write_text(json.dumps({**config, "init": args.init, "compact_ppo": history}))
            model.save_weights(str(out / "weights.safetensors"))
            if args.stop_league_win is not None and len(history) >= args.stop_window:
                recent = history[-args.stop_window:]
                won, games = sum(e["league_won"] for e in recent), sum(e["league_games"] for e in recent)
                if games and won / games >= args.stop_league_win:
                    print(json.dumps({"stopped": iteration, "league_win_rate": won / games}), flush=True)
                    break
            if stop["asked"] or iteration % args.resume_every == 0:
                save_resume(iteration)
            if (stop["asked"] or iteration == args.pause_after) and iteration < args.iterations:
                print(f"stopped after iteration {iteration}/{args.iterations}; run the same command again to resume",
                      flush=True)
                return
        # Whatever ended the run, `final` is its last weights; the resume
        # state is marked done, so the same command run again does nothing.
        save(out / "final")
        save_resume(iteration, done=True)
    finally:
        collector.close()
        env.close()
        eval_env.close()


if __name__ == "__main__":
    main()
