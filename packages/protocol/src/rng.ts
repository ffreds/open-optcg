import { sha256Bytes } from "./sha256.js";

// RngState is serialized in GameState and hashed into canonical state hashes; changing this algorithm breaks existing replays and traces.
export interface RngState {
  value: number;
}

export function seedRng(seed: string): RngState {
  const digest = sha256Bytes(seed);
  const value = new DataView(
    digest.buffer,
    digest.byteOffset,
    digest.byteLength,
  ).getUint32(0, true);
  return { value: value || 1 };
}

export function nextInt(
  state: RngState,
  maximum: number,
): { state: RngState; value: number } {
  let value = state.value >>> 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  const normalized = value >>> 0;
  return { state: { value: normalized }, value: normalized % maximum };
}

export function shuffle<T>(
  items: readonly T[],
  initialState: RngState,
): { items: T[]; state: RngState } {
  const shuffled = [...items];
  let state = initialState;
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const result = nextInt(state, index + 1);
    state = result.state;
    [shuffled[index], shuffled[result.value]] = [
      shuffled[result.value]!,
      shuffled[index]!,
    ];
  }
  return { items: shuffled, state };
}
