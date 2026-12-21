import { hasCardType } from "@one-piece-sim/cards";
import {
  attachedDon,
  buggyCostBandBan,
  leaderHasType,
  lowLife,
  turnPlayer,
} from "./static-shared.js";
import {
  type StaticAbility,
  opponentOf,
  type RemovalImmunity,
} from "../static-abilities.js";
import { fieldDonCount } from "../don.js";

export const promoStaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "P-084",
    scope: "board-aura",
    attackBlocked: (context) => buggyCostBandBan(context, context.playerId),
  },
  {
    cardNumber: "P-084",
    scope: "opponent-board-aura",
    attackBlocked: (context) =>
      buggyCostBandBan(context, opponentOf(context.playerId)),
  },
  {
    cardNumber: "P-105",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => leaderHasType(context, "Revolutionary Army"),
    },
  },
  {
    cardNumber: "P-105",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 4 : 0),
  },
  {
    cardNumber: "P-001",
    scope: "self",
    keyword: { keyword: "Rush", when: (context) => attachedDon(context) >= 2 },
  },
  {
    cardNumber: "P-003",
    scope: "self",
    keyword: {
      keyword: "Double Attack",
      when: (context) => attachedDon(context) >= 2,
    },
  },
  {
    cardNumber: "P-004",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => attachedDon(context) >= 1,
    },
  },
  {
    cardNumber: "P-113",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        attachedDon(context) >= 2 && turnPlayer(context) !== context.playerId,
    },
  },
  {
    cardNumber: "P-113",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 2 && turnPlayer(context) !== context.playerId
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "P-007",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      attachedDon(context) >= 1 && attacker.attributes.includes("Strike"),
  },
  {
    cardNumber: "P-025",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      attachedDon(context) >= 1 &&
      !attacker.isLeader &&
      !attacker.attributes.includes("Special"),
  },
  {
    cardNumber: "P-052",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      attachedDon(context) >= 1 && attacker.attributes.includes("Slash"),
  },
  {
    cardNumber: "P-054",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      attachedDon(context) >= 1 && attacker.attributes.includes("Strike"),
  },
  {
    cardNumber: "P-006",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 2 && turnPlayer(context) === context.playerId
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "P-027",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        (context.db.require(context.card.cardNumber).power ?? 0) <= 3000
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "P-034",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 &&
        turnPlayer(context) === context.playerId &&
        lowLife(context, 2)
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "P-039",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 2 && lowLife(context, 0) ? 2000 : 0,
    },
  },
  {
    cardNumber: "P-044",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 1 &&
        context.state.players[context.playerId].hand.length <= 4
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "P-050",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 &&
        turnPlayer(context) === context.playerId &&
        context.state.players[context.playerId].hand.length <= 3
          ? 4000
          : 0,
    },
  },
  {
    cardNumber: "P-078",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.state.players[context.playerId].board.filter(
          (card) => card.rested && hasCardType(card.cardNumber, "ODYSSEY"),
        ).length >= 2
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "P-092",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId ? -3000 : 0,
    },
  },
  {
    cardNumber: "P-032",
    scope: "opponent-board-aura",
    cost: (context) =>
      !context.isLeader &&
      turnPlayer(context) !== context.playerId &&
      context.state.players[context.playerId === "p1" ? "p2" : "p1"].board.some(
        (card) =>
          card.cardNumber === "P-032" && (card.attachedDon?.length ?? 0) >= 1,
      )
        ? -2
        : 0,
  },
];

export const promoRemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "P-104",
    from: "opponent",
    readsDon: ["opponent"],
    when: (state, ownerId) =>
      fieldDonCount(state, ownerId) >= 10 ||
      fieldDonCount(state, opponentOf(ownerId)) >= 10,
  },
];
