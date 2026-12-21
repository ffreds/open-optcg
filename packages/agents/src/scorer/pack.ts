import type { Tensor } from "./model.js";
import { COMPACT_VERSION, V1_ZONES } from "./compact.js";
import { CompactModel, type CompactConfig } from "./compact-model.js";

function float16(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 0x1f;
  const fraction = bits & 0x3ff;
  if (exponent === 0) return sign * 2 ** -14 * (fraction / 1024);
  if (exponent === 31) return fraction ? NaN : sign * Infinity;
  return sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
}

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeTensors(
  data: string,
  entries: Record<string, { offset: number; shape: number[] }>,
): Map<string, Tensor> {
  const bytes = decodeBase64(data);
  const halves = new Uint16Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 2,
  );
  const table = new Float32Array(65536);
  for (let bits = 0; bits < 65536; bits += 1) table[bits] = float16(bits);
  const tensors = new Map<string, Tensor>();
  for (const [name, { offset, shape }] of Object.entries(entries)) {
    const size = shape.reduce((product, n) => product * n, 1);
    const values = new Float32Array(size);
    for (let i = 0; i < size; i += 1) values[i] = table[halves[offset + i]!]!;
    tensors.set(name, { data: values, shape });
  }
  return tensors;
}

export interface CompactPack {
  kind: "compact";
  version: number;
  compactVersion: number;
  source: string;
  trainedOnPrintedText?: boolean;
  config: CompactConfig;
  cards: string[];
  tensors: Record<string, { offset: number; shape: number[] }>;
  data: string;
}

export function isCompactPack(pack: unknown): pack is CompactPack {
  return (
    typeof pack === "object" &&
    pack !== null &&
    "kind" in pack &&
    pack.kind === "compact"
  );
}

export interface CompactAdapter {
  kind: "compact-adapter";
  version: number;
  deck: { id: string; leader: string; cards: Record<string, number> };
  scope?: "list";
  base: string;
  source: string;
  trainedOnPrintedText?: boolean;
  rank: number;
  cardRows?: string[];
  tensors: Record<string, { offset: number; shape: number[] }>;
  data: string;
}

function sharedCards(
  left: Record<string, number>,
  right: Record<string, number>,
): number {
  let shared = 0;
  for (const [card, count] of Object.entries(left))
    shared += Math.min(count, right[card] ?? 0);
  return shared;
}

function listSize(cards: Record<string, number>): number {
  let size = 0;
  for (const count of Object.values(cards)) size += count;
  return size;
}

export function adapterFor(
  adapters: readonly CompactAdapter[],
  deck: { leader: string; cards: Record<string, number> },
): CompactAdapter | undefined {
  let best: CompactAdapter | undefined;
  let bestShared = -1;
  for (const adapter of adapters) {
    if (adapter.deck.leader !== deck.leader) continue;
    const shared = sharedCards(adapter.deck.cards, deck.cards);
    if (
      adapter.scope === "list" &&
      (shared !== listSize(adapter.deck.cards) ||
        shared !== listSize(deck.cards))
    )
      continue;
    if (shared > bestShared) [best, bestShared] = [adapter, shared];
  }
  return best;
}

function applyAdapter(
  tensors: Map<string, Tensor>,
  adapter: CompactAdapter,
  cards: readonly string[],
): void {
  const factors = decodeTensors(adapter.data, adapter.tensors);
  if (adapter.cardRows?.length) {
    const rows = factors.get("card.rows");
    const table = tensors.get("card.weight");
    if (!rows || !table) throw new Error("ADAPTER_TENSOR_MISSING: card.rows");
    const d = table.shape[1]!;
    if (rows.shape[0] !== adapter.cardRows.length || rows.shape[1] !== d)
      throw new Error("ADAPTER_SHAPE_MISMATCH: card.rows");
    const out = new Float32Array(table.data);
    adapter.cardRows.forEach((card, i) => {
      const at = cards.indexOf(card);
      if (at < 0) throw new Error(`ADAPTER_UNKNOWN_CARD: ${card}`);
      out.set(rows.data.subarray(i * d, (i + 1) * d), at * d);
    });
    tensors.set("card.weight", { data: out, shape: table.shape });
  }
  for (const [name, a] of factors) {
    if (!name.endsWith(".a")) continue;
    const layer = name.slice(0, -2);
    const b = factors.get(`${layer}.b`);
    const w = tensors.get(`${layer}.w`);
    if (!b || !w) throw new Error(`ADAPTER_TENSOR_MISSING: ${layer}`);
    const [inputs, rank] = a.shape as [number, number];
    const outputs = b.shape[1]!;
    if (w.shape[0] !== inputs || w.shape[1] !== outputs || b.shape[0] !== rank)
      throw new Error(`ADAPTER_SHAPE_MISMATCH: ${layer}`);
    const out = new Float32Array(w.data);
    for (let i = 0; i < inputs; i += 1)
      for (let k = 0; k < rank; k += 1) {
        const scale = a.data[i * rank + k]!;
        const row = i * outputs;
        const from = k * outputs;
        for (let j = 0; j < outputs; j += 1)
          out[row + j]! += scale * b.data[from + j]!;
      }
    tensors.set(`${layer}.w`, { data: out, shape: w.shape });
  }
}

export function loadCompact(
  pack: CompactPack,
  adapter?: CompactAdapter,
): CompactModel {
  if (pack.version !== 1) throw new Error("COMPACT_PACK_VERSION");
  // Older compactVersions are accepted because new versions only append fields, which older models drop via #known.
  if (
    !Number.isInteger(pack.compactVersion) ||
    pack.compactVersion < 1 ||
    pack.compactVersion > COMPACT_VERSION
  )
    throw new Error(
      `COMPACT_ENCODING_MISMATCH: the model reads compact version ${pack.compactVersion}, this build writes ${COMPACT_VERSION}`,
    );
  const tensors = decodeTensors(pack.data, pack.tensors);
  if (adapter) {
    if (adapter.version !== 1) throw new Error("COMPACT_ADAPTER_VERSION");
    if (adapter.base !== pack.source)
      throw new Error(
        `ADAPTER_BASE_MISMATCH: the ${adapter.deck.id} adapter was trained over ${adapter.base}, not ${pack.source}`,
      );
    applyAdapter(tensors, adapter, pack.cards);
  }
  return new CompactModel(
    pack.config,
    tensors,
    pack.cards,
    pack.compactVersion === 1 ? V1_ZONES : undefined,
  );
}
