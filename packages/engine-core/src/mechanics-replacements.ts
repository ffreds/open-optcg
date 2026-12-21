// Kept separate from removal.ts to avoid a circular dependency with mechanics.ts (which imports knockOut from removal.ts).
import { cards, type CardDatabase } from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import {
  eligibleReplacements,
  selectCards,
  type CardSelector,
  type RemovalCause,
} from "./mechanics.js";
import type { BoardCard, GameState } from "./model.js";
import { type ReplacementOption } from "./removal.js";
import { isRemovalImmune } from "./static-abilities.js";

export function replacementProtector(
  state: GameState,
  playerId: PlayerId,
  protectorId: string,
): BoardCard | undefined {
  if (protectorId === `${playerId}-leader`) {
    return {
      instanceId: protectorId,
      cardNumber: state.players[playerId].leaderCardNumber,
    } as BoardCard;
  }
  // Expiry is not re-checked here because the offer used the live list and a turn cannot end before the answer.
  const installed = `${playerId}-installed-`;
  if (protectorId.startsWith(installed)) {
    const cardNumber = protectorId.slice(installed.length);
    return (state.players[playerId].installedReplacements ?? []).some(
      (entry) => entry.cardNumber === cardNumber,
    )
      ? ({ instanceId: protectorId, cardNumber } as BoardCard)
      : undefined;
  }
  return state.players[playerId].board.find(
    (card) => card.instanceId === protectorId,
  );
}

export function replacementHandPayers(
  state: GameState,
  playerId: PlayerId,
  protector: BoardCard,
  match: Omit<CardSelector, "player" | "zone"> | undefined,
  db: CardDatabase = cards,
): readonly { instanceId: string }[] {
  return selectCards(
    state,
    { sourcePlayerId: playerId, source: protector },
    { ...(match ?? {}), player: "self", zone: "hand" },
    {},
    db,
  );
}

export function registeredReplacementOptions(
  state: GameState,
  sourcePlayerId: PlayerId,
  targetPlayerId: PlayerId,
  target: BoardCard,
  optionPrefix: string,
  db: CardDatabase = cards,
  cause: RemovalCause = "effect",
): ReplacementOption[] {
  if (
    isRemovalImmune(
      state,
      targetPlayerId,
      target,
      sourcePlayerId,
      undefined,
      db,
    )
  )
    return [];
  const targetName = db.require(target.cardNumber).name;
  return eligibleReplacements(
    state,
    sourcePlayerId,
    targetPlayerId,
    target,
    db,
    cause,
  ).map(({ protector, entry }) => ({
    optionId: `mechanic:${optionPrefix}:${protector.instanceId}`,
    summary: `${entry.label} to save ${targetName}`,
    ...(entry.mandatory ? { mandatory: true as const } : {}),
  }));
}
