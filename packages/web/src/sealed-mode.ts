import {
  openPacks,
  requireSealedExpansion,
  sealedExpansion,
  sealedPoolIsBuildable,
  DEFAULT_SEALED_EXPANSION,
  SEALED_EXPANSIONS,
  SEALED_PACK_COUNT,
  type SealedPool,
} from "@one-piece-sim/decks";

const PACK_COUNT_ESCALATION: readonly number[] = [
  SEALED_PACK_COUNT,
  8,
  10,
  14,
  20,
  28,
  40,
];

export interface OpenedSealedPool {
  readonly pool: SealedPool;
  readonly packsOpened: number;
}

export function openSealedPool(
  seed: string,
  expansion: string = DEFAULT_SEALED_EXPANSION,
): OpenedSealedPool {
  let attempt: OpenedSealedPool | undefined;
  for (const packCount of PACK_COUNT_ESCALATION) {
    const pool = openPacks(seed, packCount, expansion);
    attempt = { pool, packsOpened: packCount };
    if (sealedPoolIsBuildable(pool).buildable) return attempt;
  }
  return attempt!;
}

export function poolFromDeckList(
  cards: Readonly<Record<string, number>>,
  expansion: string = DEFAULT_SEALED_EXPANSION,
): SealedPool {
  const flattened = Object.entries(cards).flatMap(([cardNumber, quantity]) =>
    Array<string>(quantity).fill(cardNumber),
  );
  return {
    seed: "imported",
    expansion: requireSealedExpansion(expansion).code,
    packCount: 0,
    packs: [],
    cards: flattened,
  };
}

export function expansionOfDeckList(
  cards: Readonly<Record<string, number>>,
): string {
  const counts = new Map<string, number>();
  for (const [cardNumber, quantity] of Object.entries(cards)) {
    const code = cardNumber.slice(0, cardNumber.indexOf("-"));
    if (!sealedExpansion(code)) continue;
    counts.set(code, (counts.get(code) ?? 0) + quantity);
  }
  let best = DEFAULT_SEALED_EXPANSION;
  let bestCount = 0;
  for (const { code } of SEALED_EXPANSIONS) {
    const count = counts.get(code) ?? 0;
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  }
  return best;
}
