"""Does going first help? The first-player edge of a checkpoint.

    .venv/bin/python -m sys1.turn_order checkpoints/<ckpt> --games 12400 \\
        --out checkpoints/turn-order-op18-eval/self.json

Three arms on the same pairings -- the model (`a`) takes turn 1, takes turn 2,
or the engine rolls it -- each with `a` on both seats of the pairing, so the
seat and the deck cancel and the only thing that moves between the first two
arms is who moves first. The engine derives the deal from the seed and the
deck slots alone (`bridge/turn-order-check.ts` checks it), so the two arms see
the same opening hands.

With `--against`, `b` is that checkpoint instead of the model itself; without
it, self-play. Against the rules agents the number is meaningless -- the OP-18
model beats them 0.984, so there is no headroom for an order effect -- which
is why the opponent is a checkpoint.

The headline is the paired difference `P(a wins | a first) - P(a wins | a
second)`; `P(winner == starter)` in the natural arm is the first-player win
rate as the app deals it. `--decks`/`--only-decks`/`--exclude-decks` narrow
the pool the way the other evaluations do.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from .env import VectorEnv
from .evaluate import DeckFilter, catalog, pairings, play
from .policy import load_policy

ARMS = ("first", "second", "natural")


def arm_specs(env: VectorEnv, games: int, seed: str, decks: str, deck_filter: DeckFilter,
              wanted: tuple[str, ...] = ARMS) -> dict[str, list[dict]]:
    """The named arms' specs on one set of pairings: `a` on each seat of the
    pairing, the starting seat pinned to `a`'s, to `b`'s, or rolled."""
    out: dict[str, list[dict]] = {arm: [] for arm in wanted}
    for p1, p2, game_seed in pairings(env, games, seed, decks, deck_filter):
        for a_seat, b_seat in (("p1", "p2"), ("p2", "p1")):
            for arm in wanted:
                starting = a_seat if arm == "first" else b_seat if arm == "second" else "random"
                out[arm].append({
                    "p1": p1, "p2": p2, "seed": game_seed, "rules": "none",
                    "seats": {a_seat: "a", b_seat: "b"},
                    "startingPlayer": starting, "a_seat": a_seat,
                })
    return out


def play_arm(env: VectorEnv, specs: list[dict], a, b, concurrent: int) -> list[dict]:
    """One arm's games, as rows carrying who started, who won and on what turn."""
    rows = []
    for game in play(env, specs, {"a": a, "b": b}, concurrent=concurrent):
        spec = game["spec"]
        a_seat = spec["a_seat"]
        b_seat = "p2" if a_seat == "p1" else "p1"
        truncated = game["truncated"]
        rows.append({
            "seed": spec["seed"],
            "a_seat": a_seat,
            "deck_a": spec[a_seat],
            "deck_b": spec[b_seat],
            "starting": game["starting"],
            "turn": game["turn"],
            "truncated": truncated,
            "a_won": None if truncated else int(game["winner"] == a_seat),
            "a_started": None if truncated else int(game["starting"] == a_seat),
            "starter_won": None if truncated else int(game["winner"] == game["starting"]),
        })
    return rows


def rate(rows: list[dict], field: str) -> tuple[float, float, int]:
    """Mean and its 95% interval over the rows where `field` is not None."""
    values = [r[field] for r in rows if r[field] is not None]
    if not values:
        return 0.0, 0.0, 0
    mean = float(np.mean(values))
    se = float(np.std(values, ddof=1) / np.sqrt(len(values))) if len(values) > 1 else float("inf")
    return mean, 1.96 * se, len(values)


def paired_difference(first: list[dict], second: list[dict]) -> tuple[float, float, int]:
    """`a`'s win rate first minus second, per (deal, a's seat), the deal held fixed."""
    key = lambda r: (r["seed"], r["a_seat"])
    a = {key(r): r["a_won"] for r in first if r["a_won"] is not None}
    b = {key(r): r["a_won"] for r in second if r["a_won"] is not None}
    shared = sorted(set(a) & set(b))
    d = np.array([a[k] - b[k] for k in shared], dtype=float)
    if len(d) < 2:
        return 0.0, float("inf"), len(d)
    return float(d.mean()), float(1.96 * d.std(ddof=1) / np.sqrt(len(d))), len(d)


def by_group(first: list[dict], second: list[dict], field: str, floor: int = 20) -> dict[str, dict]:
    """The paired difference grouped by `field` of `a`'s row, one entry per value."""
    groups: dict[str, list[tuple[dict, dict]]] = {}
    key = lambda r: (r["seed"], r["a_seat"])
    second_by_key = {key(r): r for r in second}
    for row in first:
        other = second_by_key.get(key(row))
        if other is None or row["a_won"] is None or other["a_won"] is None:
            continue
        groups.setdefault(row[field], []).append((row, other))
    out = {}
    for name, pairs in groups.items():
        if len(pairs) < floor:
            continue
        d = np.array([x["a_won"] - y["a_won"] for x, y in pairs], dtype=float)
        out[name] = {
            "n": len(pairs),
            "first": float(np.mean([x["a_won"] for x, _ in pairs])),
            "second": float(np.mean([y["a_won"] for _, y in pairs])),
            "gain": float(d.mean()),
            "se": float(d.std(ddof=1) / np.sqrt(len(d))) if len(d) > 1 else float("inf"),
        }
    return out


def builder(deck_id: str) -> str:
    """The sealed builder a deck id ends with (`...-value`), or its whole id."""
    tail = deck_id.rsplit("-", 1)[-1]
    return tail if tail in ("grape", "random", "mixed", "value") else "other"


def analyse(arms: dict[str, list[dict]]) -> dict:
    first, second = arms.get("first", []), arms.get("second", [])
    natural = arms.get("natural", [])
    f_rate, f_ci, f_n = rate(first, "a_won")
    s_rate, s_ci, s_n = rate(second, "a_won")
    gain, gain_ci, pairs = paired_difference(first, second)
    starter_rate, starter_ci, starter_n = rate(natural, "starter_won")
    natural_a, natural_a_ci, _ = rate(natural, "a_won")
    natural_first, _, n_first = rate([r for r in natural if r["a_started"] == 1], "a_won")
    natural_second, _, n_second = rate([r for r in natural if r["a_started"] == 0], "a_won")
    per_deck = by_group(first, second, "deck_a", floor=20)
    per_builder = {}
    for row in first:
        row["builder_a"] = builder(row["deck_a"])
    for row in second:
        row["builder_a"] = builder(row["deck_a"])
    per_builder = by_group(first, second, "builder_a", floor=20)
    choice = float(np.mean([max(0.0, r["second"] - r["first"]) for r in per_deck.values()])) if per_deck else 0.0
    wants_second = sorted(
        ({"deck": d, **r} for d, r in per_deck.items() if r["gain"] < -2 * r["se"]),
        key=lambda r: r["gain"],
    )
    turns = np.array([r["turn"] for r in first if r["turn"] is not None], dtype=float)
    return {
        "games": {"first": f_n, "second": s_n, "natural": starter_n},
        "first": {"win_rate": f_rate, "ci95": f_ci},
        "second": {"win_rate": s_rate, "ci95": s_ci},
        "paired_gain": {"gain": gain, "ci95": gain_ci, "pairs": pairs},
        "natural": {
            "starter_win_rate": starter_rate, "ci95": starter_ci, "n": starter_n,
            "a_win_rate": natural_a, "ci95_a": natural_a_ci,
            "a_first_rate": natural_first, "a_first_n": n_first,
            "a_second_rate": natural_second, "a_second_n": n_second,
        },
        "truncated": {
            "first": sum(r["truncated"] for r in first),
            "second": sum(r["truncated"] for r in second),
            "natural": sum(r["truncated"] for r in natural),
        },
        "turns": {
            "median": float(np.median(turns)) if len(turns) else None,
            "p90": float(np.percentile(turns, 90)) if len(turns) else None,
            "max": float(turns.max()) if len(turns) else None,
        },
        "per_deck": per_deck,
        "per_builder": per_builder,
        "choice_value": choice,
        "wants_second": wants_second,
    }


def report(result: dict, name: str) -> str:
    lines = [f"{name}: first-player edge"]
    lines.append(f"  games: {result['games']['first']} first, {result['games']['second']} second, "
                 f"{result['games']['natural']} natural")
    lines.append(f"  a's win rate when first:  {result['first']['win_rate']:.4f} ± {result['first']['ci95']:.4f}")
    lines.append(f"  a's win rate when second: {result['second']['win_rate']:.4f} ± {result['second']['ci95']:.4f}")
    g = result["paired_gain"]
    lines.append(f"  paired gain (first - second): {g['gain']:+.4f} ± {g['ci95']:.4f} over {g['pairs']} paired deals")
    n = result["natural"]
    lines.append(f"  natural arm: P(winner == starter) {n['starter_win_rate']:.4f} ± {n['ci95']:.4f} over {n['n']} games")
    lines.append(f"    a first {n['a_first_rate']:.4f} (n={n['a_first_n']}), "
                 f"a second {n['a_second_rate']:.4f} (n={n['a_second_n']})")
    lines.append(f"  truncated: {result['truncated']}")
    lines.append(f"  game length: median turn {result['turns']['median']}, p90 {result['turns']['p90']}")
    lines.append(f"  choice value (per-deck over always-first): {result['choice_value']:+.4f}")
    lines.append(f"  decks wanting second (>2 SE): {len(result['wants_second'])}")
    for r in result["wants_second"][:20]:
        lines.append(f"    {r['gain']:+.4f} ± {r['se']:.4f}  n={r['n']}  {r['deck']}")
    lines.append("  per builder:")
    for name, r in sorted(result["per_builder"].items()):
        lines.append(f"    {name:8s} n={r['n']:6d}  first {r['first']:.4f} second {r['second']:.4f}  "
                     f"{r['gain']:+.4f} ± {r['se']:.4f}")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("checkpoint")
    parser.add_argument("--against", help="the opponent checkpoint (default: the checkpoint itself, self-play)")
    parser.add_argument("--games", type=int, default=12400, help="games per arm, so half as many pairings")
    parser.add_argument("--seed", default="turn-order-1")
    parser.add_argument(
        "--decks", choices=["all", "featured", "starter", "cross"], default="all",
        help="the kind of pairing, as in sys1.evaluate; the sealed pool is all 'all'",
    )
    parser.add_argument("--only-decks", help="a deck list file: only pairings with at least one of its decks")
    parser.add_argument("--exclude-decks", help="a deck list file: only pairings with none of its decks")
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--concurrent", type=int, default=240)
    parser.add_argument(
        "--arms", default="first,second,natural",
        help="a comma list of the arms to play: first, second, natural (the per-deck read needs only the first two)",
    )
    parser.add_argument("--out", required=True, help="the JSON result, and a .txt report beside it")
    args = parser.parse_args()
    wanted = tuple(a.strip() for a in args.arms.split(",") if a.strip())
    if unknown := set(wanted) - set(ARMS):
        raise SystemExit(f"unknown arms: {sorted(unknown)}")

    deck_filter = DeckFilter.from_files(args.only_decks, args.exclude_decks)
    env = VectorEnv(args.workers)
    try:
        catalog(env)
        a = load_policy(Path(args.checkpoint))
        b = load_policy(Path(args.against)) if args.against else a
        specs = arm_specs(env, args.games, args.seed, args.decks, deck_filter, wanted)
        arms = {arm: play_arm(env, specs[arm], a, b, args.concurrent) for arm in wanted}
    finally:
        env.close()
    result = analyse(arms)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1))
    text = report(result, args.checkpoint + (f" vs {args.against}" if args.against else " (self-play)"))
    out.with_suffix(".txt").write_text(text)
    print(text, end="")


if __name__ == "__main__":
    main()
