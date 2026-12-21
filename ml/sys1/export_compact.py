"""The small scorer's in-browser pack, and the samples that check it.

    .venv/bin/python -m sys1.export_compact checkpoints/compact-ppo/iter-0080 \\
        checkpoints/compact-scorer-model.json --samples data/distill-compact --parity checkpoints/compact-parity.json

Weights travel as one base64 blob of little-endian float16; Linear weights
are transposed to (in, out) and named `<module>.w`/`<module>.b`, embeddings
and layer norms keep their names
(`packages/agents/src/scorer/compact-model.ts` reads them). `--parity` writes
decisions from a compact corpus with the MLX model's probabilities and value,
which `bridge/parity-compact.ts` scores again in TypeScript.

The pack records, as `trainedOnPrintedText`, whether any card table it
descends from was trained with the printed-text pack (`--text pack`).

Every export of a whole model also measures its deck standings
(`deck_standings.py`) and writes them beside the pack, `<run>-scorer-model.json`
getting `<run>-deck-standings.json`, so a training run's pack never ships
without the figures the app orders its Community shelf by. They are about an
hour of games; the result is kept in the checkpoint as `deck-standings.json`
and reused by a later export while the selectable decks are the same.
`--standings-games 0` skips them. A sealed run (`SYS1_EXTRA_DECKS_ONLY=1`) and
a deck adapter skip them too: neither is the model the Community shelf is
measured with.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
from pathlib import Path

import mlx.core as mx
import numpy as np
from mlx.utils import tree_flatten

from .compact import (
    OPTION_INDEX,
    OPTION_ROW_COLUMN,
    CompactCorpus,
    CompactPolicy,
    merge_lora,
)
from .deck_standings import measure
from .env import VectorEnv
from .evaluate import selectable_decks

DATA = Path(__file__).resolve().parent.parent / "data"
EMBEDDINGS = {"card", "zone", "type", "kind"}


def tensors_of(policy: CompactPolicy) -> dict[str, np.ndarray]:
    merge_lora(policy.model)
    params = {name: np.array(value.astype(mx.float32)) for name, value in tree_flatten(policy.model.parameters())}
    linear = {
        name[: -len(".weight")]
        for name, value in params.items()
        if name.endswith(".weight") and value.ndim == 2 and name[: -len(".weight")] not in EMBEDDINGS
    }
    out: dict[str, np.ndarray] = {}
    for name, value in params.items():
        if name.startswith(("aux_", "card_facts_head.", "text_encoder.", "card_vec_proj.")):
            continue
        module, _, leaf = name.rpartition(".")
        if module in linear:
            out[f"{module}.{'w' if leaf == 'weight' else 'b'}"] = value.T if leaf == "weight" else value
        else:
            out[name] = value
    if policy.model.text_encoder is not None:
        if policy.card_ids is None:
            raise RuntimeError("CompactPolicy with text_encoder is missing card_ids for export")
        baked = policy.model.text_encoder.encode_all(policy.card_ids)
        out["card.weight"] = np.array(baked.astype(mx.float32))
    if policy.model.card_vec_proj is not None:
        out["card.weight"] = np.array(policy.model.card_table().astype(mx.float32))
    return out


def trained_on_printed_text(checkpoint: Path, seen: set[str] | None = None) -> bool:
    """Whether any card table this checkpoint descends from read the printed-text pack.

    A card table can come from a text encoder, a text teacher, a compact
    checkpoint (`compact train --card-init`) or the run's start (`init`);
    every parent is followed, since a clean one does not clear another."""
    seen = set() if seen is None else seen
    config = json.loads((checkpoint / "config.json").read_text())
    if config.get("text_encoder") or (config.get("card_vectors") or {}).get("printed_text"):
        return True
    for parent in (config.get(k) for k in ("teacher", "card_init", "init")):
        if not parent or parent in seen:
            continue
        seen.add(parent)
        path = Path(parent) / "config.json"
        if not path.exists():
            return True  # Fail closed on unknown provenance so unverified checkpoints are not treated as text-free.
        if json.loads(path.read_text()).get("text") == "pack" or trained_on_printed_text(Path(parent), seen):
            return True
    return False


def samples(policy: CompactPolicy, corpus: CompactCorpus, count: int) -> list[dict]:
    """`count` decisions spread over option counts, in the encoder's row format, with MLX's answers."""
    rng = np.random.default_rng(0)
    options = np.diff(corpus.option_start)
    picked: list[int] = []
    for k in sorted(set(options.tolist())):
        where = np.flatnonzero(options == k)
        picked.extend(rng.choice(where, size=min(len(where), max(1, count // 12)), replace=False).tolist())
    picked = picked[:count]
    out = []
    for d in picked:
        c0, c1 = corpus.card_start[d], corpus.card_start[d + 1]
        o0, o1 = corpus.option_start[d], corpus.option_start[d + 1]
        cards = np.concatenate([corpus.card_idx[c0:c1].astype(np.float32), corpus.card_num[c0:c1].astype(np.float32)], axis=1)
        numbers = corpus.option_num[o0:o1].astype(np.float32).copy()
        numbers[:, OPTION_ROW_COLUMN] = corpus.option_idx[o0:o1, 5]
        options_rows = np.concatenate([corpus.option_idx[o0:o1, :OPTION_INDEX].astype(np.float32), numbers], axis=1)
        decision = {"global": corpus.glob[d].astype(np.float32).tolist(), "cards": cards.tolist(), "options": options_rows.tolist()}
        (probs,), (value,) = policy.score([{"compact": decision}])
        out.append({
            "decision": {
                "global": corpus.glob[d].astype(np.float32).tolist(),
                "cards": cards.tolist(),
                "options": options_rows.tolist(),
            },
            "probs": probs.tolist(),
            "value": float(value),
        })
    return out


def standings_path(pack: Path) -> Path:
    """`<run>-scorer-model.json` -> `<run>-deck-standings.json`, the names the
    release assets differ by."""
    if "scorer-model" in pack.name:
        return pack.with_name(pack.name.replace("scorer-model", "deck-standings"))
    return pack.with_name(f"{pack.stem}-deck-standings.json")


def write_standings(checkpoint: Path, pack: Path, games: int) -> None:
    """The checkpoint's deck standings beside its pack: the copy kept in the
    checkpoint when it was measured on the decks selectable now with as many
    games, otherwise a fresh measurement."""
    kept = checkpoint / "deck-standings.json"
    result = json.loads(kept.read_text()) if kept.exists() else None
    if result is not None:
        env = VectorEnv(1)
        field = selectable_decks(env)
        env.close()
        if result.get("partial") or result.get("games_per_pairing") != games or result.get("field") != field:
            result = None
    if result is None:
        print(f"measuring deck standings for {checkpoint}, {games} games per pairing", flush=True)
        result = measure(str(checkpoint), games)
        if not result["partial"]:
            kept.write_text(json.dumps(result, indent=1))
    out = standings_path(pack)
    out.write_text(json.dumps(result, indent=1))
    print(f"wrote {out}: {len(result['decks'])} decks" + (" (partial: stopped early)" if result["partial"] else ""))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint")
    parser.add_argument("out")
    parser.add_argument("--samples", help="a compact corpus directory (sys1.distill --compact) to draw parity samples from")
    parser.add_argument("--parity", help="where to write the parity samples")
    parser.add_argument("--count", type=int, default=64)
    parser.add_argument("--standings-games", type=int, default=10,
                        help="deck standings games per ordered pairing, written beside the pack (0: skip)")
    args = parser.parse_args()

    checkpoint = Path(args.checkpoint)
    policy = CompactPolicy(checkpoint)
    config = policy.config
    tensors = tensors_of(policy)
    blob, entries, offset = [], {}, 0
    for name in sorted(tensors):
        value = tensors[name].astype(np.float16)
        entries[name] = {"offset": offset, "shape": list(value.shape)}
        blob.append(value.ravel())
        offset += value.size
    data = np.concatenate(blob).astype("<f2").tobytes()
    cards = sorted(json.loads((DATA / "cards.json").read_text()))
    if len(cards) != config["cards"]:
        raise SystemExit(f"cards.json has {len(cards)} cards; the checkpoint was trained on {config['cards']}")
    printed = trained_on_printed_text(checkpoint)
    pack = {
        "kind": "compact",
        "version": 1,
        "compactVersion": config.get("compact_version", 1),
        "source": str(checkpoint),
        "trainedOnPrintedText": printed,
        "config": {"d": config["d"], "layers": config["layers"], "heads": config["heads"], "cards": config["cards"]},
        "cards": cards,
        "tensors": entries,
        "data": base64.b64encode(data).decode("ascii"),
    }
    Path(args.out).write_text(json.dumps(pack))
    size = Path(args.out).stat().st_size / 1e6
    print(f"wrote {args.out}: {offset / 1e6:.2f}M parameters, {size:.1f} MB" + (", trained on printed text" if printed else ""))
    if args.parity:
        if not args.samples:
            raise SystemExit("--parity needs --samples")
        corpus = CompactCorpus.load(sorted(Path(args.samples).glob("shard-*.npz"))[:1])
        rows = samples(policy, corpus, args.count)
        Path(args.parity).write_text(json.dumps(rows))
        print(f"wrote {len(rows)} parity samples to {args.parity}")
    if os.environ.get("SYS1_EXTRA_DECKS_ONLY") == "1":
        print("no deck standings: a sealed run's model is not the one the Community shelf is ordered by")
    elif config.get("lora"):
        print("no deck standings: a deck adapter's model is not the one the Community shelf is ordered by")
    elif args.standings_games > 0:
        write_standings(checkpoint, Path(args.out), args.standings_games)


if __name__ == "__main__":
    main()
