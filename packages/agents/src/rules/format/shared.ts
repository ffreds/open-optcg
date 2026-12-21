import { type HandCard, type Tactics } from "../tactics.js";
import type { GameObservation } from "@one-piece-sim/protocol";

export const BOTH_BOARDS_BOTTOM_CARDS: ReadonlySet<string> = new Set([
  "OP06-058",
]);

export const BLOCKER_WORTH_IN_THOUSANDS = 4;

export type BoardCard = GameObservation["self"]["board"][number];

export function blockStillAvailable(card: BoardCard, turn: number): boolean {
  if (!card.blocker || card.rested) return false;
  return (card.cannotRestUntilTurn ?? -1) < turn + 1;
}

export function worthInHand(card: HandCard): number {
  return (
    card.facts.power / 1000 +
    (card.facts.keywords.includes("Blocker") ? BLOCKER_WORTH_IN_THOUSANDS : 0)
  );
}

export function isWorthRemoving(
  card: GameObservation["opponent"]["board"][number],
  t: Tactics,
): boolean {
  if (!card.rested) return false;
  if (!(card.blocker || card.cost >= 4)) return false;
  if ((card.cannotRefreshUntilTurn ?? -1) >= t.turn + 1) return false;
  return !t.koRefundsDefender(card.instanceId);
}
