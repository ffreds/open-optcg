"""Every card's vector from a frozen pretrained text encoder, computed once.

    .venv/bin/python -m sys1.card_vectors data/card-vectors-ettin-68m.npy

A card enters the scorer as a trained projection of this vector
(`compact train --card-vectors`), and export bakes the projection into the
pack's card table, so the browser still looks a card up by its row. The
encoder itself never trains: it already reads English, and a card pool of
~2,300 texts is far too little to learn reading from. Kept frozen, it gives a
card never played in training a vector as informed as a common one's.

The text is the card's own input text (`text.card_text`): its functional facts,
then its printed effect and Trigger when the local printed-text pack has them.
Vectors are standardised per dimension over the real cards; the extra last
row, the unknown card, is their mean (zeros).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from .text import DEFAULT_PACK, card_text, load_card_table, load_printed_text

DATA = Path(__file__).resolve().parent.parent / "data"


def build(model: str, cards_path: Path, printed_path: Path | None, batch: int = 32) -> tuple[np.ndarray, dict]:
    import torch
    from transformers import AutoModel, AutoTokenizer

    facts = load_card_table(cards_path)
    printed = load_printed_text(printed_path)
    numbers = sorted(facts)
    texts = [card_text(n, facts[n], printed) for n in numbers]
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    tokenizer = AutoTokenizer.from_pretrained(model)
    encoder = AutoModel.from_pretrained(model, torch_dtype=torch.float32).to(device).eval()
    out = []
    with torch.no_grad():
        for start in range(0, len(texts), batch):
            inputs = tokenizer(texts[start : start + batch], padding=True, truncation=True, max_length=512,
                               return_tensors="pt").to(device)
            hidden = encoder(**inputs).last_hidden_state
            mask = inputs["attention_mask"].unsqueeze(-1).float()
            out.append(((hidden * mask).sum(1) / mask.sum(1)).float().cpu().numpy())
    vectors = np.concatenate(out)
    vectors = (vectors - vectors.mean(0)) / (vectors.std(0) + 1e-6)
    table = np.concatenate([vectors, np.zeros((1, vectors.shape[1]))]).astype(np.float32)
    meta = {
        "model": model,
        "pool": "mean",
        "dim": int(table.shape[1]),
        "cards": len(numbers),
        "printed_text": bool(printed),
    }
    return table, meta


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("out", help="the .npy to write; its metadata goes beside it as .json")
    parser.add_argument("--model", default="jhu-clsp/ettin-encoder-68m")
    parser.add_argument("--cards", default=str(DATA / "cards.json"))
    parser.add_argument("--printed", default=str(DEFAULT_PACK))
    args = parser.parse_args()
    table, meta = build(args.model, Path(args.cards), Path(args.printed) if args.printed else None)
    out = Path(args.out)
    np.save(out, table)
    out.with_suffix(".json").write_text(json.dumps(meta))
    print(f"wrote {out}: {table.shape[0] - 1} cards + unknown, {table.shape[1]} dims, printed text {meta['printed_text']}")


if __name__ == "__main__":
    main()
