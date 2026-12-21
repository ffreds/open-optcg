"""A small card-text encoder trained end-to-end with the compact policy.

Every card is represented by its printed text plus printed stats (`card_text`),
tokenised into a fixed-length int32 id sequence. `CardTextEncoder` maps each
card's token ids to a `d`-dimensional vector; a learned `unknown` vector covers
face-down or unknown card slots (row < 0).

To train end-to-end with PPO without paying 40x per decision:
  - Rollout collection and evaluation read from a cached `(cards + 1, d)`
    matrix refreshed from the encoder once per iteration.
  - Each PPO micro-batch deduplicates the card indices it touches (~650 unique
    cards instead of ~12k slots), runs `CardTextEncoder` live on those unique
    cards, and gathers into the batch slots — exact policy gradient through the
    encoder.
  - At browser export (`export_compact.py`), the encoder runs once over all
    cards and bakes the resulting `(cards + 1, d)` matrix into `card.weight`,
    so browser inference stays a plain table lookup.
"""

from __future__ import annotations

import json
from pathlib import Path

import mlx.core as mx
import mlx.nn as nn
import numpy as np

from .compact import Linear
from .text import DEFAULT_PACK, card_text, load_card_table, load_printed_text, tokenizer

DEFAULT_MAX_LEN = 128


def encode_card_table(
    cards_path: Path,
    printed_path: Path = DEFAULT_PACK,
    max_len: int = DEFAULT_MAX_LEN,
) -> tuple[np.ndarray, int]:
    """Tokenise every card in `cards_path` (sorted by number) plus a trailing
    all-pad unknown row. Returns `(ids, vocab_size)` where `ids` has shape
    `(len(cards) + 1, max_len)` int32 with 0 as padding.

    Ettin's tokenizer reserves id 0 for an unused sentinel (`|||IP_ADDRESS|||`)
    that never appears in card text, so 0 is a clean padding id without
    shifting real token ids.
    """
    facts = load_card_table(cards_path)
    printed = load_printed_text(printed_path)
    tok = tokenizer()
    numbers = sorted(facts)
    ids = np.zeros((len(numbers) + 1, max_len), dtype=np.int32)
    for row, number in enumerate(numbers):
        seq = tok.encode(card_text(number, facts[number], printed), add_special_tokens=False).ids[:max_len]
        if seq:
            ids[row, : len(seq)] = seq
    return ids, tok.get_vocab_size()


def encode_card_facts(
    cards_path: Path,
    features_path: Path,
) -> np.ndarray:
    """Dense card-facts target matrix `(len(cards) + 1, F)` float32 for the
    optional auxiliary regulariser. Built from `card-features.json` (one-hot
    rule tokens + scaled printed numbers); the trailing unknown row is zeros."""
    from .features import NUMBER_SCALE, build_vocab

    numbers = sorted(json.loads(cards_path.read_text()))
    vocab = build_vocab(features_path)
    table = json.loads(features_path.read_text())
    index = {token: i for i, token in enumerate(vocab)}
    n_tok = len(vocab)
    out = np.zeros((len(numbers) + 1, n_tok + len(NUMBER_SCALE)), dtype=np.float32)
    for row, number in enumerate(numbers):
        entry = table.get(number)
        if not entry:
            continue
        for token in entry["tokens"]:
            col = index.get(token)
            if col is not None:
                out[row, col] = 1.0
        out[row, n_tok:] = np.asarray(entry["numbers"], dtype=np.float32) / NUMBER_SCALE
    return out


class CardTextEncoder(nn.Module):
    """Token ids in, one vector per card out.

    `ids` is `(..., L)` int32 token ids with 0 as padding. Non-padding tokens
    are mean-pooled; an all-padding sequence returns the learned `unknown`
    vector so face-down/unknown slots have their own representation.
    """

    def __init__(self, vocab: int, d: int = 256, layers: int = 2, heads: int = 4, max_len: int = DEFAULT_MAX_LEN,
                 compute=mx.float32):
        super().__init__()
        self.vocab = vocab
        self.width = d
        self.layers = layers
        self.heads = heads
        self.max_len = max_len
        self.compute = compute
        self.embed = nn.Embedding(vocab, d)
        self.pos = nn.Embedding(max_len, d)
        self.blocks = [Block(d, heads) for _ in range(layers)]
        self.norm = nn.LayerNorm(d)
        self.unknown = mx.zeros((d,))

    def __call__(self, ids: mx.array) -> mx.array:
        shape = ids.shape
        flat = ids.reshape(-1, shape[-1]).astype(mx.int32)
        L = flat.shape[-1]
        mask = (flat > 0).astype(mx.float32)
        x = (self.embed(flat) + self.pos(mx.arange(L)[None])).astype(self.compute)
        attn = mx.where(mask[:, None, None, :] > 0, 0.0, -1e9).astype(x.dtype)
        for block in self.blocks:
            x = block(x, attn)
        x = self.norm(x.astype(mx.float32))
        counts = mask.sum(axis=1, keepdims=True)
        pooled = (x * mask[..., None]).sum(axis=1) / mx.maximum(counts, 1.0)
        pooled = mx.where(counts > 0, pooled, self.unknown[None])
        return pooled.reshape(*shape[:-1], -1)

    def encode_all(self, ids: mx.array, chunk: int = 256) -> mx.array:
        """Encode the full card table `(N, L)` in bounded-memory chunks."""
        parts = [self(ids[i : i + chunk]) for i in range(0, ids.shape[0], chunk)]
        return mx.concatenate(parts, axis=0)


class Block(nn.Module):
    """Pre-norm self-attention block with explicit attention matmul so the mask
    broadcast differentiates cleanly across MLX versions."""

    def __init__(self, d: int, heads: int):
        super().__init__()
        self.heads, self.d = heads, d
        self.qkv = Linear(d, 3 * d)
        self.out = Linear(d, d)
        self.norm1 = nn.LayerNorm(d)
        self.norm2 = nn.LayerNorm(d)
        self.ff = nn.Sequential(Linear(d, 4 * d), nn.GELU(), Linear(4 * d, d))

    def __call__(self, x: mx.array, mask: mx.array) -> mx.array:
        B, T, d = x.shape
        q, k, v = mx.split(self.qkv(self.norm1(x).astype(x.dtype)), 3, axis=-1)
        heads, dh = self.heads, d // self.heads
        q = q.reshape(B, T, heads, dh).transpose(0, 2, 1, 3)
        k = k.reshape(B, T, heads, dh).transpose(0, 2, 1, 3)
        v = v.reshape(B, T, heads, dh).transpose(0, 2, 1, 3)
        scores = (q @ k.transpose(0, 1, 3, 2)) * dh**-0.5 + mask
        attended = (mx.softmax(scores, axis=-1) @ v).transpose(0, 2, 1, 3).reshape(B, T, d)
        x = x + self.out(attended)
        return x + self.ff(self.norm2(x).astype(x.dtype))
