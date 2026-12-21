import {
  hasCardName,
  hasCardType,
  hasCardTypeIncluding,
} from "@one-piece-sim/cards";
import { storedBasePower } from "../base-power.js";
import { fieldDonCount } from "../don.js";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, GameState } from "../model.js";
import {
  type AbilityContext,
  baseEffectiveCost,
  costOf,
  leaderEffectsNegated,
  opponentOf,
  staticPower,
  trashEventCount,
} from "../static-abilities.js";

export function totalGivenDon(state: GameState, playerId: PlayerId): number {
  const player = state.players[playerId];
  return (
    player.leaderAttachedDon.length +
    player.board.reduce(
      (total, card) => total + (card.attachedDon?.length ?? 0),
      0,
    )
  );
}

export const attachedDon = (context: AbilityContext): number =>
  context.isLeader
    ? context.state.players[context.playerId].leaderAttachedDon.length
    : ((context.card as BoardCard).attachedDon?.length ?? 0);

export const leaderHasType = (context: AbilityContext, type: string): boolean =>
  hasCardType(context.state.players[context.playerId].leaderCardNumber, type);

// Duplicates currentPower to avoid a queries.ts cycle and omits static power layers so keyword predicates cannot recurse.
export const currentLeaderPower = (context: AbilityContext): number => {
  const player = context.state.players[context.playerId];
  const override = storedBasePower(player.leaderBasePowers, context.state.turn);
  const base =
    override ?? context.db.require(player.leaderCardNumber).power ?? 0;
  const modifiers = player.leaderPowerModifiers
    .filter((modifier) => modifier.expiresAtTurn >= context.state.turn)
    .reduce((total, modifier) => total + modifier.amount, 0);
  return base + modifiers + player.leaderAttachedDon.length * 1000;
};

// Folds static layers (safe here because Leader layers only read their own board) and counts DON!! only on that Leader's turn.
export const opposingLeaderPower = (context: AbilityContext): number =>
  leaderPowerWithLayers(context, opponentOf(context.playerId));

// Safe to fold static layers here because only hand-cost layers read this, and no Leader power layer reads hand cost.
export const ownLeaderPower = (context: AbilityContext): number =>
  leaderPowerWithLayers(context, context.playerId);

function leaderPowerWithLayers(
  context: AbilityContext,
  leaderPlayerId: PlayerId,
): number {
  const leaderPlayer = context.state.players[leaderPlayerId];
  const override = storedBasePower(
    leaderPlayer.leaderBasePowers,
    context.state.turn,
  );
  const printed =
    override ?? context.db.require(leaderPlayer.leaderCardNumber).power ?? 0;
  const modifiers = leaderPlayer.leaderPowerModifiers
    .filter((modifier) => modifier.expiresAtTurn >= context.state.turn)
    .reduce((total, modifier) => total + modifier.amount, 0);
  const don =
    context.state.turnPlayerId === leaderPlayerId
      ? leaderPlayer.leaderAttachedDon.length * 1000
      : 0;
  return (
    staticPower(
      context.state,
      leaderPlayerId,
      {
        instanceId: `${leaderPlayerId}-leader`,
        cardNumber: leaderPlayer.leaderCardNumber,
      },
      true,
      printed,
      context.db,
      override !== undefined,
    ) +
    modifiers +
    don
  );
}

export const isNamedOrSelf = (
  context: AbilityContext,
  name: string,
  self: string,
): boolean =>
  hasCardName(context.card.cardNumber, name) ||
  context.card.cardNumber === self;

export const always = (): boolean => true;

export const leaderMulticolored = (context: AbilityContext): boolean =>
  (
    context.db.require(context.state.players[context.playerId].leaderCardNumber)
      .colors ?? []
  ).length > 1;

export const turnPlayer = (context: AbilityContext): PlayerId =>
  context.state.turnPlayerId;

export const fieldDon = (context: AbilityContext): number =>
  fieldDonCount(context.state, context.playerId);

export const restedCharacters = (context: AbilityContext): number =>
  context.state.players[context.playerId].board.filter(
    (card) =>
      card.rested &&
      context.db.require(card.cardNumber).category === "character",
  ).length;

export const trashAtLeastCount = (
  context: AbilityContext,
  count: number,
): boolean => context.state.players[context.playerId].trash.length >= count;

export const lowLife = (context: AbilityContext, ceiling: number): boolean =>
  context.state.players[context.playerId].life.length <= ceiling;

// Uses printed cost (not costOf) so +cost layers gated on this cannot self-trigger or recurse through cost evaluation.
export const twoBaseCostFiveCharacters = (context: AbilityContext): boolean =>
  context.state.players[context.playerId].board.filter(
    (card) => (context.db.require(card.cardNumber).cost ?? 0) >= 5,
  ).length >= 2;

export const robinLeader = (context: AbilityContext): boolean => {
  const leader = context.state.players[context.playerId].leaderCardNumber;
  return hasCardName(leader, "Koala") || hasCardName(leader, "Monkey.D.Luffy");
};

// Counts all cost-2 Shirahoshi (callers check === 1): AbilityContext names the buffed card, not the aura source, so exclude-self fails.
export const shirahoshiCount = (context: AbilityContext): number =>
  context.state.players[context.playerId].board.filter(
    (card) =>
      hasCardName(card.cardNumber, "Shirahoshi") &&
      context.db.require(card.cardNumber).cost === 2,
  ).length;

export const anyCharacterWithCost = (
  context: AbilityContext,
  minimum: number,
): boolean =>
  (["p1", "p2"] as const).some((playerId) =>
    context.state.players[playerId].board.some(
      (card) => costOf(context.state, playerId, card, context.db) >= minimum,
    ),
  );

export const ownCharacterWithCost = (
  context: AbilityContext,
  minimum: number,
): boolean =>
  context.state.players[context.playerId].board.some(
    (card) =>
      costOf(context.state, context.playerId, card, context.db) >= minimum,
  );

export const restedCardCount = (context: AbilityContext): number => {
  const player = context.state.players[context.playerId];
  return (
    (player.leaderRested ? 1 : 0) +
    player.board.filter((card) => card.rested).length +
    (player.stage?.rested ? 1 : 0) +
    player.restedDon.length
  );
};

export const anyCharacterAtZeroCost = (context: AbilityContext): boolean =>
  (["p1", "p2"] as const).some((playerId) =>
    context.state.players[playerId].board.some(
      (card) => costOf(context.state, playerId, card, context.db) <= 0,
    ),
  );

export const handTrashedThisTurn = (context: AbilityContext): boolean =>
  context.state.handTrashedByEffectOnTurn?.[context.playerId] ===
  context.state.turn;

export const trashHasName = (context: AbilityContext, name: string): boolean =>
  context.state.players[context.playerId].trash.some((card) =>
    hasCardName(card.cardNumber, name),
  );

export const hawkArmed = (context: AbilityContext): boolean =>
  !context.isLeader &&
  attachedDon(context) >= 1 &&
  context.state.players[context.playerId].life.length <
    context.state.players[opponentOf(context.playerId)].life.length;

export const fullBaroqueTrash = (context: AbilityContext): boolean =>
  context.state.players[context.playerId].trash.length >= 7;

export const ELBAPH_COST = 12;

export const lucciSteps = (context: AbilityContext): number =>
  hasCardTypeIncluding(
    context.state.players[context.playerId].leaderCardNumber,
    "CP",
  )
    ? Math.floor(context.state.players[context.playerId].trash.length / 5)
    : 0;

export const trashEventCountOf = (context: AbilityContext): number =>
  trashEventCount(context.state, context.playerId, context.db);

// Includes Leader and Stage on field: Bandai Q&A (EB02-012 and EB02-033) rules a multi-name Leader satisfies [X] on field.
export function fieldHasName(context: AbilityContext, name: string): boolean {
  const player = context.state.players[context.playerId];
  return (
    hasCardName(player.leaderCardNumber, name) ||
    player.board.some((card) => hasCardName(card.cardNumber, name)) ||
    (player.stage !== null && hasCardName(player.stage.cardNumber, name))
  );
}

export function opponentCharacters(context: AbilityContext): number {
  return context.state.players[opponentOf(context.playerId)].board.filter(
    (card) => context.db.require(card.cardNumber).category === "character",
  ).length;
}

// Evaluated in the debuffed Character's context, so the aura controller's board is opponentOf(context.playerId).
export function celestialDragonsCourt(context: AbilityContext): boolean {
  if (context.isLeader) return false;
  if (context.db.require(context.card.cardNumber).category !== "character") {
    return false;
  }
  const sourceId = opponentOf(context.playerId);
  if (turnPlayer(context) !== sourceId) return false;
  const board = context.state.players[sourceId].board;
  return (
    board.length > 0 &&
    board.every((card) => hasCardType(card.cardNumber, "Celestial Dragons"))
  );
}

export function buggyCostBandBan(
  context: AbilityContext,
  buggyOwner: PlayerId,
): boolean {
  if (context.isLeader) return false;
  if (context.db.require(context.card.cardNumber).category !== "character") {
    return false;
  }
  if (
    !hasCardName(context.state.players[buggyOwner].leaderCardNumber, "Buggy")
  ) {
    return false;
  }
  const cost = costOf(
    context.state,
    context.playerId,
    context.card,
    context.db,
  );
  return cost === 3 || cost === 4;
}

export function birdcageHolds(
  context: AbilityContext,
  stageOwner: PlayerId,
): boolean {
  if (context.isLeader) return false;
  if (context.db.require(context.card.cardNumber).category !== "character") {
    return false;
  }
  if (
    !hasCardName(
      context.state.players[stageOwner].leaderCardNumber,
      "Donquixote Doflamingo",
    )
  ) {
    return false;
  }
  return costOf(context.state, context.playerId, context.card, context.db) <= 5;
}

// Recurses into costOf; cost evaluation must never consult saboAura or they will infinitely recurse.
export function saboAura(context: AbilityContext): boolean {
  const player = context.state.players[context.playerId];
  return (
    player.leaderCardNumber === "OP13-004" &&
    !leaderEffectsNegated(context.state, context.playerId) &&
    player.leaderAttachedDon.length >= 1 &&
    player.board.some(
      (card) =>
        baseEffectiveCost(context.state, context.playerId, card, context.db) >=
        8,
    )
  );
}
