import {
  autoBuildSealedDeckGrape,
  playablePoolCards,
  SEALED_DECK_SIZE,
  type RankedSealedCandidate,
  type SealedDeck,
  type SealedPool,
} from "./sealed.js";
import { OP18_CARD_VALUES } from "./sealed-values-op18.js";

export const SEALED_CARD_VALUES: Readonly<
  Record<string, Readonly<Record<string, number>>>
> = {
  OP18: OP18_CARD_VALUES,
};

export function hasSealedCardValues(expansion: string): boolean {
  return expansion in SEALED_CARD_VALUES;
}

export function rankSealedPoolCandidatesValue(
  pool: SealedPool,
): RankedSealedCandidate[] {
  const values = SEALED_CARD_VALUES[pool.expansion] ?? {};
  const candidates: RankedSealedCandidate[] = [];
  for (const [cardNumber, count] of playablePoolCards(pool))
    for (let copy = 0; copy < count; copy += 1)
      candidates.push({ cardNumber, score: -(values[cardNumber] ?? 0) });
  return candidates.sort(
    (left, right) =>
      left.score - right.score ||
      left.cardNumber.localeCompare(right.cardNumber),
  );
}

export function autoBuildSealedDeckBest(pool: SealedPool): SealedDeck {
  if (!hasSealedCardValues(pool.expansion))
    return autoBuildSealedDeckGrape(pool);
  const cards: Record<string, number> = {};
  for (const candidate of rankSealedPoolCandidatesValue(pool).slice(
    0,
    SEALED_DECK_SIZE,
  ))
    cards[candidate.cardNumber] = (cards[candidate.cardNumber] ?? 0) + 1;
  return { cards };
}
