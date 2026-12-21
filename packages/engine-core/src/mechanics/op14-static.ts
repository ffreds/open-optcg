import { cardAttributes, hasCardTypeIncluding } from "@one-piece-sim/cards";
import { storedBasePower } from "../base-power.js";
import type { BoardCard } from "../model.js";
import {
  type StaticAbility,
  boardCardPower,
  opponentOf,
} from "../static-abilities.js";
import {
  always,
  anyCharacterAtZeroCost,
  anyCharacterWithCost,
  attachedDon,
  fullBaroqueTrash,
  handTrashedThisTurn,
  turnPlayer,
} from "./static-shared.js";

export const op14StaticAbilities: readonly StaticAbility[] = [
  // Keyword predicates may read current power only because power layers never query keywords (no recursion).
  {
    cardNumber: "OP14-004",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        !context.isLeader &&
        boardCardPower(
          context.state,
          context.playerId,
          context.card as BoardCard,
          true,
          context.db,
        ) >= 5000,
    },
  },
  {
    cardNumber: "OP14-011",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => attachedDon(context) >= 2,
    },
  },
  {
    cardNumber: "OP14-020",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        cardAttributes(
          context.db.require(
            context.state.players[opponentOf(context.playerId)]
              .leaderCardNumber,
          ),
        ).includes("Slash")
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "OP14-026",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        "rested" in context.card &&
        context.card.rested
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "OP14-027",
    scope: "opponent-board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) === context.playerId &&
        context.state.players[opponentOf(context.playerId)].board.some(
          (card) => card.cardNumber === "OP14-027" && card.rested,
        )
          ? -1000
          : 0,
    },
  },
  {
    cardNumber: "OP14-034",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) => {
        if (context.isLeader) return 0;
        if (turnPlayer(context) !== context.playerId) return 0;
        const definition = context.db.require(context.card.cardNumber);
        return definition.colors?.includes("Green") &&
          definition.types.includes("Straw Hat Crew") &&
          (definition.cost ?? 0) >= 4
          ? 1000
          : 0;
      },
    },
  },
  {
    cardNumber: "OP14-045",
    scope: "self",
    keyword: { keyword: "Rush", when: handTrashedThisTurn },
  },
  {
    cardNumber: "OP14-049",
    scope: "self",
    keyword: { keyword: "Rush", when: handTrashedThisTurn },
  },
  {
    cardNumber: "OP14-053",
    scope: "self",
    power: {
      kind: "set-base",
      value: (context) => {
        if (context.isLeader) return undefined;
        if (turnPlayer(context) === context.playerId) return undefined;
        const player = context.state.players[context.playerId];
        if (player.hand.length > 7) return undefined;
        return (
          storedBasePower(player.leaderBasePowers, context.state.turn) ??
          context.db.require(player.leaderCardNumber).power ??
          0
        );
      },
    },
  },
  {
    cardNumber: "OP14-086",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (fullBaroqueTrash(context) ? 1000 : 0),
    },
  },
  {
    cardNumber: "OP14-086",
    scope: "board-aura",
    cost: (context) =>
      !context.isLeader &&
      context.state.players[context.playerId].board.some(
        (card) => card.instanceId === context.card.instanceId,
      ) &&
      fullBaroqueTrash(context) &&
      hasCardTypeIncluding(context.card.cardNumber, "Baroque Works")
        ? 2
        : 0,
  },
  {
    cardNumber: "OP14-090",
    scope: "self",
    keyword: {
      keyword: "Rush: Character",
      when: (context) =>
        anyCharacterWithCost(context, 8) || anyCharacterAtZeroCost(context),
    },
  },
  {
    cardNumber: "OP14-015",
    scope: "self",
    keyword: { keyword: "Rush", when: always },
  },
];
