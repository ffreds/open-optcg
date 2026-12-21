import { hasCardName, hasCardType } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  opponentOf,
  type RemovalImmunity,
} from "../static-abilities.js";
import {
  attachedDon,
  leaderHasType,
  lowLife,
  lucciSteps,
  turnPlayer,
} from "./static-shared.js";

export const eb04StaticAbilities: readonly StaticAbility[] = [
  // Keep the explicit isLeader guard despite scope "self"; without it this Leader buff applies to the whole board.
  {
    cardNumber: "EB04-001",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        lowLife(context, 1)
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "EB04-056",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        lowLife(context, 0) &&
        (hasCardName(
          context.state.players[context.playerId].leaderCardNumber,
          "Jewelry Bonney",
        ) ||
          context.state.players[context.playerId].board.some((card) =>
            hasCardName(card.cardNumber, "Jewelry Bonney"),
          )),
    },
  },
  {
    cardNumber: "EB04-061",
    scope: "self",
    handPlayDiscount: (context) => (lowLife(context, 1) ? 1 : 0),
  },

  {
    cardNumber: "EB04-003",
    scope: "board-aura",
    power: {
      kind: "set-base",
      value: (context) => {
        if (!context.isLeader) return undefined;
        if (turnPlayer(context) === context.playerId) return undefined;
        return leaderHasType(context, "Navy") ? 7000 : undefined;
      },
    },
  },
  {
    cardNumber: "EB04-005",
    scope: "self",
    attackBlocked: (context) =>
      context.state.players[opponentOf(context.playerId)].board.filter(
        (card) => (context.db.require(card.cardNumber).power ?? 0) >= 5000,
      ).length < 2,
  },
  {
    cardNumber: "EB04-010",
    scope: "stage-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        (context.db.require(context.card.cardNumber).cost ?? 0) === 1
          ? 5000
          : 0,
    },
  },
  {
    cardNumber: "EB04-017",
    scope: "opponent-board-aura",
    cost: (context) => {
      if (context.isLeader) return 0;
      if (turnPlayer(context) === context.playerId) return 0;
      const source = context.state.players[opponentOf(context.playerId)];
      const minks = source.board.filter(
        (card) =>
          hasCardType(card.cardNumber, "Minks") &&
          context.db.require(card.cardNumber).category === "character",
      ).length;
      return minks >= 3 ? -1 : 0;
    },
  },
  {
    cardNumber: "EB04-046",
    scope: "board-aura",
    cost: (context) =>
      !context.isLeader &&
      turnPlayer(context) !== context.playerId &&
      hasCardType(context.card.cardNumber, "Navy")
        ? 2
        : 0,
  },
  {
    cardNumber: "EB04-048",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => 1000 * lucciSteps(context),
    },
    cost: (context) => 2 * lucciSteps(context),
  },
  {
    cardNumber: "EB04-051",
    scope: "self",
    attackBlocked: (context) =>
      !(["p1", "p2"] as const).some((playerId) =>
        context.state.players[playerId].board.some(
          (card) => (context.db.require(card.cardNumber).power ?? 0) >= 12000,
        ),
      ),
  },
  {
    cardNumber: "EB04-057",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => attachedDon(context) >= 1,
    },
  },
];

export const eb04RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "EB04-057",
    from: "opponent",
    protects: (definition) =>
      definition.category === "character" &&
      definition.colors?.includes("Yellow") === true &&
      definition.types.includes("Scientist"),
    when: (state, ownerId) => state.players[ownerId].life.length <= 2,
  },
];
