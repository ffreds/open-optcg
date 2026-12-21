"""Pack harvested JSONL records from `ml/bridge/harvest-match-replays.ts` into
`CompactCorpus`-compatible `.npz` archives (pure NumPy — no Metal/GPU needed).

Works on any recorded match replays (human-vs-human or single-seat POV).
Writes:
  - `human-teacher-compact.npz`: `CompactCorpus` fields + `chosen` (int32) + `leaders` (str)
  - `human-next-turn-labels.npz`: `CompactCorpus` fields + `chosen` (int32) +
    `opp_threat`, `opp_played_rows`, `opp_played_start`, `opp_board_atk`, `opp_board_start`
    (matching `sys1/opp_pred.py`) + metadata arrays (`leaders`, `opp_leaders`, `turns`, `seqs`, `match_ids`).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

# Must match `ml/sys1/compact.py` (`CompactCorpus.from_records`).
COMPACT_VERSION = 9
CARD_INDEX = 2
OPTION_INDEX = 5
OPTION_ROW_COLUMN = 22
OPP_THREAT_DIM = 12


def _read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    rows: list[dict] = []
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def _compact_arrays(records: list[dict]) -> dict[str, np.ndarray]:
    width = next((len(r["compact"]["cards"][0]) for r in records if len(r["compact"]["cards"])), CARD_INDEX + 38)
    cards = [np.asarray(r["compact"]["cards"], dtype=np.float32).reshape(-1, width) for r in records]
    options = [np.asarray(r["compact"]["options"], dtype=np.float32) for r in records]
    card_rows = np.concatenate(cards, axis=0)
    option_rows = np.concatenate(options, axis=0)
    searched = option_rows[:, OPTION_INDEX + OPTION_ROW_COLUMN : OPTION_INDEX + OPTION_ROW_COLUMN + 1]
    option_num = option_rows[:, OPTION_INDEX:].copy()
    option_num[:, OPTION_ROW_COLUMN] = 0
    return {
        "version": np.array(COMPACT_VERSION),
        "glob": np.asarray([r["compact"]["global"] for r in records], dtype=np.float16),
        "card_idx": card_rows[:, :CARD_INDEX].astype(np.int16),
        "card_num": card_rows[:, CARD_INDEX:].astype(np.float16),
        "option_idx": np.concatenate([option_rows[:, :OPTION_INDEX], searched], axis=1).astype(np.int16),
        "option_num": option_num.astype(np.float16),
        "card_start": np.concatenate([[0], np.cumsum([len(c) for c in cards])]).astype(np.int64),
        "option_start": np.concatenate([[0], np.cumsum([len(o) for o in options])]).astype(np.int64),
        "probs": np.concatenate([r.get("probs", np.zeros(len(o))) for r, o in zip(records, options)]).astype(np.float32),
        "outcome": np.asarray([r.get("outcome", 0.0) for r in records], dtype=np.float32),
        "game": np.asarray([r.get("game", 0) for r in records], dtype=np.int64),
    }


def _opp_pred_arrays(rows: list[dict]) -> dict[str, np.ndarray]:
    n = len(rows)
    threat = np.zeros((n, OPP_THREAT_DIM), dtype=np.float32)
    played_start = np.zeros(n + 1, dtype=np.int64)
    played_list: list[int] = []
    board_start = np.zeros(n + 1, dtype=np.int64)
    board_rows: list[np.ndarray] = []
    for i, r in enumerate(rows):
        threat[i] = np.asarray(r["opp_threat"], dtype=np.float32)
        pl = [int(x) for x in r.get("opp_played", ())]
        played_list.extend(pl)
        played_start[i + 1] = len(played_list)
        ba = np.asarray(r.get("opp_board_atk", []), dtype=np.float32).reshape(-1, 2)
        board_rows.append(ba)
        board_start[i + 1] = board_start[i] + len(ba)
    played_rows = np.asarray(played_list, dtype=np.int32)
    board_atk = np.concatenate(board_rows, axis=0).astype(np.float32) if board_start[-1] > 0 else np.zeros((0, 2), dtype=np.float32)
    return {
        "opp_threat": threat,
        "opp_played_rows": played_rows,
        "opp_played_start": played_start,
        "opp_board_atk": board_atk,
        "opp_board_start": board_start,
    }


def pack_teacher(jsonl_path: Path, npz_path: Path) -> int:
    rows = _read_jsonl(jsonl_path)
    if not rows:
        np.savez(
            npz_path,
            version=np.array(COMPACT_VERSION),
            chosen=np.zeros((0,), dtype=np.int32),
            leaders=np.asarray([], dtype="<U16"),
        )
        return 0
    arrays = _compact_arrays(rows)
    arrays["chosen"] = np.asarray([int(r["chosen"]) for r in rows], dtype=np.int32)
    arrays["leaders"] = np.asarray([str(r.get("leader", "")) for r in rows], dtype="<U16")
    np.savez(npz_path, **arrays)
    return len(rows)


def pack_next_turn(jsonl_path: Path, npz_path: Path) -> int:
    rows = _read_jsonl(jsonl_path)
    if not rows:
        np.savez(
            npz_path,
            version=np.array(COMPACT_VERSION),
            chosen=np.zeros((0,), dtype=np.int32),
            **_opp_pred_arrays([]),
        )
        return 0
    arrays = _compact_arrays(rows)
    arrays.update(_opp_pred_arrays(rows))
    arrays["chosen"] = np.asarray([int(r["chosen"]) for r in rows], dtype=np.int32)
    arrays["leaders"] = np.asarray([str(r.get("leader", "")) for r in rows], dtype="<U16")
    arrays["opp_leaders"] = np.asarray([str(r.get("opp_leader", "")) for r in rows], dtype="<U16")
    arrays["turns"] = np.asarray([int(r.get("turn", 0)) for r in rows], dtype=np.int32)
    arrays["seqs"] = np.asarray([int(r.get("seq", 0)) for r in rows], dtype=np.int32)
    arrays["match_ids"] = np.asarray([str(r.get("match_id", "")) for r in rows], dtype="<U64")
    np.savez(npz_path, **arrays)
    return len(rows)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--teacher-in", type=Path)
    parser.add_argument("--teacher-out", type=Path)
    parser.add_argument("--next-turn-in", type=Path)
    parser.add_argument("--next-turn-out", type=Path)
    args = parser.parse_args()

    if args.teacher_in and args.teacher_out:
        n = pack_teacher(args.teacher_in, args.teacher_out)
        print(f"packed {n} human-teacher rows -> {args.teacher_out}")
    if args.next_turn_in and args.next_turn_out:
        n = pack_next_turn(args.next_turn_in, args.next_turn_out)
        print(f"packed {n} human-next-turn rows -> {args.next_turn_out}")


if __name__ == "__main__":
    main()
