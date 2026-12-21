"""How well a checkpoint converts recorded mid-game positions, against another checkpoint from the same ones.

    .venv/bin/python -m sys1.late_positions checkpoints/<candidate> --baseline checkpoints/<baseline> \\
        --starts data/<harvest>/midgame-starts.jsonl --leader OP17-039 --turns-to-end 1,3 \\
        --opponents checkpoints/<adapters>.json --reference checkpoints/<base> --repeats 16 --out <file.json>

A full game spends most of its decisions far from the one that settled it, so
a pilot that throws away won positions late is hard to see in a win rate over
whole games. Here every game starts from a harvested `TableSnapshot` in which
`--leader` is the seat to move, `--repeats` times with the hidden cards dealt
afresh from each seed (the bridge determinizes a snapshot reset), once with the
candidate in that seat and once with the baseline. Both arms see the same deal,
so the difference per (start, repeat) is the candidate's play minus the
baseline's. The other seat is the specialist adapter for its Leader from
`--opponents` when there is one, otherwise `--reference`.
"""

from __future__ import annotations

import argparse
import json
import os
from collections import defaultdict
from pathlib import Path

import numpy as np

from .evaluate import play
from .policy import load_policy


def load_starts(path: Path, leader: str, turns_to_end: set[int] | None, runs: tuple[str, ...]) -> list[dict]:
    """Unique starts where `leader` is to move; a harvest oversamples some rows twice."""
    seen: set[tuple] = set()
    starts = []
    for line in path.read_text().splitlines():
        row = json.loads(line)
        snap = row["snapshot"]
        mover = snap["turnPlayer"]
        if leader != "any" and snap["players"][mover]["leader"]["cardNumber"] != leader:
            continue
        if turns_to_end is not None and row.get("turnsToEnd") not in turns_to_end:
            continue
        if runs and not any(row.get("runDir", "").startswith(r) for r in runs):
            continue
        key = (row["matchId"], row["turn"])
        if key in seen:
            continue
        seen.add(key)
        other = "p2" if mover == "p1" else "p1"
        starts.append({
            "snapshot": snap, "seat": mover, "opponent": snap["players"][other]["leader"]["cardNumber"],
            "won": row.get("winner") == mover, "turnsToEnd": row.get("turnsToEnd"),
            "matchId": row["matchId"], "turn": row["turn"], "runDir": row.get("runDir"),
        })
    return starts


def merged(checkpoint: Path):
    """A policy with any LoRA folded in: an opponent seat only ever scores, never trains."""
    from .compact import CompactPolicy, merge_lora

    policy = load_policy(checkpoint)
    if isinstance(policy, CompactPolicy) and policy.config.get("lora"):
        merge_lora(policy.model)
        policy.refresh()
    return policy


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("candidate")
    parser.add_argument("--baseline", required=True)
    parser.add_argument("--starts", required=True, help="midgame-starts.jsonl from harvest-match-replays")
    parser.add_argument("--leader", required=True, help="the Leader whose seat the two arms play, or `any`")
    parser.add_argument("--turns-to-end", help="comma-separated turnsToEnd values to keep (default: all)")
    parser.add_argument("--runs", default="", help="comma-separated runDir prefixes to keep (default: all)")
    parser.add_argument("--opponents", help="JSON mapping Leader codes to specialist checkpoints for the other seat")
    parser.add_argument("--reference", required=True, help="the other seat's pilot when --opponents has no entry")
    parser.add_argument("--repeats", type=int, default=16, help="deals per start; each is played by both arms")
    parser.add_argument("--seed", default="late")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--concurrent", type=int, default=240)
    parser.add_argument(
        "--lookahead",
        help="a scorer-model.json: the candidate arm is the candidate checkpoint with the table bridge's cliff "
        "lookahead (`cliff-lookahead.ts`) run from this pack on its seat; pass the same checkpoint as --baseline",
    )
    parser.add_argument("--out")
    args = parser.parse_args()
    if args.lookahead:
        os.environ["SYS1_LOOKAHEAD_PACK"] = str(Path(args.lookahead).resolve())

    turns = {int(t) for t in args.turns_to_end.split(",")} if args.turns_to_end else None
    runs = tuple(r for r in args.runs.split(",") if r)
    starts = load_starts(Path(args.starts), args.leader, turns, runs)
    if not starts:
        raise SystemExit("no starts match")

    policies = {"cand": load_policy(Path(args.candidate)), "base": load_policy(Path(args.baseline)),
                "ref": merged(Path(args.reference))}
    opponents = json.loads(Path(args.opponents).read_text()) if args.opponents else {}
    for leader in {s["opponent"] for s in starts} & opponents.keys():
        policies[f"ref:{leader}"] = merged(Path(opponents[leader]))

    specs = []
    for i, start in enumerate(starts):
        snap, seat = start["snapshot"], start["seat"]
        other = "p2" if seat == "p1" else "p1"
        ref = f"ref:{start['opponent']}" if f"ref:{start['opponent']}" in policies else "ref"
        decks = {p: f"replay:{snap['players'][p]['leader']['cardNumber']}" for p in ("p1", "p2")}
        for k in range(args.repeats):
            for arm in ("cand", "base"):
                specs.append({**decks, "snapshot": snap, "rules": "none", "seed": f"{args.seed}-{i}-{k}",
                              "seats": {seat: arm, other: ref}, "start": i, "repeat": k, "arm": arm, "seat": seat,
                              **({"lookahead": seat} if args.lookahead and arm == "cand" else {})})

    from .env import VectorEnv

    env = VectorEnv(args.workers)
    try:
        games = play(env, specs, policies, concurrent=args.concurrent)
    finally:
        env.close()

    outcome: dict[tuple[int, int], dict[str, int]] = defaultdict(dict)
    truncated = 0
    cliffs = {"decisions": 0, "overrides": 0}
    for game in games:
        spec = game["spec"]
        for k in cliffs:
            cliffs[k] += game.get("cliffs", {}).get(k, 0)
        if game["truncated"]:
            truncated += 1
            continue
        outcome[(spec["start"], spec["repeat"])][spec["arm"]] = int(game["winner"] == spec["seat"])
    pairs = {key: v for key, v in outcome.items() if len(v) == 2}

    def summarize(keys: list[tuple[int, int]]) -> dict:
        diff = np.array([pairs[k]["cand"] - pairs[k]["base"] for k in keys], dtype=np.float64)
        return {
            "games": len(keys),
            "candidate": float(np.mean([pairs[k]["cand"] for k in keys])),
            "baseline": float(np.mean([pairs[k]["base"] for k in keys])),
            "gain": float(diff.mean()),
            "se": float(diff.std(ddof=1) / np.sqrt(len(diff))) if len(diff) > 1 else float("nan"),
        }

    groups: dict[str, list[tuple[int, int]]] = defaultdict(list)
    per_start: dict[int, list[tuple[int, int]]] = defaultdict(list)
    for key in pairs:
        start = starts[key[0]]
        groups["all"].append(key)
        groups[f"recorded {'win' if start['won'] else 'loss'}"].append(key)
        groups[f"turnsToEnd {start['turnsToEnd']}"].append(key)
        groups[f"vs {start['opponent']}"].append(key)
        per_start[key[0]].append(key)
    summary = {
        "candidate": args.candidate, "baseline": args.baseline, "starts": len(starts), "repeats": args.repeats,
        "truncated": truncated,
        **({"lookahead": args.lookahead, "cliffs": cliffs} if args.lookahead else {}),
        "groups": {name: summarize(keys) for name, keys in sorted(groups.items()) if len(keys) > 1},
        "positions": [
            {"matchId": starts[i]["matchId"], "turn": starts[i]["turn"], "runDir": starts[i]["runDir"],
             "opponent": starts[i]["opponent"], "won": starts[i]["won"], "turnsToEnd": starts[i]["turnsToEnd"],
             **summarize(keys)}
            for i, keys in sorted(per_start.items())
        ],
    }
    print(f"{args.candidate} vs {args.baseline} from {len(starts)} starts x {args.repeats} deals "
          f"({truncated} truncated games dropped)")
    if args.lookahead:
        print(f"  lookahead: {cliffs['overrides']} overrides at {cliffs['decisions']} cliff decisions")
    for name, row in summary["groups"].items():
        print(f"  {row['baseline']:.3f} -> {row['candidate']:.3f}  {row['gain']:+.3f} ± {row['se']:.3f}  "
              f"n={row['games']:4d}  {name}")
    if args.out:
        Path(args.out).write_text(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
