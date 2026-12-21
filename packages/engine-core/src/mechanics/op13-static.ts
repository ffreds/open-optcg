import { hasCardType } from "@one-piece-sim/cards";
import {
  fieldDon,
  leaderHasType,
  saboAura,
  totalGivenDon,
  trashAtLeastCount,
  turnPlayer,
} from "./static-shared.js";
import type { StaticAbility, RemovalImmunity } from "../static-abilities.js";

export const op13StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP13-009",
    scope: "self",
    keyword: {
      keyword: "Double Attack",
      when: (context) =>
        context.state.players[context.playerId].board.some(
          (card) =>
            card.instanceId !== context.card.instanceId &&
            hasCardType(card.cardNumber, "Mountain Bandits"),
        ),
    },
  },
  {
    cardNumber: "OP13-004",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        context.state.players[context.playerId].life.length >= 4
          ? -1000
          : 0,
    },
  },
  {
    cardNumber: "OP13-004",
    scope: "controller-aura",
    power: { kind: "add", value: (context) => (saboAura(context) ? 1000 : 0) },
  },
  {
    cardNumber: "OP13-031",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].life.length <= 1,
    },
  },
  {
    cardNumber: "OP13-112",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        totalGivenDon(context.state, context.playerId) >= 2,
    },
  },
  {
    cardNumber: "OP13-003",
    scope: "self",
    readsDon: ["own-ceiling"],
    power: {
      kind: "add",
      value: (context) => (fieldDon(context) <= 9 ? -2000 : 0),
    },
    donPhaseDonToLeader: (context) => context.isLeader,
  },
  {
    cardNumber: "OP13-068",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (fieldDon(context) >= 8 ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP13-080",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => trashAtLeastCount(context, 7),
    },
  },
  {
    cardNumber: "OP13-084",
    scope: "board-aura",
    power: {
      kind: "set-base",
      value: (context) =>
        turnPlayer(context) === context.playerId &&
        trashAtLeastCount(context, 10) &&
        !context.isLeader &&
        hasCardType(context.card.cardNumber, "Five Elders")
          ? 7000
          : undefined,
    },
  },
  {
    cardNumber: "OP13-089",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => trashAtLeastCount(context, 7),
    },
  },
  {
    cardNumber: "OP13-091",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => trashAtLeastCount(context, 7),
    },
  },
  {
    cardNumber: "OP13-099",
    scope: "stage-aura",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        turnPlayer(context) === context.playerId &&
        trashAtLeastCount(context, 19)
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "OP13-119",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        context.state.players[context.playerId].life.length <= 3,
    },
  },
  { cardNumber: "ST35-005", scope: "self", cost: () => 3 },
  {
    cardNumber: "OP13-081",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 3 : 0),
  },
];

export const op13RemovalImmunities: readonly RemovalImmunity[] = [
  ...["OP13-080", "OP13-083", "OP13-084", "OP13-089", "OP13-091"].map(
    (cardNumber): RemovalImmunity => ({
      cardNumber,
      from: "opponent",
      when: (state, ownerId) => state.players[ownerId].trash.length >= 7,
    }),
  ),
];
