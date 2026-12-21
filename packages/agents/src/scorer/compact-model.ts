import {
  BOARD_FIELD_COLUMNS,
  CARD_NUMBERS,
  KIND_FACE_DOWN,
  KIND_MODE,
  KIND_OTHER,
  POOLED_ZONES,
  SICK_COLUMN,
  STAGE_COLUMNS,
  V4_OPTION_NUMBERS,
  V5_CARD_NUMBERS,
  V8_CARD_NUMBERS,
  ZONES,
  type CompactDecision,
} from "./compact.js";
import { CpuMatmul, type Tensor } from "./model.js";

export interface CompactConfig {
  d: number;
  layers: number;
  heads: number;
  cards: number;
  leaderAdaln?: boolean;
}

const CARD_INDEX = 2;
const OPTION_INDEX = 5;
const OPTION_ROW_COLUMN = 22;
const LAYER_NORM_EPS = 1e-5;
const BOARD_ZONES: readonly number[] = [
  ZONES.indexOf("my-board"),
  ZONES.indexOf("op-board"),
];
const STAGE_ZONES: readonly number[] = [
  ZONES.indexOf("my-stage"),
  ZONES.indexOf("op-stage"),
];

export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-x * x);
  return sign * y;
}

function geluInPlace(x: Float32Array): Float32Array {
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i]!;
    x[i] = 0.5 * v * (1 + erf(v / Math.SQRT2));
  }
  return x;
}

const halfBuffer = new DataView(new ArrayBuffer(4));

// Matches training corpus float16 input quantization so inference sees identical values.
export function roundHalf(x: number): number {
  if (!Number.isFinite(x) || x === 0) return x;
  halfBuffer.setFloat32(0, x);
  const bits = halfBuffer.getUint32(0);
  const sign = bits >>> 31;
  const exponent = ((bits >>> 23) & 0xff) - 127 + 15;
  let mantissa = bits & 0x7fffff;
  if (exponent >= 31) return sign ? -65504 : 65504;
  if (exponent <= 0) {
    const step = 2 ** -24;
    return Math.round(x / step) * step;
  }
  const dropped = mantissa & 0x1fff;
  mantissa >>>= 13;
  if (dropped > 0x1000 || (dropped === 0x1000 && mantissa & 1)) mantissa += 1;
  const value = (1 + mantissa / 1024) * 2 ** (exponent - 15);
  return sign ? -value : value;
}

export interface CompactScore {
  probs: number[];
  value: number;
}

export type CompactOp = { linear: string } | "gelu";

export type CompactRequest =
  | { x: Float32Array; rows: number; ops: CompactOp[] }
  | {
      blocks: true;
      x: Float32Array;
      spans: Int32Array;
      adaln?: Float32Array[];
      decisions?: Int32Array;
    };

export type CompactRunner = (
  stage: CompactRequest[],
) => Float32Array[] | Promise<Float32Array[]>;

const mlpOps = (name: string): CompactOp[] => [
  { linear: `${name}.layers.0` },
  "gelu",
  { linear: `${name}.layers.2` },
];

export class CompactModel {
  readonly config: CompactConfig;
  readonly #tensors: Map<string, Tensor>;
  readonly #rows: Map<string, number>;
  readonly #cpu = new CpuMatmul();

  readonly #zones: number;

  readonly #v1: boolean;

  readonly #globals: number;

  readonly #options: number;

  readonly #cardNumbers: number;

  readonly #leaderAdaln: boolean;

  constructor(
    config: CompactConfig,
    tensors: Map<string, Tensor>,
    cards: string[],
    zones?: number,
  ) {
    this.config = config;
    this.#tensors = tensors;
    this.#rows = new Map(cards.map((number, row) => [number, row]));
    this.#zones = zones ?? this.#t("zone.weight").shape[0]!;
    this.#v1 = zones !== undefined;
    this.#globals = this.#t("glob.layers.0.w").shape[0]!;
    this.#options = this.#t("option_num.layers.0.w").shape[0]!;
    this.#cardNumbers = this.#t("card_num.layers.0.w").shape[0]!;
    this.#leaderAdaln =
      (config.leaderAdaln ?? false) || this.#tensors.has("blocks.0.adaln.w");
  }

  get rows(): Map<string, number> {
    return this.#rows;
  }

  tensor(name: string): Tensor {
    return this.#t(name);
  }

  #t(name: string): Tensor {
    const tensor = this.#tensors.get(name);
    if (!tensor) throw new Error(`COMPACT_TENSOR_MISSING: ${name}`);
    return tensor;
  }

  #linear(name: string, x: Float32Array, rows: number): Float32Array {
    return this.#cpu.matmul(
      x,
      rows,
      name,
      this.#t(`${name}.w`),
      this.#t(`${name}.b`).data,
    );
  }

  #layerNorm(name: string, x: Float32Array, rows: number): Float32Array {
    const d = this.config.d;
    const gain = this.#t(`${name}.weight`).data;
    const bias = this.#t(`${name}.bias`).data;
    const out = new Float32Array(x.length);
    for (let r = 0; r < rows; r += 1) {
      const o = r * d;
      let mean = 0;
      for (let i = 0; i < d; i += 1) mean += x[o + i]!;
      mean /= d;
      let variance = 0;
      for (let i = 0; i < d; i += 1) variance += (x[o + i]! - mean) ** 2;
      const scale = 1 / Math.sqrt(variance / d + LAYER_NORM_EPS);
      for (let i = 0; i < d; i += 1)
        out[o + i] = (x[o + i]! - mean) * scale * gain[i]! + bias[i]!;
    }
    return out;
  }

  #embed(name: string, row: number, into: Float32Array, offset: number): void {
    const { data, shape } = this.#t(`${name}.weight`);
    const d = shape[1]!;
    for (let i = 0; i < d; i += 1) into[offset + i]! += data[row * d + i]!;
  }

  #cardRow(row: number): number {
    return row < 0 ? this.config.cards : row;
  }

  score(input: CompactDecision): CompactScore {
    const pass = this.#forward([input]);
    let step = pass.next();
    while (!step.done) step = pass.next(this.runOnCpu(step.value));
    return step.value[0]!;
  }

  async scoreMany(
    inputs: readonly CompactDecision[],
    run: CompactRunner,
  ): Promise<CompactScore[]> {
    const pass = this.#forward(inputs);
    let step = pass.next();
    while (!step.done) step = pass.next(await run(step.value));
    return step.value;
  }

  runOnCpu(stage: CompactRequest[]): Float32Array[] {
    const d = this.config.d;
    return stage.map((request) => {
      if ("blocks" in request) {
        const { x, spans, adaln } = request;
        const out = new Float32Array(x.length);
        let b = 0;
        for (let t = 0; t < spans.length / 2; b += 1) {
          const [start, end] = [spans[t * 2]!, spans[t * 2 + 1]!];
          const rowMod = adaln?.map((layerMod) =>
            layerMod.subarray(b * 4 * d, (b + 1) * 4 * d),
          );
          out.set(
            this.blocks(x.subarray(start * d, end * d), end - start, rowMod),
            start * d,
          );
          t = end;
        }
        return out;
      }
      let x = request.x;
      for (const op of request.ops)
        x =
          op === "gelu"
            ? geluInPlace(new Float32Array(x))
            : this.#linear(op.linear, x, request.rows);
      return x;
    });
  }

  #known(input: CompactDecision): CompactDecision {
    if (this.#cardNumbers < V8_CARD_NUMBERS)
      input = {
        ...input,
        cards: input.cards.map((row) =>
          BOARD_ZONES.includes(row[1]!) && row[CARD_INDEX + SICK_COLUMN] === 0
            ? row.map((v, i) =>
                BOARD_FIELD_COLUMNS.includes(i - CARD_INDEX) ? 0 : v,
              )
            : row,
        ),
      };
    if (this.#options <= V4_OPTION_NUMBERS)
      input = {
        ...input,
        options: input.options.map((row) => {
          if (row[1] === KIND_MODE)
            return row.map((v, i) => (i === 2 ? -1 : v));
          if (row[1] === KIND_FACE_DOWN)
            return row.map((v, i) =>
              i === 1
                ? KIND_OTHER
                : i === OPTION_INDEX + 21 || i === OPTION_INDEX + 23
                  ? 0
                  : v,
            );
          return row;
        }),
      };
    const cardWidth = CARD_INDEX + this.#cardNumbers;
    if (
      this.#cardNumbers < CARD_NUMBERS ||
      input.cards.some((row) => row.length !== cardWidth)
    ) {
      const stage = this.#cardNumbers < V5_CARD_NUMBERS;
      input = {
        ...input,
        cards: input.cards.map((row) => {
          const sized =
            row.length >= cardWidth
              ? row.slice(0, cardWidth)
              : [...row, ...new Array<number>(cardWidth - row.length).fill(0)];
          return stage && STAGE_ZONES.includes(row[1]!)
            ? sized.map((v, i) =>
                STAGE_COLUMNS.includes(i - CARD_INDEX) ? 0 : v,
              )
            : sized;
        }),
      };
    }
    if (input.global.length !== this.#globals)
      input = {
        ...input,
        global:
          input.global.length >= this.#globals
            ? input.global.slice(0, this.#globals)
            : [
                ...input.global,
                ...new Array<number>(this.#globals - input.global.length).fill(
                  0,
                ),
              ],
      };
    const optionRow = OPTION_INDEX + this.#options;
    if (input.options.some((row) => row.length !== optionRow))
      input = {
        ...input,
        options: input.options.map((row) =>
          row.length >= optionRow
            ? row.slice(0, optionRow)
            : [...row, ...new Array<number>(optionRow - row.length).fill(0)],
        ),
      };
    const zones = this.#zones;
    if (input.cards.some((row) => row[1]! >= zones))
      input = { ...input, cards: input.cards.filter((row) => row[1]! < zones) };
    if (!this.#v1) return input;
    return {
      ...input,
      options: input.options.map((row) =>
        row[OPTION_INDEX + OPTION_ROW_COLUMN]! < 0
          ? row.map((v, i) => (i === OPTION_INDEX + OPTION_ROW_COLUMN ? 0 : v))
          : row,
      ),
    };
  }

  *#forward(
    inputs: readonly CompactDecision[],
  ): Generator<CompactRequest[], CompactScore[], Float32Array[]> {
    const d = this.config.d;
    const decisions = inputs.map((input) => this.#known(input));
    const B = decisions.length;
    const cardStart: number[] = [];
    const optionStart: number[] = [];
    let C = 0;
    let K = 0;
    for (const decision of decisions) {
      cardStart.push(C);
      optionStart.push(K);
      C += decision.cards.length;
      K += decision.options.length;
    }

    const sample = decisions.find((decision) => decision.cards.length > 0);
    const cardWidth = (sample?.cards[0]?.length ?? CARD_INDEX) - CARD_INDEX;
    const optionWidth = decisions[0]!.options[0]!.length - OPTION_INDEX;
    const cardNumbers = new Float32Array(C * cardWidth);
    const optionNumbers = new Float32Array(K * optionWidth);
    const globalWidth = decisions[0]!.global.length;
    const globals = new Float32Array(B * globalWidth);
    decisions.forEach((decision, b) => {
      decision.cards.forEach((row, c) => {
        const o = (cardStart[b]! + c) * cardWidth;
        for (let i = 0; i < cardWidth; i += 1)
          cardNumbers[o + i] = roundHalf(row[CARD_INDEX + i]!);
      });
      decision.options.forEach((row, k) => {
        const o = (optionStart[b]! + k) * optionWidth;
        for (let i = 0; i < optionWidth; i += 1)
          optionNumbers[o + i] =
            i === OPTION_ROW_COLUMN ? 0 : roundHalf(row[OPTION_INDEX + i]!);
      });
      decision.global.forEach((v, i) => {
        globals[b * globalWidth + i] = roundHalf(v);
      });
    });
    const first: CompactRequest[] = [
      { x: optionNumbers, rows: K, ops: mlpOps("option_num") },
      { x: globals, rows: B, ops: mlpOps("glob") },
    ];
    if (C > 0) first.push({ x: cardNumbers, rows: C, ops: mlpOps("card_num") });
    const [options, glob, projected] = yield first;
    const cards = projected ?? new Float32Array(0);
    decisions.forEach((decision, b) => {
      decision.cards.forEach((row, c) => {
        const o = (cardStart[b]! + c) * d;
        this.#embed("card", this.#cardRow(row[0]!), cards, o);
        this.#embed("zone", Math.max(row[1]!, 0), cards, o);
      });
    });

    const pointed = (column: number) => {
      const gathered = new Float32Array(K * d);
      decisions.forEach((decision, b) => {
        decision.options.forEach((row, k) => {
          const ptr = row[column]!;
          if (ptr < 0) return;
          const from = (cardStart[b]! + ptr) * d;
          gathered.set(
            cards.subarray(from, from + d),
            (optionStart[b]! + k) * d,
          );
        });
      });
      return gathered;
    };
    const named = (rowOf: (row: number[]) => number) => {
      const table = new Float32Array(K * d);
      decisions.forEach((decision, b) => {
        decision.options.forEach((row, k) => {
          this.#embed(
            "card",
            this.#cardRow(rowOf(row)),
            table,
            (optionStart[b]! + k) * d,
          );
        });
      });
      return table;
    };
    // Pooled zones leave the sequence; they must have no pointers to them and come after pointer targets.
    const pooled = this.#tensors.has("pool.w");
    const pools: Array<{ decision: number; row: number }> = [];
    const sums: number[] = [];
    decisions.forEach((decision, b) => {
      for (const zone of pooled ? POOLED_ZONES : []) {
        const sum = new Float32Array(d);
        let members = 0;
        decision.cards.forEach((row, c) => {
          if (row[1] !== zone) return;
          members += 1;
          const o = (cardStart[b]! + c) * d;
          for (let i = 0; i < d; i += 1) sum[i]! += cards[o + i]!;
        });
        if (members === 0) continue;
        pools.push({ decision: b, row: pools.length });
        sums.push(...sum);
      }
    });
    const second: CompactRequest[] = [
      { x: pointed(2), rows: K, ops: [{ linear: "ptr1" }] },
      { x: pointed(3), rows: K, ops: [{ linear: "ptr2" }] },
      { x: named((row) => row[4]!), rows: K, ops: [{ linear: "option_card" }] },
      {
        x: named((row) => row[OPTION_INDEX + OPTION_ROW_COLUMN]!),
        rows: K,
        ops: [{ linear: "searched_card" }],
      },
    ];
    if (pools.length > 0)
      second.push({
        x: Float32Array.from(sums),
        rows: pools.length,
        ops: [{ linear: "pool" }],
      });
    const adalnOffset = second.length;
    if (this.#leaderAdaln) {
      const leader = new Float32Array(B * d);
      decisions.forEach((decision, b) => {
        decision.cards.forEach((row) => {
          if (row[1] === 0)
            this.#embed("card", this.#cardRow(row[0]!), leader, b * d);
        });
      });
      for (let l = 0; l < this.config.layers; l += 1) {
        second.push({
          x: leader,
          rows: B,
          ops: [{ linear: `blocks.${l}.adaln` }],
        });
      }
    }
    const secondOut = yield second;
    const [p1, p2, optionCard, searched] = secondOut;
    const poolOut = pools.length > 0 ? secondOut[4] : undefined;
    const adalnOut = this.#leaderAdaln
      ? secondOut.slice(adalnOffset)
      : undefined;

    const length: number[] = [];
    const before: number[] = [];
    decisions.forEach((decision, b) => {
      const kept = pooled
        ? decision.cards.filter((row) => !POOLED_ZONES.includes(row[1]!)).length
        : decision.cards.length;
      const own = pools.filter((pool) => pool.decision === b).length;
      before.push(1 + kept + own);
      length.push(1 + kept + own + decision.options.length);
    });
    const total = length.reduce((a, b) => a + b, 0);
    const x = new Float32Array(total * d);
    const spans = new Int32Array(total * 2);
    const decisionOfToken = this.#leaderAdaln
      ? new Int32Array(total)
      : undefined;
    const tokenStart: number[] = [];
    let at = 0;
    decisions.forEach((decision, b) => {
      tokenStart.push(at);
      for (let t = 0; t < length[b]!; t += 1) {
        spans[(at + t) * 2] = at;
        spans[(at + t) * 2 + 1] = at + length[b]!;
        if (decisionOfToken) decisionOfToken[at + t] = b;
      }
      let t = at;
      x.set(glob!.subarray(b * d, b * d + d), t * d);
      t += 1;
      decision.cards.forEach((row, c) => {
        if (pooled && POOLED_ZONES.includes(row[1]!)) return;
        const o = (cardStart[b]! + c) * d;
        x.set(cards.subarray(o, o + d), t * d);
        t += 1;
      });
      for (const pool of pools)
        if (pool.decision === b) {
          x.set(poolOut!.subarray(pool.row * d, pool.row * d + d), t * d);
          t += 1;
        }
      decision.options.forEach((row, k) => {
        const from = (optionStart[b]! + k) * d;
        const to = t * d;
        this.#embed("type", Math.max(row[0]!, 0), x, to);
        this.#embed("kind", Math.max(row[1]!, 0), x, to);
        const hasCard = row[4]! >= 0;
        const hasSearched = row[OPTION_INDEX + OPTION_ROW_COLUMN]! >= 0;
        for (let i = 0; i < d; i += 1)
          x[to + i]! +=
            options![from + i]! +
            p1![from + i]! +
            p2![from + i]! +
            (hasCard ? optionCard![from + i]! : 0) +
            (hasSearched ? searched![from + i]! : 0);
        t += 1;
      });
      at += length[b]!;
    });
    const [encoded] = yield [
      {
        blocks: true,
        x,
        spans,
        ...(adalnOut && decisionOfToken
          ? { adaln: adalnOut, decisions: decisionOfToken }
          : {}),
      },
    ];

    const optionRows = new Float32Array(K * d);
    const globalRows = new Float32Array(B * d);
    decisions.forEach((decision, b) => {
      const s = tokenStart[b]!;
      globalRows.set(encoded!.subarray(s * d, s * d + d), b * d);
      const o = (s + before[b]!) * d;
      optionRows.set(
        encoded!.subarray(o, o + decision.options.length * d),
        optionStart[b]! * d,
      );
    });
    const [logits, values] = yield [
      {
        x: optionRows,
        rows: K,
        ops: [...mlpOps("policy"), { linear: "policy_out" }],
      },
      {
        x: globalRows,
        rows: B,
        ops: [...mlpOps("value"), { linear: "value_out" }],
      },
    ];
    return decisions.map((decision, b) => {
      const own = logits!.subarray(
        optionStart[b],
        optionStart[b]! + decision.options.length,
      );
      let max = -Infinity;
      for (const v of own) if (v > max) max = v;
      const exps = Array.from(own, (v) => Math.exp(v - max));
      const sum = exps.reduce((a, c) => a + c, 0);
      return { probs: exps.map((e) => e / sum), value: Math.tanh(values![b]!) };
    });
  }

  blocks(
    input: Float32Array,
    T: number,
    adaln?: readonly Float32Array[],
  ): Float32Array {
    const { d, heads, layers } = this.config;
    const x = new Float32Array(input);
    const hd = d / heads;
    const scale = 1 / Math.sqrt(hd);
    const modulate = (
      normed: Float32Array,
      mod: Float32Array | undefined,
      half: 0 | 1,
    ): Float32Array => {
      if (!mod) return normed;
      const base = half * 2 * d;
      for (let r = 0; r < T; r += 1) {
        const ro = r * d;
        for (let i = 0; i < d; i += 1) {
          normed[ro + i] =
            normed[ro + i]! * (1 + mod[base + d + i]!) + mod[base + i]!;
        }
      }
      return normed;
    };
    for (let l = 0; l < layers; l += 1) {
      const p = `blocks.${l}`;
      const mod = adaln?.[l];
      const qkv = this.#linear(
        `${p}.qkv`,
        modulate(this.#layerNorm(`${p}.norm1`, x, T), mod, 0),
        T,
      );
      const attended = new Float32Array(T * d);
      const weights = new Float32Array(T);
      for (let h = 0; h < heads; h += 1) {
        const qo = h * hd;
        const ko = d + h * hd;
        const vo = 2 * d + h * hd;
        for (let i = 0; i < T; i += 1) {
          let max = -Infinity;
          for (let j = 0; j < T; j += 1) {
            let dot = 0;
            for (let e = 0; e < hd; e += 1)
              dot += qkv[i * 3 * d + qo + e]! * qkv[j * 3 * d + ko + e]!;
            weights[j] = dot * scale;
            if (weights[j]! > max) max = weights[j]!;
          }
          let sum = 0;
          for (let j = 0; j < T; j += 1) {
            weights[j] = Math.exp(weights[j]! - max);
            sum += weights[j]!;
          }
          for (let j = 0; j < T; j += 1) {
            const w = weights[j]! / sum;
            for (let e = 0; e < hd; e += 1)
              attended[i * d + h * hd + e]! += w * qkv[j * 3 * d + vo + e]!;
          }
        }
      }
      const out = this.#linear(`${p}.out`, attended, T);
      for (let i = 0; i < x.length; i += 1) x[i]! += out[i]!;
      const ff = this.#linear(
        `${p}.ff.layers.2`,
        geluInPlace(
          this.#linear(
            `${p}.ff.layers.0`,
            modulate(this.#layerNorm(`${p}.norm2`, x, T), mod, 1),
            T,
          ),
        ),
        T,
      );
      for (let i = 0; i < x.length; i += 1) x[i]! += ff[i]!;
    }
    return this.#layerNorm("norm", x, T);
  }
}
