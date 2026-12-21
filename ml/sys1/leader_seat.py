"""Which seat the model takes, by Leader.

    .venv/bin/python -m sys1.leader_seat checkpoints/<ckpt> --games 10 \\
        --out checkpoints/leader-seat.json

The model pilots both seats of every game over the app's selectable decks
(`sys1.deck_standings.plan`), the starting seat drawn from the seed
(`startingPlayer: "random"`), so a Leader's first and second games are the same
field and the same pilot and the difference between them is the seat alone.

`--games` is games per ordered pairing, as in `sys1.deck_standings`: the pair of
decks (A, B) is played in both seat orders on one seed, so A starts exactly once
per pairing per repetition.

The report is per Leader -- the unit `turnOrderChoice` answers for -- and per
deck, so a Leader with one deck can be read against one with two.
"""

from __future__ import annotations

import argparse
import json
import signal
import time
from pathlib import Path

from .deck_standings import model_name, plan
from .env import VectorEnv
from .evaluate import deck_leaders, play, read_deck_list, selectable_decks
from .policy import load_policy


def tally(played: list[dict], leaders: dict[str, str]) -> tuple[dict, dict]:
    """Per Leader and per deck: games and wins on each seat."""
    by_leader: dict[str, dict] = {}
    by_deck: dict[str, dict] = {}

    def bump(table: dict, key: str, started: bool, won: bool) -> None:
        row = table.setdefault(
            key, {"firstGames": 0, "firstWins": 0, "secondGames": 0, "secondWins": 0}
        )
        row["firstGames" if started else "secondGames"] += 1
        if won:
            row["firstWins" if started else "secondWins"] += 1

    for game in played:
        if game["truncated"]:
            continue
        spec = game["spec"]
        starting = game["starting"]
        for seat in ("p1", "p2"):
            deck = spec[seat]
            won = game["winner"] == seat
            started = starting == seat
            bump(by_deck, deck, started, won)
            leader = leaders.get(deck)
            if leader:
                bump(by_leader, leader, started, won)
    return by_leader, by_deck


def measure(checkpoint: str, games: int = 10, model: str | None = None,
            seed: str = "leader-seat", wanted: frozenset[str] | None = None,
            workers: int = 12, concurrent: int = 240) -> dict:
    if games < 1:
        raise SystemExit("--games must be at least 1")
    env = VectorEnv(workers)
    decks = selectable_decks(env)
    if wanted is not None:
        if unknown := wanted - set(decks):
            raise SystemExit(f"not selectable decks: {sorted(unknown)}")
        decks = [deck for deck in decks if deck in wanted]
    if len(decks) < 2:
        raise SystemExit("need at least two decks")
    leaders = deck_leaders(env)
    specs = plan(decks, games, seed)
    print(
        f"{len(specs)} games planned: {len(decks)} decks, "
        f"{len(decks) * (len(decks) - 1)} ordered pairings, {games} per pairing",
        flush=True,
    )

    policy = load_policy(Path(checkpoint))
    stop = {"asked": False}

    def ask_stop(signum, frame) -> None:
        stop["asked"] = True
        print("stopping: writing the games finished so far", flush=True)
        signal.signal(signal.SIGTERM, signal.SIG_DFL)
        signal.signal(signal.SIGINT, signal.default_int_handler)

    signal.signal(signal.SIGTERM, ask_stop)
    signal.signal(signal.SIGINT, ask_stop)

    started = time.perf_counter()
    played = play(env, specs, {"model": policy}, concurrent=concurrent,
                  stop=lambda: stop["asked"])
    seconds = time.perf_counter() - started
    env.close()

    by_leader, by_deck = tally(played, leaders)
    truncated = sum(game["truncated"] for game in played)
    print(
        f"{len(played)} games in {seconds:.0f}s, {truncated} truncated, "
        f"{len(by_leader)} leaders",
        flush=True,
    )
    return {
        "model": model or model_name(checkpoint),
        "checkpoint": checkpoint,
        "measured": time.strftime("%Y-%m-%d", time.gmtime()),
        "seed": seed,
        "games_per_pairing": games,
        "games_planned": len(specs),
        "games_played": len(played),
        "truncated": truncated,
        "partial": len(played) < len(specs),
        "seconds": seconds,
        "field": decks,
        "leaders": dict(sorted(by_leader.items())),
        "decks": dict(sorted(by_deck.items())),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("checkpoint", help="the model that pilots both seats")
    parser.add_argument("--games", type=int, default=10,
                        help="games per ordered pairing, so twice this per pair")
    parser.add_argument("--decks", help="a deck list file: only these decks")
    parser.add_argument("--model", help="the name to record (default: the run's)")
    parser.add_argument("--seed", default="leader-seat")
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--concurrent", type=int, default=240)
    parser.add_argument("--out", required=True, help="where to write the JSON")
    args = parser.parse_args()

    result = measure(args.checkpoint, args.games, args.model, args.seed,
                     read_deck_list(Path(args.decks)) if args.decks else None,
                     args.workers, args.concurrent)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(result, indent=1))
    for leader, row in result["leaders"].items():
        first = row["firstWins"] / row["firstGames"] if row["firstGames"] else 0
        second = row["secondWins"] / row["secondGames"] if row["secondGames"] else 0
        print(f"{leader}  first {first:.3f} ({row['firstGames']})  "
              f"second {second:.3f} ({row['secondGames']})  "
              f"edge {second - first:+.3f}")


if __name__ == "__main__":
    main()
