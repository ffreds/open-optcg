import { hasCardType, cards } from "@one-piece-sim/cards";
import {
  attachedDon,
  ownCharacterWithCost,
  turnPlayer,
} from "./static-shared.js";
import {
  type StaticAbility,
  costOf,
  type RemovalImmunity,
} from "../static-abilities.js";

export const st14StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST14-001",
    scope: "controller-aura",
    cost: (context) =>
      !context.isLeader &&
      context.state.players[context.playerId].leaderAttachedDon.length >= 1
        ? 1
        : 0,
  },
  {
    cardNumber: "ST14-001",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        attachedDon(context) >= 1 &&
        ownCharacterWithCost(context, 8)
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "ST14-009",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 1 &&
        turnPlayer(context) !== context.playerId &&
        ownCharacterWithCost(context, 6)
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "ST14-012",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => !context.isLeader && ownCharacterWithCost(context, 10),
    },
  },
  {
    cardNumber: "ST14-017",
    scope: "stage-aura",
    cost: (context) =>
      !context.isLeader &&
      context.db.require(context.card.cardNumber).colors?.includes("Black") ===
        true &&
      hasCardType(context.card.cardNumber, "Straw Hat Crew")
        ? 1
        : 0,
  },
];

export const st14RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "ST14-009",
    from: "opponent",
    koOnly: true,
    when: (state, ownerId, card) =>
      state.turnPlayerId !== ownerId &&
      state.players[ownerId].board.some(
        (candidate) =>
          candidate.instanceId === card.instanceId &&
          (candidate.attachedDon?.length ?? 0) >= 1,
      ) &&
      state.players[ownerId].board.some(
        (candidate) => costOf(state, ownerId, candidate, cards) >= 6,
      ),
  },
];
