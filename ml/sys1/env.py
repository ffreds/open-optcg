"""Many engine games across several Node processes, stepped in lockstep.

Each worker is one `bridge/server.ts` process holding a slice of the games.
A vector step writes every worker's request before reading any reply, so the
workers' engines and rules agents run in parallel on the CPU cores while the
GPU is scoring the previous batch's decisions.
"""

from __future__ import annotations

import base64
import json
import os
import subprocess
import zlib
from pathlib import Path

import numpy as np

from huggingface_hub import hf_hub_download

from .data import SUPPORTED_RENDERS
from .timers import WORKER_TIMES, timed

ROOT = Path(__file__).resolve().parents[1]
REPO = Path(__file__).resolve().parents[2]
SERVER = "ml/bridge/server.ts"
FAILED = ROOT / "checkpoints" / "failed-games.jsonl"


# Must match packages/agents/src/scorer/compact.ts; kept separate so bridge workers do not import MLX.
FEATURES = frozenset(filter(None, os.environ.get("SYS1_COMPACT_FEATURES", "").split(",")))
GLOBAL_NUMBERS = 47 + 2 * sum(name in FEATURES for name in ("next-don", "replacements"))
CARD_WIDTH = 2 + 38 + ("life-order" in FEATURES)
OPTION_WIDTH = 5 + 56


def unpack(results: list[dict]) -> list[dict]:
    """Each decision's packed `compact` (server.ts `pack`) as the arrays
    {global, cards, options} it encodes, and its packed `privileged` as one
    float32 array, in place; returns `results`."""
    for r in results:
        privileged = r.get("privileged")
        if isinstance(privileged, dict):
            r["privileged"] = np.frombuffer(base64.b64decode(privileged["packed"]), dtype=np.float32)
        packed = r.get("compact")
        if packed is not None and "deflated" in packed:
            values = np.frombuffer(zlib.decompress(base64.b64decode(packed["deflated"]), -15), dtype=np.float32)
            cards_end = GLOBAL_NUMBERS + packed["cards"] * CARD_WIDTH
            r["compact"] = {
                "global": values[:GLOBAL_NUMBERS],
                "cards": values[GLOBAL_NUMBERS:cards_end].reshape(packed["cards"], CARD_WIDTH),
                "options": values[cards_end:].reshape(packed["options"], OPTION_WIDTH),
            }
        if "next" in r:
            unpack([r["next"]])
    return results


def record_failures(results: list[dict]) -> list[dict]:
    """Appends every failed game in `results` to FAILED; returns `results`.

    A failed game comes back done and truncated, so the caller carries on;
    the file is how an engine bug met in a long run gets reported.
    """
    failed = [r["failed"] for r in results if "failed" in r]
    if failed:
        with FAILED.open("a") as handle:
            for entry in failed:
                handle.write(json.dumps(entry) + "\n")
    return results


class Worker:
    def __init__(self, tokens: bool = True):
        env = dict(os.environ)
        if env.get("SYS1_LAST_STEP"):
            env["SYS1_LAST_STEP"] = str(Path(env["SYS1_LAST_STEP"]).resolve())
        env.setdefault("SYS1_RENDERS", ",".join(map(str, SUPPORTED_RENDERS)))
        env.setdefault("SYS1_COMPACT", "1")
        if tokens:
            env["SYS1_TOKENIZER"] = hf_hub_download("jhu-clsp/ettin-encoder-68m", "tokenizer.json")
            env["SYS1_CARDS"] = str(ROOT / "data" / "cards.json")
        self.process = subprocess.Popen(
            ["pnpm", "exec", "tsx", SERVER],
            cwd=REPO,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            bufsize=1,
            # Separate process group so Ctrl-C to the trainer does not kill active workers; workers exit when stdin closes.
            start_new_session=True,
        )

    def send(self, request: dict) -> None:
        assert self.process.stdin
        with timed("send"):
            self.process.stdin.write(json.dumps(request) + "\n")
            self.process.stdin.flush()

    def receive(self) -> dict:
        assert self.process.stdout
        with timed("wait"):
            line = self.process.stdout.readline()
        with timed("json_in"):
            reply = json.loads(line)
        if "error" in reply:
            raise RuntimeError(reply["error"])
        for stage, ms in reply.pop("profile", {}).items():
            WORKER_TIMES[stage] += ms / 1000
        with timed("unpack"):
            unpack(reply.get("results", []))
        return reply

    def close(self) -> None:
        self.process.terminate()


class VectorEnv:
    """Game `i` lives on worker `i % workers`."""

    def __init__(self, workers: int, tokens: bool = True):
        """`tokens` has the workers send token ids rather than text."""
        self.workers = [Worker(tokens) for _ in range(workers)]

    def _fan(self, per_worker: dict[int, dict]) -> list[dict]:
        for index, request in per_worker.items():
            self.workers[index].send(request)
        results: list[dict] = []
        for index in per_worker:
            results.extend(self.workers[index].receive()["results"])
        return record_failures(results)

    def reset(self, specs: list[dict]) -> list[dict]:
        """`specs`: {id, p1, p2, seed, rules}; decks may be "random"."""
        grouped: dict[int, list[dict]] = {}
        for spec in specs:
            grouped.setdefault(spec["id"] % len(self.workers), []).append(spec)
        return self._fan({w: {"cmd": "reset", "games": g} for w, g in grouped.items()})

    def step(self, actions: dict[int, int]) -> list[dict]:
        return self.receive(self.send_step(actions))

    def send_step(self, actions: dict[int, int], nexts: dict[int, dict] | None = None) -> list[int]:
        """Start a step without waiting; pass the result to `receive`.

        Lets a caller score one group of games on the GPU while the workers
        holding another group are still playing their engines forward.
        """
        grouped: dict[int, list[dict]] = {}
        for game, action in actions.items():
            entry = {"id": game, "action": action}
            if nexts and game in nexts:
                entry["next"] = nexts[game]
            grouped.setdefault(game % len(self.workers), []).append(entry)
        for index, entries in grouped.items():
            self.workers[index].send({"cmd": "step", "actions": entries})
        return list(grouped)

    def receive(self, workers: list[int]) -> list[dict]:
        results: list[dict] = []
        for index in workers:
            results.extend(self.workers[index].receive()["results"])
        return record_failures(results)

    def close(self) -> None:
        for worker in self.workers:
            worker.close()
