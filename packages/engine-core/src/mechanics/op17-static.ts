import { type StaticAbility, costOf } from "../static-abilities.js";
import {
  always,
  anyCharacterWithCost,
  ELBAPH_COST,
  leaderHasType,
  turnPlayer,
} from "./static-shared.js";

export const op17StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP17-002",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) !== context.playerId ? 3000 : 0),
    },
  },
  {
    cardNumber: "OP17-009",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) !== context.playerId ? 3000 : 0),
    },
  },
  {
    cardNumber: "OP17-082",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
  },
  {
    cardNumber: "OP17-090",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
  },
  {
    cardNumber: "OP17-095",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
  },
  {
    cardNumber: "OP17-091",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
  },
  {
    cardNumber: "OP17-087",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
  },
  {
    cardNumber: "OP17-083",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
    keyword: {
      keyword: "Blocker",
      when: (context) => anyCharacterWithCost(context, ELBAPH_COST),
    },
  },
  {
    cardNumber: "OP17-080",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
  },
  {
    cardNumber: "OP17-093",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => anyCharacterWithCost(context, ELBAPH_COST),
    },
  },
  {
    cardNumber: "OP17-085",
    scope: "self",
    cost: () => 12,
  },
  {
    cardNumber: "OP17-089",
    scope: "self",
    cost: () => 12,
  },
  {
    cardNumber: "OP17-092",
    scope: "self",
    cost: () => 12,
  },
  {
    cardNumber: "OP17-119",
    scope: "self",
    cost: () => 12,
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) !== context.playerId ? 3000 : 0),
    },
  },
  {
    cardNumber: "OP17-081",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Elbaph") ? 12 : 0),
  },
  {
    cardNumber: "OP17-094",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Elbaph") ? 12 : 0),
  },
  {
    cardNumber: "OP17-112",
    scope: "board-aura",
    power: {
      kind: "set-base",
      value: (context) => {
        if (context.isLeader) return undefined;
        if (turnPlayer(context) !== context.playerId) return undefined;
        const definition = context.db.require(context.card.cardNumber);
        if (!definition.rules.hasTrigger) return undefined;
        if ((definition.power ?? 0) !== 4000) return undefined;
        return 8000;
      },
    },
  },
  {
    cardNumber: "OP17-079",
    scope: "controller-aura",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        costOf(context.state, context.playerId, context.card) >= 12,
    },
  },
  {
    cardNumber: "OP17-003",
    scope: "self",
    keyword: { keyword: "Rush: Character", when: always },
  },
  {
    cardNumber: "OP17-027",
    scope: "self",
    keyword: { keyword: "Rush: Character", when: always },
  },
];
