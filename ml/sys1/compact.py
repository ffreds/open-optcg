"""The small scorer: a few million parameters over the compact input.

    .venv/bin/python -m sys1.compact train data/distill-compact --teacher checkpoints/batch2-ppo/iter-0020 \\
        --out checkpoints/compact-bc

The text scorer reads ~220 BPE tokens a decision through a 17M encoder, which
caps training at a few hundred decisions a second -- far below what a policy
gradient whose noise scale is tens of thousands of decisions needs. This one
reads `packages/agents/src/scorer/compact.ts`'s encoding: a global token, a token per visible card
and a token per offered option, about 33 tokens of a few dozen numbers, through
four layers of width 256. Tokens carry no positions, so reordering the options
or the cards changes nothing; an option points at the card tokens it acts on.

A card's embedding starts from the text scorer's own vector for it (its text
projection, learned embedding and card features summed), so the student begins
knowing every card the teacher knew; it is trained from there.
"""

from __future__ import annotations

import argparse
import json
import math
import signal
import time
from dataclasses import dataclass
from pathlib import Path

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
import numpy as np
from mlx.utils import tree_flatten, tree_unflatten

from .timers import timed

import os

DATA = Path(__file__).resolve().parent.parent / "data"

# Feature flags, COMPACT_VERSION, and zone counts must stay in sync with packages/agents/src/scorer/compact.ts.
FEATURES = frozenset(filter(None, os.environ.get("SYS1_COMPACT_FEATURES", "").split(",")))
COMPACT_VERSION = 9
V6_ZONES = 28
ZONES = V6_ZONES + (2 if "life-order" in FEATURES else 0)
V1_ZONES = 16
V2_ZONES = 24
V3_ZONE_INIT = (13, 21, 18, None)
POOLED_ZONES = (16, 17)

# Wire layout from bridge/privileged.ts: op hand/Life (35..48) and my Life/top5 (9..22); aux head only, never read in play.
HIDDEN_INDICES = (*range(35, 49), *range(9, 23))
AUX_DIM = len(HIDDEN_INDICES)
TYPES = 11
KINDS = 13
V7_KINDS = 12
KIND_MODE, KIND_OTHER, KIND_FACE_DOWN = 7, 11, 12
CARD_INDEX = 2
V4_CARD_NUMBERS = 20
V5_CARD_NUMBERS = V4_CARD_NUMBERS + 6 + 1
V6_CARD_NUMBERS = V5_CARD_NUMBERS + 1
V8_CARD_NUMBERS = V6_CARD_NUMBERS + 3 + 4 + 2
CARD_ON_KO_COLUMN = V8_CARD_NUMBERS
V9_CARD_NUMBERS = CARD_ON_KO_COLUMN + 1
BOARD_ZONES = (2, 5)
BOARD_FIELD_COLUMNS = (5, 6, 7)
SICK_COLUMN = 4
CARD_NUMBERS = V9_CARD_NUMBERS + ("life-order" in FEATURES)
STAGE_ZONES = (3, 6)
STAGE_COLUMNS = (3, 9)
OPTION_INDEX = 5
V3_OPTION_NUMBERS = 28
PAYOFF_KINDS = 16
V4_OPTION_NUMBERS = V3_OPTION_NUMBERS + 3 + PAYOFF_KINDS
V8_OPTION_NUMBERS = V4_OPTION_NUMBERS + 8
OPTION_TRIGGER_COLUMN = V8_OPTION_NUMBERS
V9_OPTION_NUMBERS = OPTION_TRIGGER_COLUMN + 1
OPTION_NUMBERS = V9_OPTION_NUMBERS
OPTION_ROW_COLUMN = 22
V6_GLOBAL_NUMBERS = 45
V9_GLOBAL_NUMBERS = V6_GLOBAL_NUMBERS + 2
GLOBAL_NUMBERS = V9_GLOBAL_NUMBERS + 2 * sum(name in FEATURES for name in ("next-don", "replacements"))
V4_GLOBAL_NUMBERS = 35
V2_GLOBAL_NUMBERS = 31

CARD_BUCKETS = tuple(range(8, 129, 8))
OPTION_BUCKETS = tuple(range(8, 129, 8))


def fit(n: int, sizes: tuple[int, ...]) -> int:
    for size in sizes:
        if n <= size:
            return size
    return int(math.ceil(n / 32) * 32)


@dataclass
class CompactCorpus:
    """Decisions back to back: `card_start`/`option_start` (n + 1) split the
    flat card and option rows. `probs` (sum of options) is the teacher's
    distribution when the corpus was distilled, `chosen` the move to learn
    otherwise."""

    glob: np.ndarray
    card_idx: np.ndarray
    card_num: np.ndarray
    option_idx: np.ndarray
    option_num: np.ndarray
    card_start: np.ndarray
    option_start: np.ndarray
    probs: np.ndarray
    outcome: np.ndarray
    game: np.ndarray

    def __len__(self) -> int:
        return len(self.glob)

    @classmethod
    def from_records(cls, records: list[dict]) -> "CompactCorpus":
        width = next((len(r["compact"]["cards"][0]) for r in records if len(r["compact"]["cards"])), CARD_INDEX + CARD_NUMBERS)
        cards = [np.asarray(r["compact"]["cards"], dtype=np.float32).reshape(-1, width) for r in records]
        options = [np.asarray(r["compact"]["options"], dtype=np.float32) for r in records]
        card_rows = np.concatenate(cards)
        option_rows = np.concatenate(options)
        searched = option_rows[:, OPTION_INDEX + OPTION_ROW_COLUMN : OPTION_INDEX + OPTION_ROW_COLUMN + 1]
        option_num = option_rows[:, OPTION_INDEX:].copy()
        option_num[:, OPTION_ROW_COLUMN] = 0
        return cls(
            glob=np.asarray([r["compact"]["global"] for r in records], dtype=np.float16),
            card_idx=card_rows[:, :CARD_INDEX].astype(np.int16),
            card_num=card_rows[:, CARD_INDEX:].astype(np.float16),
            option_idx=np.concatenate([option_rows[:, :OPTION_INDEX], searched], axis=1).astype(np.int16),
            option_num=option_num.astype(np.float16),
            card_start=np.concatenate([[0], np.cumsum([len(c) for c in cards])]).astype(np.int64),
            option_start=np.concatenate([[0], np.cumsum([len(o) for o in options])]).astype(np.int64),
            probs=np.concatenate([r.get("probs", np.zeros(len(o))) for r, o in zip(records, options)]).astype(np.float32),
            outcome=np.asarray([r.get("outcome", 0.0) for r in records], dtype=np.float32),
            game=np.asarray([r.get("game", 0) for r in records], dtype=np.int64),
        )

    def save(self, path: Path) -> None:
        np.savez(path, version=np.array(COMPACT_VERSION), **{f: getattr(self, f) for f in self.__dataclass_fields__})

    def sequence_cards(self) -> np.ndarray:
        """Each decision's cards that are tokens of their own: those outside
        `POOLED_ZONES`, which the model sums into one token each."""
        if getattr(self, "_sequence", None) is None:
            self._own = ~np.isin(self.card_idx[:, 1], POOLED_ZONES)
            own = np.concatenate([[0], np.cumsum(self._own)])
            self._sequence = own[self.card_start[1:]] - own[self.card_start[:-1]]
        return self._sequence

    def own_tokens(self, d: int) -> np.ndarray:
        """Positions among decision `d`'s cards of those that are tokens of their own."""
        self.sequence_cards()
        return np.flatnonzero(self._own[self.card_start[d] : self.card_start[d + 1]])

    @classmethod
    def load(cls, paths: list[Path]) -> "CompactCorpus":
        parts = [np.load(p) for p in paths]
        for p, part in zip(paths, parts):
            if int(part["version"]) not in (8, COMPACT_VERSION):
                raise SystemExit(f"{p} is compact version {int(part['version'])}, not {COMPACT_VERSION}")
        fields = [f for f in cls.__dataclass_fields__]
        widths = {"glob": GLOBAL_NUMBERS, "card_num": CARD_NUMBERS, "option_num": OPTION_NUMBERS}
        merged = {}
        for f in fields:
            arrays = [part[f] for part in parts]
            if f in widths:
                target = widths[f]
                arrays = [
                    np.pad(a, ((0, 0), (0, target - a.shape[1]))) if a.shape[1] < target else a[:, :target]
                    for a in arrays
                ]
            if f in ("card_start", "option_start"):
                offset, pieces = 0, []
                for i, a in enumerate(arrays):
                    pieces.append(a[(0 if i == 0 else 1):] + offset)
                    offset += a[-1]
                merged[f] = np.concatenate(pieces)
            else:
                merged[f] = np.concatenate(arrays)
        return cls(**merged)

    def options(self, d: int) -> int:
        return int(self.option_start[d + 1] - self.option_start[d])


def size_order(corpus: "CompactCorpus", indices: np.ndarray) -> np.ndarray:
    """`indices` ordered so that neighbours pad to nearly the same shape.

    Grouped by option bucket first, then by the cards that are tokens of
    their own (`sequence_cards`), which set the sequence's length: a batch
    cut from the result pads both of its axes to close to its rows' own
    sizes, where an order by the summed sizes leaves neither maximum tight.
    """
    cards = corpus.sequence_cards()[indices]
    options = np.diff(corpus.option_start)[indices]
    bucket = np.searchsorted(np.array(OPTION_BUCKETS), options)
    return indices[np.lexsort((cards, bucket))]


def collate(
    corpus: CompactCorpus,
    indices: np.ndarray,
    extras: dict[str, np.ndarray] | None = None,
    card_ids: np.ndarray | None = None,
    unknown: int | None = None,
) -> dict[str, mx.array]:
    """Padded tensors for `indices`: cards to a bucket of C, options to one of K.

    `sequence` (B, S) holds the positions among a row's cards of those that
    are tokens of their own, padded with -1 to a bucket of S: the blocks see
    only those, where padding the sequence to C would carry every pooled
    card as a masked token.

    When `card_ids` (N, L) is supplied (text-encoder training), deduplicates
    every card row referenced by `card_idx[..., 0]`, `option_idx[..., 4]`, and
    `option_idx[..., 5]` into a compact `(U, L)` batch (`unique_card_ids`) and
    local index tensors (`card_local`, `option_card_local`,
    `searched_card_local`) so `CardTextEncoder` runs once per unique card in
    the micro-batch instead of once per card slot.
    """
    B = len(indices)
    cs, os_ = corpus.card_start, corpus.option_start
    C = fit(int(max(cs[d + 1] - cs[d] for d in indices)), CARD_BUCKETS)
    S = fit(int(corpus.sequence_cards()[indices].max()), CARD_BUCKETS)
    K = fit(int(max(os_[d + 1] - os_[d] for d in indices)), OPTION_BUCKETS)
    card_idx = np.full((B, C, CARD_INDEX), -1, dtype=np.int32)
    card_num = np.zeros((B, C, corpus.card_num.shape[1]), dtype=np.float32)
    card_mask = np.zeros((B, C), dtype=bool)
    sequence = np.full((B, S), -1, dtype=np.int32)
    option_idx = np.full((B, K, 6), -1, dtype=np.int32)
    option_num = np.zeros((B, K, corpus.option_num.shape[1]), dtype=np.float32)
    option_mask = np.zeros((B, K), dtype=bool)
    probs = np.zeros((B, K), dtype=np.float32)
    for b, d in enumerate(indices):
        c0, c1, o0, o1 = cs[d], cs[d + 1], os_[d], os_[d + 1]
        card_idx[b, : c1 - c0] = corpus.card_idx[c0:c1]
        card_num[b, : c1 - c0] = corpus.card_num[c0:c1]
        card_mask[b, : c1 - c0] = True
        own = corpus.own_tokens(d)
        sequence[b, : len(own)] = own
        option_idx[b, : o1 - o0] = corpus.option_idx[o0:o1]
        option_num[b, : o1 - o0] = corpus.option_num[o0:o1]
        option_mask[b, : o1 - o0] = True
        probs[b, : o1 - o0] = corpus.probs[o0:o1]
    batch = {
        "glob": mx.array(corpus.glob[indices].astype(np.float32)),
        "card_idx": mx.array(card_idx),
        "card_num": mx.array(card_num),
        "card_mask": mx.array(card_mask),
        "sequence": mx.array(sequence),
        "option_idx": mx.array(option_idx),
        "option_num": mx.array(option_num),
        "option_mask": mx.array(option_mask),
        "probs": mx.array(probs),
        "outcome": mx.array(corpus.outcome[indices]),
    }
    if card_ids is not None:
        unk = (card_ids.shape[0] - 1) if unknown is None else unknown
        c_rows = np.where(card_idx[..., 0] < 0, unk, card_idx[..., 0])
        o_rows = np.where(option_idx[..., 4] < 0, unk, option_idx[..., 4])
        s_rows = np.where(option_idx[..., 5] < 0, unk, option_idx[..., 5])
        all_rows = np.concatenate([c_rows.ravel(), o_rows.ravel(), s_rows.ravel()])
        uniq, inv = np.unique(all_rows, return_inverse=True)
        # Bucket U to a multiple of 64 so MLX compiled training avoids recompiling on every micro-batch shape.
        U_real = len(uniq)
        U_pad = ((U_real + 63) // 64) * 64
        uniq_padded = np.full(U_pad, unk, dtype=np.int32)
        uniq_padded[:U_real] = uniq
        n_c = c_rows.size
        n_o = o_rows.size
        batch["unique_card_ids"] = mx.array(card_ids[uniq_padded])
        batch["unique_card_rows"] = mx.array(uniq_padded)
        batch["unique_card_mask"] = mx.array(np.arange(U_pad) < U_real)
        batch["card_local"] = mx.array(inv[:n_c].reshape(c_rows.shape).astype(np.int32))
        batch["option_card_local"] = mx.array(inv[n_c : n_c + n_o].reshape(o_rows.shape).astype(np.int32))
        batch["searched_card_local"] = mx.array(inv[n_c + n_o :].reshape(s_rows.shape).astype(np.int32))
    for name, values in (extras or {}).items():
        batch[name] = mx.array(values[indices])
    return batch


class Linear(nn.Linear):
    """`nn.Linear` in its input's dtype. The weights stay float32 -- the copy
    the optimizer steps and the checkpoint holds -- and are cast per call, so
    a bfloat16 forward pass trains float32 weights."""

    def __call__(self, x):
        weight = self.weight.astype(x.dtype)
        y = mx.addmm(self.bias.astype(x.dtype), x, weight.T) if "bias" in self else x @ weight.T
        if "lora_a" in self:
            y = y + ((x @ self.lora_a.astype(x.dtype).T) @ self.lora_b.astype(x.dtype).T) * self.lora_scale
        return y


def lora_target(name: str) -> bool:
    """The layers a deck adapter changes: every block and the two heads. The
    card table and the input projections stay shared, so an adapter plays the
    same cards the base model reads."""
    return name.startswith(("blocks.", "policy", "value"))


def add_lora(model: nn.Module, rank: int, alpha: float) -> list[str]:
    """Gives each target `Linear` a low-rank update, weight + (alpha / rank) *
    B @ A, B zero so the model starts as it was; freezes everything else. Returns
    the adapted layers' names."""
    model.freeze()
    names = []
    for name, module in model.named_modules():
        if isinstance(module, Linear) and lora_target(name):
            out, inp = module.weight.shape
            module.lora_a = mx.random.normal((rank, inp), key=mx.random.key(len(names))) * inp**-0.5
            module.lora_b = mx.zeros((out, rank))
            module.lora_scale = alpha / rank
            module.unfreeze(recurse=False, keys=["lora_a", "lora_b"])
            names.append(name)
    return names


def lora_layers(model: nn.Module) -> list[tuple[str, Linear]]:
    return [(name, m) for name, m in model.named_modules() if isinstance(m, Linear) and "lora_a" in m]


def merge_lora(model: nn.Module) -> None:
    """Folds each adapted layer's update into its weight and drops the
    factors, leaving the plain model the adapter and its base make together."""
    for _, m in lora_layers(model):
        m.weight = m.weight + m.lora_scale * (m.lora_b @ m.lora_a)
        m.pop("lora_a")
        m.pop("lora_b")


class LayerNorm(nn.LayerNorm):
    """`nn.LayerNorm` in its input's dtype; see `Linear`."""

    def __call__(self, x):
        return mx.fast.layer_norm(x, self.weight.astype(x.dtype), self.bias.astype(x.dtype), self.eps)


def mlp(inp: int, out: int) -> nn.Sequential:
    return nn.Sequential(Linear(inp, out), nn.GELU(), Linear(out, out))


class Block(nn.Module):
    def __init__(self, d: int, heads: int):
        super().__init__()
        self.heads = heads
        self.norm1 = LayerNorm(d)
        self.qkv = Linear(d, 3 * d)
        self.out = Linear(d, d)
        self.norm2 = LayerNorm(d)
        self.ff = nn.Sequential(Linear(d, 4 * d), nn.GELU(), Linear(4 * d, d))

    def __call__(self, x, mask):
        B, T, d = x.shape
        q, k, v = mx.split(self.qkv(self.norm1(x)).reshape(B, T, 3, self.heads, d // self.heads).transpose(2, 0, 3, 1, 4), 3)
        attended = mx.fast.scaled_dot_product_attention(
            q.squeeze(0), k.squeeze(0), v.squeeze(0), scale=(d // self.heads) ** -0.5, mask=mask
        )
        x = x + self.out(attended.transpose(0, 2, 1, 3).reshape(B, T, d))
        return x + self.ff(self.norm2(x))


class CompactScorer(nn.Module):
    """`compute` is the dtype of the blocks' activations. At this width the
    blocks are bound by moving activations rather than by their matmuls, so
    bfloat16 takes ~40% off a training step; the weights, the embeddings' sums
    and the heads stay float32. The web pack's forward pass is float32
    whatever this was."""

    def __init__(self, cards: int, d: int = 256, layers: int = 4, heads: int = 8, compute=mx.float32, zones: int = ZONES,
                 aux: int = 0, globs: int = GLOBAL_NUMBERS, opts: int = OPTION_NUMBERS, card_nums: int = CARD_NUMBERS,
                 text_encoder: nn.Module | None = None, facts_dim: int = 0, kinds: int = KINDS,
                 card_vectors: np.ndarray | None = None):
        super().__init__()
        self.compute = compute
        self.text_encoder = text_encoder
        object.__setattr__(self, "detach_value", False)
        object.__setattr__(self, "card_vectors", None if card_vectors is None else mx.array(card_vectors))
        self.card_vec_proj = Linear(card_vectors.shape[1], d) if card_vectors is not None else None
        self.card = None if text_encoder is not None or card_vectors is not None else nn.Embedding(cards + 1, d)
        object.__setattr__(self, "_card_cache", None)
        object.__setattr__(self, "card_facts", None)
        self.facts_dim = facts_dim
        self.card_facts_head = Linear(d, facts_dim) if facts_dim else None
        self.zone = nn.Embedding(zones, d)
        self.card_num = mlp(card_nums, d)
        self.glob = mlp(globs, d)
        self.type = nn.Embedding(TYPES, d)
        self.kind = nn.Embedding(kinds, d)
        self.option_num = mlp(opts, d)
        self.option_card = Linear(d, d)
        self.searched_card = Linear(d, d)
        self.ptr1 = Linear(d, d)
        self.ptr2 = Linear(d, d)
        self.blocks = [Block(d, heads) for _ in range(layers)]
        self.norm = LayerNorm(d)
        self.policy = mlp(d, d)
        self.policy_out = Linear(d, 1)
        self.value = mlp(d, d)
        self.value_out = Linear(d, 1)
        self.unknown = cards
        self.aux = aux
        if aux:
            self.aux_head = mlp(d, d)
            self.aux_out = Linear(d, aux)
        self.pooled = zones > V1_ZONES
        if self.pooled:
            self.pool = Linear(d, d)

    def refresh_card_cache(self, card_ids: mx.array, chunk: int = 256) -> mx.array:
        """Compute and cache the full `(cards + 1, d)` card matrix from
        `text_encoder` for fast rollout and evaluation scoring."""
        if self.text_encoder is None:
            raise RuntimeError("refresh_card_cache requires a text_encoder")
        table = self.text_encoder.encode_all(card_ids, chunk=chunk)
        mx.eval(table)
        object.__setattr__(self, "_card_cache", table)
        return table

    def card_table(self) -> mx.array:
        """Every card's embedding, unknown row last: what export bakes."""
        if self.card_vec_proj is not None:
            return self.card_vec_proj(self.card_vectors)
        if self.text_encoder is not None:
            if self._card_cache is None:
                raise RuntimeError("CompactScorer with text_encoder needs refresh_card_cache() first")
            return self._card_cache
        return self.card.weight

    def _card(self, rows):
        r = mx.where((rows < 0) | (rows >= self.unknown), self.unknown, rows)
        if self.card_vec_proj is not None:
            return self.card_vec_proj(self.card_vectors[r])
        if self.text_encoder is not None:
            if self._card_cache is None:
                raise RuntimeError("CompactScorer with text_encoder needs refresh_card_cache() before cached scoring")
            return self._card_cache[r]
        return self.card(r)

    def _encode(self, batch: dict):
        ci, oi = batch["card_idx"], batch["option_idx"]
        unique_vecs = None
        if self.text_encoder is not None and "unique_card_ids" in batch:
            unique_vecs = self.text_encoder(batch["unique_card_ids"])
            card_vec = unique_vecs[batch["card_local"]]
            opt_card_vec = unique_vecs[batch["option_card_local"]]
            searched_card_vec = unique_vecs[batch["searched_card_local"]]
        else:
            card_vec = self._card(ci[..., 0])
            opt_card_vec = self._card(oi[..., 4])
            searched_card_vec = self._card(oi[..., 5])
        cards = card_vec + self.zone(mx.maximum(ci[..., 1], 0)) + self.card_num(batch["card_num"])
        B = cards.shape[0]

        def pointed(ptr):
            gathered = mx.take_along_axis(cards, mx.maximum(ptr, 0)[..., None].astype(mx.int32), axis=1)
            return gathered * (ptr >= 0)[..., None]

        has_row = (oi[..., 4] >= 0)[..., None]
        has_searched = (oi[..., 5] >= 0)[..., None]
        options = (
            self.type(mx.maximum(oi[..., 0], 0))
            + self.kind(mx.maximum(oi[..., 1], 0))
            + self.option_num(batch["option_num"])
            + self.ptr1(pointed(oi[..., 2]))
            + self.ptr2(pointed(oi[..., 3]))
            + self.option_card(opt_card_vec) * has_row
            + self.searched_card(searched_card_vec) * has_searched
        )
        glob = self.glob(batch["glob"])[:, None]
        card_keep = batch["card_mask"]
        pools, pool_keep = [], []
        if self.pooled:
            zone = ci[..., 1]
            for z in POOLED_ZONES:
                member = card_keep & (zone == z)
                pools.append(self.pool((cards * member[..., None]).sum(axis=1))[:, None])
                pool_keep.append(member.any(axis=1)[:, None])
                card_keep = card_keep & (zone != z)
        tokens = cards
        if self.pooled and "sequence" in batch:
            sequence = batch["sequence"]
            tokens = mx.take_along_axis(cards, mx.maximum(sequence, 0)[..., None], axis=1)
            card_keep = sequence >= 0
        S = tokens.shape[1]
        x = mx.concatenate([glob, tokens, *pools, options], axis=1).astype(self.compute)
        keep = mx.concatenate([mx.ones((B, 1), dtype=mx.bool_), card_keep, *pool_keep, batch["option_mask"]], axis=1)
        mask = mx.where(keep, 0.0, -1e9)[:, None, None, :].astype(x.dtype)
        for block in self.blocks:
            x = block(x, mask)
        return self.norm(x.astype(mx.float32)), 1 + S + len(pools), unique_vecs, card_vec

    def __call__(self, batch: dict, with_aux: bool = False, with_card_facts: bool = False):
        x, opt_start, unique_vecs, card_vec = self._encode(batch)
        logits = self.policy_out(self.policy(x[:, opt_start:])).squeeze(-1)
        logits = mx.where(batch["option_mask"], logits, -1e9)
        head = mx.stop_gradient(x[:, 0]) if self.detach_value else x[:, 0]
        values = mx.tanh(self.value_out(self.value(head)).squeeze(-1))
        extra: list[mx.array] = []
        if with_aux:
            extra.append(self.aux_out(self.aux_head(x[:, 0])))
        if with_card_facts:
            vecs = unique_vecs if unique_vecs is not None else card_vec
            extra.append(self.card_facts_head(vecs))
        if extra:
            return (logits, values, *extra)
        return logits, values

    def value_only(self, batch: dict, trunk_grad_scale: float = 0.0) -> mx.array:
        """Compute only the win-value estimate `tanh(v_raw)` without touching
        `policy` or `policy_out` (`--ranked-value-corpus` calibration)."""
        x, opt_start, _, _ = self._encode(batch)
        raw_head = x[:, 0]
        if trunk_grad_scale <= 0.0:
            head = mx.stop_gradient(raw_head)
        elif trunk_grad_scale >= 1.0:
            head = raw_head
        else:
            head = trunk_grad_scale * raw_head + (1.0 - trunk_grad_scale) * mx.stop_gradient(raw_head)
        v_raw = self.value_out(self.value(head))
        if getattr(self, "opp_pred", False):
            x_opt = mx.stop_gradient(x[:, opt_start:])
            base_logits = mx.stop_gradient(self.policy_out(self.policy(x_opt)))
            t_prob = mx.stop_gradient(mx.sigmoid(self.opp_threat_out(self.opp_threat(x_opt))))
            logits = (base_logits + mx.stop_gradient(self.opp_threat_policy(t_prob))).squeeze(-1)
            logits = mx.where(batch["option_mask"], logits, -1e9)
            pi = mx.softmax(logits, axis=-1)[..., None]
            expected_threat = (pi * t_prob).sum(axis=1)
            v_raw = v_raw + self.opp_threat_value(expected_threat)
        return mx.tanh(v_raw.squeeze(-1))


def teacher_card_vectors(teacher: Path) -> np.ndarray:
    """Each card's input vector in the text scorer, (cards, hidden)."""
    from .policy import Policy

    policy = Policy(teacher)
    model = policy.model
    vectors = model.card_proj(policy.card_text) + model.card_embed.weight
    shared = model.shared_cards()
    if shared is not None:
        vectors = vectors + shared
    return np.array(vectors.astype(mx.float32))


def zones_of(config: dict) -> int:
    """The zone table a checkpoint was trained with: 16 before version 2, 24
    before version 3."""
    version = config.get("compact_version", 1)
    return config.get("zones", V1_ZONES if version == 1 else V2_ZONES if version == 2 else V6_ZONES if version < 7 else ZONES)


def globals_of(config: dict) -> int:
    """The global numbers a checkpoint was trained with: 31 before version 3."""
    version = config.get("compact_version", 1)
    return config.get(
        "globals",
        V2_GLOBAL_NUMBERS if version < 3 else V6_GLOBAL_NUMBERS if version < 9 else GLOBAL_NUMBERS,
    )


def options_of(config: dict) -> int:
    """The option numbers a checkpoint was trained with: 28 before version 4,
    47 before version 8, 55 in version 8."""
    version = config.get("compact_version", 1)
    return config.get(
        "options",
        V3_OPTION_NUMBERS if version < 4 else V4_OPTION_NUMBERS if version < 8 else V8_OPTION_NUMBERS if version < 9 else OPTION_NUMBERS,
    )


def kinds_of(config: dict) -> int:
    """The option kinds a checkpoint was trained with: 12 before version 8."""
    return config.get("kinds", V7_KINDS if config.get("compact_version", 1) < 8 else KINDS)


def check_version(config: dict, checkpoint: Path) -> None:
    """Version 7 was an experiment suffix after version 6's columns, where
    version 8's columns now are: its checkpoints cannot be read."""
    if config.get("compact_version") == 7:
        raise SystemExit(f"{checkpoint} is a compact version 7 experiment; version 8 moved its columns")


def cards_of(config: dict) -> int:
    """The card numbers a checkpoint was trained with: 20 before version 5, 27
    in version 5, 37 in version 8."""
    version = config.get("compact_version", 1)
    return config.get(
        "card_numbers",
        V4_CARD_NUMBERS if version < 5 else V5_CARD_NUMBERS if version < 6 else V6_CARD_NUMBERS if version < 8 else V8_CARD_NUMBERS if version < 9 else CARD_NUMBERS,
    )


def card_rows(decision: dict) -> np.ndarray:
    """A decision's card rows as (cards, width), whatever its card width."""
    cards = np.asarray(decision["compact"]["cards"], dtype=np.float32)
    return cards.reshape(-1, cards.shape[-1] if cards.ndim == 2 else CARD_INDEX + CARD_NUMBERS)


def known_cards(decisions: list[dict], card_nums: int) -> list[dict]:
    """`decisions` with card numbers sliced or zero-padded to `card_nums`, and,
    for a checkpoint trained before version 5, a Stage's version-5 flags cleared;
    before version 8, a board Character's lock, negation and cost change
    cleared unless it is summoning sick."""
    target = CARD_INDEX + card_nums
    if card_nums >= V8_CARD_NUMBERS and all(
        (len(d["compact"]["cards"]) == 0 or len(d["compact"]["cards"][0]) == target)
        for d in decisions
    ):
        return decisions
    out = []
    for d in decisions:
        raw = card_rows(d)
        if len(raw) == 0:
            cards = np.empty((0, target), dtype=np.float32)
        elif raw.shape[1] >= target:
            cards = raw[:, :target].copy()
        else:
            cards = np.pad(raw, ((0, 0), (0, target - raw.shape[1])))
        if card_nums < V8_CARD_NUMBERS and len(cards):
            healthy = np.isin(cards[:, 1], BOARD_ZONES) & (cards[:, CARD_INDEX + SICK_COLUMN] == 0)
            for column in BOARD_FIELD_COLUMNS:
                cards[healthy, CARD_INDEX + column] = 0
        if card_nums < V5_CARD_NUMBERS and len(cards):
            stage = np.isin(cards[:, 1], STAGE_ZONES)
            for column in STAGE_COLUMNS:
                cards[stage, CARD_INDEX + column] = 0
        out.append({**d, "compact": {**d["compact"], "cards": cards}})
    return out


def known_options(decisions: list[dict], opts: int) -> list[dict]:
    """`decisions` with option numbers past `opts` dropped (or older shorter
    records zero-padded up to `opts`); trailing columns default to 0."""
    target = OPTION_INDEX + opts
    if all(
        (len(d["compact"]["options"]) == 0 or len(d["compact"]["options"][0]) == target)
        for d in decisions
    ):
        return decisions
    out = []
    for d in decisions:
        raw = np.asarray(d["compact"]["options"], dtype=np.float32)
        if len(raw) == 0:
            options = np.empty((0, target), dtype=np.float32)
        elif raw.shape[1] >= target:
            options = raw[:, :target].copy()
        else:
            options = np.pad(raw, ((0, 0), (0, target - raw.shape[1])))
        if opts <= V4_OPTION_NUMBERS and len(options):
            options[options[:, 1] == KIND_MODE, 2] = -1
            face_down = options[:, 1] == KIND_FACE_DOWN
            options[face_down, 1] = KIND_OTHER
            options[face_down, OPTION_INDEX + 21] = 0
            options[face_down, OPTION_INDEX + 23] = 0
        out.append({**d, "compact": {**d["compact"], "options": options}})
    return out


def known_globals(decisions: list[dict], globs: int) -> list[dict]:
    """`decisions` with global numbers sliced or zero-padded to `globs`."""
    if all(len(d["compact"]["global"]) == globs for d in decisions):
        return decisions
    out = []
    for d in decisions:
        g = np.asarray(d["compact"]["global"], dtype=np.float32)
        if len(g) >= globs:
            g = g[:globs]
        else:
            g = np.pad(g, (0, globs - len(g)))
        out.append({**d, "compact": {**d["compact"], "global": g}})
    return out


def load_widened(model: "CompactScorer", path: Path, strict: bool = True) -> None:
    """`path`'s weights into `model`, widened from an older checkpoint's.

    The global, option and card-number input layers get zero columns for the
    numbers they never saw, so those change nothing until they train. The zone table gets a row for each
    version-3 zone, copied from the opponent-side zone counting the same thing
    (`V3_ZONE_INIT`). That start is not exact -- a version-3 decision carries
    tokens in those zones, and they join the sequence whatever their row says
    -- so the run's first evaluation is the version-2 model's on new input."""
    weights = dict(mx.load(str(path)))
    for key, layer in (("glob.layers.0.weight", model.glob.layers[0]), ("option_num.layers.0.weight", model.option_num.layers[0]),
                       ("card_num.layers.0.weight", model.card_num.layers[0])):
        have, want = weights[key], layer.weight.shape
        if have.shape[1] < want[1]:
            weights[key] = mx.concatenate([have, mx.zeros((have.shape[0], want[1] - have.shape[1]), dtype=have.dtype)], axis=1)
    kinds, want_kinds = weights["kind.weight"], model.kind.weight.shape[0]
    if kinds.shape[0] < want_kinds:
        weights["kind.weight"] = mx.concatenate([kinds, mx.repeat(kinds[KIND_OTHER : KIND_OTHER + 1], want_kinds - kinds.shape[0], axis=0)])
    table = weights["zone.weight"]
    rows = model.zone.weight.shape[0]
    if table.shape[0] < rows:
        extra = [table[source] if source is not None else mx.zeros_like(table[0]) for source in V3_ZONE_INIT] if table.shape[0] == V2_ZONES else []
        extra.extend(mx.zeros_like(table[0]) for _ in range(rows - table.shape[0] - len(extra)))
        weights["zone.weight"] = mx.concatenate([table, mx.stack(extra)], axis=0)
    if model.card is None:
        weights.pop("card.weight", None)
    model.load_weights(list(weights.items()), strict=strict)


def known_zones(decisions: list[dict], zones: int) -> list[dict]:
    """`decisions` with card tokens in zones past `zones` dropped. They come
    after every earlier token, so the options' card pointers still hold."""
    if zones >= ZONES:
        return decisions
    out = []
    for d in decisions:
        cards = card_rows(d)
        options = np.asarray(d["compact"]["options"], dtype=np.float32).copy()
        # V1 checkpoints encode "no searched card" as row 0, not -1.
        if zones <= V1_ZONES:
            searched = options[:, OPTION_INDEX + OPTION_ROW_COLUMN]
            searched[searched < 0] = 0
        out.append({**d, "compact": {**d["compact"], "cards": cards[cards[:, 1] < zones], "options": options}})
    return out


def legacy_card_table(checkpoint: Path, config: dict) -> np.ndarray | None:
    """The per-card table a v37-v41 checkpoint played with, as one matrix.

    Those runs kept a learned row per card and added a projection of the
    frozen text encoder's vector to it. Both halves are a function of the card
    alone, so the model is exactly a table lookup: summing them here lets such
    a checkpoint be read by the current scorer, which carries the encoder's
    vectors and no ID table. `None` when the checkpoint has no such table.
    """
    path = checkpoint / "weights.safetensors"
    names = set(dict(mx.load(str(path))))
    if "card.weight" not in names:
        return None
    from .card_text_encoder import CardTextEncoder, encode_card_table

    weights = dict(mx.load(str(path)))
    table = np.array(weights["card.weight"], dtype=np.float32)
    if "card_proj.weight" not in names:
        return table
    meta = config["text_encoder"]
    ids_path = checkpoint / "card_text_ids.npy"
    ids = np.load(ids_path).astype(np.int32) if ids_path.exists() else None
    max_len = int(meta.get("max_len") or (ids.shape[1] if ids is not None else 64))
    if ids is None:
        ids, _ = encode_card_table(DATA / "cards.json", max_len=max_len)
    matrix = checkpoint / "card_text.npy"
    if matrix.exists():
        vectors = np.load(matrix).astype(np.float32)
    else:
        encoder = CardTextEncoder(vocab=meta["vocab"], d=meta["d"], layers=meta["layers"], heads=meta["heads"],
                                  max_len=max_len)
        encoder.load_weights([(k[len("text_encoder."):], v) for k, v in weights.items() if k.startswith("text_encoder.")])
        vectors = np.array(encoder(mx.array(ids)).astype(mx.float32))
    projection = np.array(weights["card_proj.weight"], dtype=np.float32)
    return table + vectors @ projection.T


class CompactPolicy:
    """`Policy`'s interface (`score`) over bridge decisions' `compact` field."""

    def __init__(self, checkpoint: Path):
        config = json.loads((checkpoint / "config.json").read_text())
        check_version(config, checkpoint)
        self.config = config
        self.render = None
        self.zones = zones_of(config)
        self.globs = globals_of(config)
        self.opts = options_of(config)
        self.card_nums = cards_of(config)
        text_encoder = None
        self.card_ids: mx.array | None = None
        baked = legacy_card_table(checkpoint, config) if config.get("text_encoder") else None
        if config.get("text_encoder") and baked is None:
            from .card_text_encoder import CardTextEncoder, encode_card_table

            meta = config["text_encoder"]
            ids_path = checkpoint / "card_text_ids.npy"
            ids = np.load(ids_path).astype(np.int32) if ids_path.exists() else None
            max_len = int(meta.get("max_len") or (ids.shape[1] if ids is not None else 64))
            text_encoder = CardTextEncoder(
                vocab=meta["vocab"],
                d=meta["d"],
                layers=meta["layers"],
                heads=meta["heads"],
                max_len=max_len,
            )
            if ids is None:
                ids, _ = encode_card_table(DATA / "cards.json", max_len=max_len)
            self.card_ids = mx.array(ids)
        self.model = CompactScorer(
            config["cards"],
            config["d"],
            config["layers"],
            config["heads"],
            zones=self.zones,
            aux=config.get("aux", 0),
            globs=self.globs,
            opts=self.opts,
            card_nums=self.card_nums,
            text_encoder=text_encoder,
            facts_dim=0 if baked is not None else config.get("card_facts_dim", 0),
            kinds=kinds_of(config),
            card_vectors=load_card_vectors(checkpoint) if config.get("card_vectors") else None,
        )
        if config.get("lora"):
            add_lora(self.model, config["lora"]["rank"], config["lora"]["alpha"])
        weights = dict(mx.load(str(checkpoint / "weights.safetensors")))
        if baked is not None:
            for name in [k for k in weights if k.split(".")[0] in ("card_proj", "card_aux", "text_encoder")]:
                weights.pop(name)
            weights["card.weight"] = mx.array(baked)
        self.model.load_weights(list(weights.items()))
        mx.eval(self.model.parameters())
        if text_encoder is not None:
            self.model.refresh_card_cache(self.card_ids)
        self._forward = mx.compile(lambda b: self.model(b), inputs=[self.model.state])

    def refresh(self) -> None:
        if self.model.text_encoder is not None and self.card_ids is not None:
            self.model.refresh_card_cache(self.card_ids)
        self._forward = mx.compile(lambda b: self.model(b), inputs=[self.model.state])

    def score(self, decisions: list[dict], chunk: int = 128) -> tuple[list[np.ndarray], np.ndarray]:
        """Each decision's probabilities over its options, and its value."""
        scoring = self.dispatch(decisions, chunk)
        with timed("gpu"):
            mx.eval(scoring["arrays"])
        return self.finish(scoring)

    def dispatch(self, decisions: list[dict], chunk: int = 128) -> dict:
        """The forward passes for `decisions`, queued but not run: a caller
        scoring with several policies evaluates every one's `arrays` at once,
        so the GPU is waited on once rather than once per policy, then reads
        each with `finish`.

        Chunks of `chunk` in size order, so each pads close to its own
        decisions; each chunk's rows are padded to a multiple of 32 (repeats
        of its last row, dropped after) so the compiled forward pass sees a
        few batch shapes, not a new one every call."""
        with timed("corpus"):
            corpus = CompactCorpus.from_records(known_cards(
                known_options(known_globals(known_zones(decisions, self.zones), self.globs), self.opts), self.card_nums))
        order = size_order(corpus, np.arange(len(decisions)))
        pending = []
        for start in range(0, len(order), chunk):
            group = order[start : start + chunk]
            rows = np.concatenate([group, np.repeat(group[-1:], -len(group) % 32)])
            with timed("collate"):
                batch = collate(corpus, rows)
            logits, value = self._forward(batch)
            pending.append((group, mx.softmax(logits, axis=-1), value))
        return {"corpus": corpus, "pending": pending, "n": len(decisions),
                "arrays": [array for _, p, v in pending for array in (p, v)]}

    def finish(self, scoring: dict) -> tuple[list[np.ndarray], np.ndarray]:
        corpus = scoring["corpus"]
        probs: list[np.ndarray] = [np.empty(0)] * scoring["n"]
        values = np.zeros(scoring["n"], dtype=np.float32)
        with timed("unbatch"):
            for group, p, v in scoring["pending"]:
                p, v = np.array(p), np.array(v)
                for row, index in enumerate(group):
                    probs[index] = p[row, : corpus.options(index)]
                    values[index] = v[row]
        return probs, values


CARD_VECTORS_FILE = "card_vectors.npy"


def load_card_vectors(checkpoint: Path) -> np.ndarray:
    """The frozen card vectors a checkpoint trained over, kept beside its
    weights so it reads the same ones however `data/` changes."""
    return np.load(checkpoint / CARD_VECTORS_FILE).astype(np.float32)


def fit_card_projection(model: "CompactScorer", source: Path, ridge: float = 10.0) -> float:
    """Starts `model.card_vec_proj` at the ridge regression of `source`'s card
    table on the card vectors, so the blocks warm-started from `source` first
    see card embeddings near the ones they were trained on. Returns the mean
    centred cosine of the fit, which says how much of the table the vectors
    explain."""
    table = np.array(dict(mx.load(str(source / "weights.safetensors")))["card.weight"], dtype=np.float32)
    vectors = np.array(model.card_vectors, dtype=np.float32)
    if table.shape[0] != vectors.shape[0]:
        raise SystemExit(f"{source}'s card table has {table.shape[0]} rows, the card vectors {vectors.shape[0]}")
    keep = np.linalg.norm(table, axis=1) > 1e-6
    keep[-1] = False
    X = np.c_[vectors[keep], np.ones(keep.sum())]
    W = np.linalg.solve(X.T @ X + ridge * np.eye(X.shape[1]), X.T @ table[keep])
    model.card_vec_proj.weight = mx.array(W[:-1].T)
    model.card_vec_proj.bias = mx.array(W[-1])
    pred = X @ W
    p, t = pred - pred.mean(0), table[keep] - table[keep].mean(0)
    return float(np.mean((p * t).sum(1) / (np.linalg.norm(p, axis=1) * np.linalg.norm(t, axis=1) + 1e-9)))


def is_compact(checkpoint: Path) -> bool:
    path = checkpoint / "config.json"
    return path.exists() and json.loads(path.read_text()).get("model") == "compact"


def distill_loss(model, batch, value_coef: float, card_facts_coef: float = 0.0):
    use_facts = bool(card_facts_coef and model.card_facts_head is not None and model.card_facts is not None)
    if use_facts:
        logits, values, facts_pred = model(batch, with_card_facts=True)
        if "unique_card_rows" in batch:
            target = model.card_facts[batch["unique_card_rows"]]
            mask_f = batch["unique_card_mask"]
        else:
            rows = mx.where(batch["card_idx"][..., 0] < 0, model.unknown, batch["card_idx"][..., 0])
            target = model.card_facts[rows]
            mask_f = batch["card_mask"]
        facts_loss = (mask_f * ((facts_pred - target) ** 2).mean(axis=-1)).sum() / mx.maximum(mask_f.sum(), 1)
    else:
        logits, values = model(batch)
        facts_loss = mx.array(0.0)
    logp = logits - mx.logsumexp(logits, axis=-1, keepdims=True)
    mask = batch["option_mask"]
    ce = -(batch["probs"] * mx.where(mask, logp, 0.0)).sum(axis=-1).mean()
    value = ((values - batch["outcome"]) ** 2).mean()
    agree = (mx.argmax(logits, axis=-1) == mx.argmax(batch["probs"], axis=-1)).mean()
    return ce + value_coef * value + card_facts_coef * facts_loss, (ce, value, agree, facts_loss)


def train(args) -> None:
    # Cap MLX's buffer cache at 8 GiB so varying batch shapes do not exhaust memory and swap over long runs.
    mx.set_cache_limit(8 << 30)
    shards = sorted(Path(args.data).glob("shard-*.npz"))
    corpus = CompactCorpus.load(shards)
    games = np.unique(corpus.game)
    rng = np.random.default_rng(0)
    val_games = set(rng.choice(games, size=min(args.val_games, len(games) // 10), replace=False).tolist())
    is_val = np.array([g in val_games for g in corpus.game])
    train_idx, val_idx = np.flatnonzero(~is_val), np.flatnonzero(is_val)
    print(f"{len(train_idx)} train / {len(val_idx)} val decisions from {len(games)} games", flush=True)

    cards = len(json.loads((DATA / "cards.json").read_text()))
    compute = getattr(mx, args.compute)
    mx.random.seed(0)
    text_encoder = None
    text_meta = None
    card_ids_np: np.ndarray | None = None
    facts_np: np.ndarray | None = None
    if args.text_encoder:
        from .card_text_encoder import CardTextEncoder, encode_card_facts, encode_card_table

        card_ids_np, vocab_size = encode_card_table(DATA / "cards.json", max_len=args.text_max_len)
        text_meta = {
            "vocab": vocab_size,
            "d": args.d,
            "layers": args.text_layers,
            "heads": args.text_heads,
            "max_len": args.text_max_len,
        }
        text_encoder = CardTextEncoder(
            vocab=vocab_size,
            d=args.d,
            layers=args.text_layers,
            heads=args.text_heads,
            max_len=args.text_max_len,
            compute=compute,
        )
        if args.card_facts_coef > 0:
            facts_np = encode_card_facts(DATA / "cards.json", DATA / "card-features.json")
    vectors_np: np.ndarray | None = None
    vectors_meta: dict | None = None
    if args.card_vectors:
        if args.text_encoder:
            raise SystemExit("--card-vectors replaces the text encoder; pass one or the other")
        vectors_np = np.load(args.card_vectors).astype(np.float32)
        vectors_meta = json.loads(Path(args.card_vectors).with_suffix(".json").read_text())
        if vectors_np.shape[0] != cards + 1:
            raise SystemExit(f"{args.card_vectors} has {vectors_np.shape[0]} rows; cards.json has {cards} cards and one unknown")
    model = CompactScorer(
        cards,
        args.d,
        args.layers,
        args.heads,
        compute=compute,
        text_encoder=text_encoder,
        facts_dim=int(facts_np.shape[1]) if facts_np is not None else 0,
        card_vectors=vectors_np,
    )
    object.__setattr__(model, "detach_value", bool(args.value_detach))
    if facts_np is not None:
        object.__setattr__(model, "card_facts", mx.array(facts_np))
    if args.init_weights:
        load_widened(model, Path(args.init_weights) / "weights.safetensors", strict=False)
    if args.card_vectors_fit:
        if vectors_np is None:
            raise SystemExit("--card-vectors-fit needs --card-vectors")
        fit = fit_card_projection(model, Path(args.card_vectors_fit))
        print(f"card projection fitted to {args.card_vectors_fit}'s table: centred cosine {fit:.3f}", flush=True)
    if args.card_init:
        if model.card is None:
            raise SystemExit("--card-init is incompatible with --text-encoder")
        source = dict(mx.load(str(Path(args.card_init) / "weights.safetensors")))["card.weight"]
        target = model.card.weight.shape
        if source.shape[0] != target[0] or source.shape[1] > target[1]:
            raise SystemExit(f"--card-init's card table is {source.shape}, this model's {target}")
        if source.shape[1] < target[1]:
            rest = model.card.weight[:, source.shape[1] :] * 0.1
            source = mx.concatenate([source.astype(rest.dtype), rest], axis=1)
        model.card.weight = source
    if args.teacher:
        if model.card is None:
            raise SystemExit("--teacher card-vector init is incompatible with --text-encoder")
        vectors = teacher_card_vectors(Path(args.teacher))
        if vectors.shape[1] != args.d:
            raise SystemExit(f"teacher card vectors are {vectors.shape[1]}-d; use --d {vectors.shape[1]}")
        weight = np.zeros((cards + 1, args.d), dtype=np.float32)
        weight[:cards] = vectors / max(np.linalg.norm(vectors, axis=1).mean(), 1e-6)
        model.card.weight = mx.array(weight)
    mx.eval(model.parameters())
    params = sum(v.size for _, v in tree_flatten(model.parameters()))
    print(f"{params / 1e6:.2f}M parameters", flush=True)

    steps = int(len(train_idx) * args.epochs / args.batch)
    schedule = optim.join_schedules(
        [optim.linear_schedule(1e-7, args.lr, args.warmup), optim.cosine_decay(args.lr, max(steps - args.warmup, 1), args.lr / 20)],
        [args.warmup],
    )
    optimizer = optim.AdamW(learning_rate=schedule, weight_decay=0.01)
    # Load resumed optimizer state before compiling the step, because compilation captures optimizer.state at definition time.
    resume_dir = Path(args.out) / "resume"
    start, order, cursor, resumed = 1, None, 0, None
    if (resume_dir / "state.json").exists():
        resumed = json.loads((resume_dir / "state.json").read_text())
        if resumed["steps"] != steps:
            raise SystemExit(f"{resume_dir} was a {resumed['steps']}-step run, this one is {steps}")
        model.load_weights(str(resume_dir / "weights.safetensors"))
        optimizer.state = tree_unflatten(list(mx.load(str(resume_dir / "optimizer.safetensors")).items()))
        mx.eval(model.parameters(), optimizer.state)
        rng.bit_generator.state = resumed["rng"]
        order, cursor, start = np.load(resume_dir / "order.npy"), resumed["cursor"], resumed["step"] + 1
    grad_fn = nn.value_and_grad(model, lambda m, b: distill_loss(m, b, args.value_coef, args.card_facts_coef))
    state = [model.state, optimizer.state]

    from functools import partial

    @partial(mx.compile, inputs=state, outputs=state)
    def step(batch):
        (loss, stats), grads = grad_fn(model, batch)
        grads, _ = optim.clip_grad_norm(grads, 1.0)
        optimizer.update(model, grads)
        return loss, stats

    def evaluate() -> dict:
        if text_encoder is not None and card_ids_np is not None:
            model.refresh_card_cache(mx.array(card_ids_np))
        sums, n = np.zeros(4), 0
        for s_i in range(0, len(val_idx), 1024):
            group = val_idx[s_i : s_i + 1024]
            _, stats = distill_loss(model, collate(corpus, group), args.value_coef, 0.0)
            sums += np.array([s.item() for s in stats]) * len(group)
            n += len(group)
        return dict(zip(["ce", "value_mse", "agreement"], (sums[:3] / n).tolist()))

    def save(out: Path) -> None:
        out.mkdir(parents=True, exist_ok=True)
        model.save_weights(str(out / "weights.safetensors"))
        if card_ids_np is not None:
            np.save(out / "card_text_ids.npy", card_ids_np)
        if vectors_np is not None:
            np.save(out / CARD_VECTORS_FILE, vectors_np)
        cfg = {
            "model": "compact", "compact_version": COMPACT_VERSION, "zones": ZONES, "globals": GLOBAL_NUMBERS,
            "options": OPTION_NUMBERS, "card_numbers": CARD_NUMBERS, "kinds": KINDS,
            "cards": cards,
            "card_init": args.card_init,
            "d": args.d, "layers": args.layers, "heads": args.heads, "teacher": args.teacher, "data": args.data,
        }
        if text_meta is not None:
            cfg["text_encoder"] = text_meta
        if facts_np is not None:
            cfg["card_facts_dim"] = int(facts_np.shape[1])
        if vectors_meta is not None:
            cfg["card_vectors"] = vectors_meta
        (out / "config.json").write_text(json.dumps(cfg))

    def save_resume(i: int, order: np.ndarray, cursor: int) -> None:
        resume_dir.mkdir(parents=True, exist_ok=True)
        model.save_weights(str(resume_dir / "weights.safetensors"))
        mx.save_safetensors(str(resume_dir / "optimizer.safetensors"), dict(tree_flatten(optimizer.state)))
        np.save(resume_dir / "order.npy", order)
        (resume_dir / "state.json").write_text(json.dumps({
            "step": i, "cursor": cursor, "steps": steps, "rng": rng.bit_generator.state,
        }))

    if resumed is not None:
        print(f"resumed at step {start}/{steps}", flush=True)
    else:
        print("before training:", evaluate(), flush=True)

    stop = {"asked": False}

    def ask_stop(signum, frame) -> None:
        stop["asked"] = True

    signal.signal(signal.SIGTERM, ask_stop)
    signal.signal(signal.SIGINT, ask_stop)
    t0 = time.perf_counter()
    if order is None:
        order = rng.permutation(train_idx)
    for i in range(start, steps + 1):
        if cursor + args.batch > len(order):
            order, cursor = rng.permutation(train_idx), 0
        group = order[cursor : cursor + args.batch]
        cursor += args.batch
        loss, stats = step(collate(corpus, group, card_ids=card_ids_np, unknown=model.unknown))
        mx.eval(loss, stats)
        if i % 500 == 0:
            rate = (i - start + 1) * args.batch / (time.perf_counter() - t0)
            extra = f" facts {stats[3].item():.4f}" if args.card_facts_coef > 0 else ""
            print(f"step {i}/{steps} loss {loss.item():.4f} agree {stats[2].item():.3f}{extra} {rate:.0f} decisions/s", flush=True)
        if i % args.eval_every == 0:
            print("val", {**evaluate(), "step": i}, flush=True)
            save(Path(args.out) / f"step-{i:06d}")
        if stop["asked"] or i % args.resume_every == 0:
            save_resume(i, order, cursor)
            if stop["asked"]:
                print(f"stopped at step {i}/{steps}; run the same command again to resume", flush=True)
                return
    print("val", {**evaluate(), "step": steps}, flush=True)
    if args.value_refit:
        refit_value(model, corpus, train_idx, val_idx, args, card_ids_np)
    save(Path(args.out))
    print(f"saved {args.out}", flush=True)


def refit_value(model: "CompactScorer", corpus: "CompactCorpus", train_idx: np.ndarray, val_idx: np.ndarray, args,
                card_ids: np.ndarray | None) -> None:
    """Fits the "who is winning" head alone on the finished blocks, and keeps
    it at its best point on held-out games.

    Its target is the game's result, shared by every decision of a game, so
    the longer it trains the more it learns to tell the training games apart
    rather than to read a position; held-out error is the only honest stop.
    The head is two small layers, so refitting it on frozen features is
    cheap, and it reads the blocks the policy finished with rather than ones
    from an earlier step."""
    if card_ids is not None:
        model.refresh_card_cache(mx.array(card_ids))
    rng = np.random.default_rng(1)
    val = rng.choice(val_idx, size=min(len(val_idx), 20000), replace=False)
    names = ("value", "value_out")
    model.freeze()
    for name in names:
        getattr(model, name).unfreeze()
    opt = optim.AdamW(learning_rate=args.value_refit_lr, weight_decay=0.01)

    def loss_fn(m, batch):
        _, values = m(batch)
        return ((values - batch["outcome"]) ** 2).mean()

    grad_fn = nn.value_and_grad(model, loss_fn)

    def held_out() -> float:
        total = 0.0
        for start in range(0, len(val), 1024):
            group = val[start : start + 1024]
            total += loss_fn(model, collate(corpus, group)).item() * len(group)
        return total / len(val)

    def head() -> list:
        return [(k, mx.array(v)) for k, v in tree_flatten({n: getattr(model, n).parameters() for n in names})]

    best, best_step, kept, stale = held_out(), 0, head(), 0
    print(f"value refit: held-out value_mse {best:.4f} at start", flush=True)
    for i in range(1, args.value_refit + 1):
        group = rng.choice(train_idx, size=args.batch, replace=False)
        loss, grads = grad_fn(model, collate(corpus, group, card_ids=None, unknown=model.unknown))
        opt.update(model, grads)
        mx.eval(model.parameters(), opt.state)
        if i % 250 == 0:
            mse = held_out()
            if mse < best - 1e-4:
                best, best_step, kept, stale = mse, i, head(), 0
            else:
                stale += 1
            print(f"value refit: step {i} held-out value_mse {mse:.4f} (best {best:.4f} at step {best_step})", flush=True)
            if stale >= 3:
                break
    model.load_weights(kept, strict=False)
    model.unfreeze()
    mx.eval(model.parameters())
    print(f"value refit: kept step {best_step}, held-out value_mse {best:.4f}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("train", help="distil a teacher's recorded games (sys1.distill --compact)")
    t.add_argument("data")
    t.add_argument("--out", required=True)
    t.add_argument("--teacher", help="a text-scorer checkpoint whose card vectors start the card table")
    t.add_argument("--card-init", help="a compact checkpoint whose card table starts this one's")
    t.add_argument("--init-weights", help="warm-start non-card weights from a compact checkpoint")
    t.add_argument("--text-encoder", action="store_true", help="use CardTextEncoder instead of a per-card ID table")
    t.add_argument("--text-layers", type=int, default=2)
    t.add_argument("--text-heads", type=int, default=4)
    t.add_argument("--text-max-len", type=int, default=112)
    t.add_argument("--card-facts-coef", type=float, default=0.0)
    t.add_argument("--card-vectors", help="frozen per-card vectors (sys1.card_vectors), read through a trained projection")
    t.add_argument("--card-vectors-fit", help="a checkpoint whose card table the projection starts fitted to")
    t.add_argument("--value-detach", action=argparse.BooleanOptionalAction, default=True,
                   help="keep the value loss off the shared blocks (default on)")
    t.add_argument("--value-refit", type=int, default=3000,
                   help="steps of a final value-head-only fit, kept at its best held-out point (0: none)")
    t.add_argument("--value-refit-lr", type=float, default=1e-4)
    t.add_argument("--compute", choices=("bfloat16", "float32"), default="bfloat16")
    t.add_argument("--d", type=int, default=256)
    t.add_argument("--layers", type=int, default=4)
    t.add_argument("--heads", type=int, default=8)
    t.add_argument("--epochs", type=float, default=3.0)
    t.add_argument("--batch", type=int, default=512)
    t.add_argument("--lr", type=float, default=3e-4)
    t.add_argument("--warmup", type=int, default=500)
    t.add_argument("--value-coef", type=float, default=0.5)
    t.add_argument("--val-games", type=int, default=600)
    t.add_argument("--eval-every", type=int, default=5000)
    t.add_argument("--resume-every", type=int, default=1000, help="steps between resume checkpoints in <out>/resume")
    args = parser.parse_args()
    if args.cmd == "train":
        train(args)


if __name__ == "__main__":
    main()
