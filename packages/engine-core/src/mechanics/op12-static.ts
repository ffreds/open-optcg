import { cardAttributes, hasCardType } from "@one-piece-sim/cards";
import {
  leaderHasType,
  lowLife,
  robinLeader,
  shirahoshiCount,
  totalGivenDon,
  trashEventCountOf,
  turnPlayer,
  twoBaseCostFiveCharacters,
} from "./static-shared.js";
import type {
  AbilityContext,
  StaticAbility,
  RemovalImmunity,
} from "../static-abilities.js";

const leaderIsSlash = (context: AbilityContext): boolean =>
  cardAttributes(
    context.db.require(
      context.state.players[context.playerId].leaderCardNumber,
    ),
  ).includes("Slash");

export const op12StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP12-063",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (trashEventCountOf(context) >= 4 ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP12-063",
    scope: "self",
    cost: (context) => (trashEventCountOf(context) >= 4 ? 5 : 0),
  },
  {
    cardNumber: "OP12-042",
    scope: "self",
    cost: (context) => (twoBaseCostFiveCharacters(context) ? 1 : 0),
  },
  {
    cardNumber: "OP12-036",
    scope: "self",
    effectPlayFromHandBarred: () => true,
  },
  {
    cardNumber: "OP12-036",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      leaderIsSlash(context) && attacker.attributes.includes("Slash"),
  },
  {
    cardNumber: "OP12-036",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (leaderIsSlash(context) ? 1000 : 0),
    },
  },
  {
    cardNumber: "OP12-021",
    scope: "self",
    restImmune: (context) =>
      leaderIsSlash(context) &&
      context.state.players[context.playerId].restedDon.length >= 6,
  },
  {
    cardNumber: "OP12-053",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        leaderHasType(context, "Navy")
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "OP12-053",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        turnPlayer(context) !== context.playerId &&
        leaderHasType(context, "Navy"),
    },
  },
  {
    cardNumber: "OP12-065",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => trashEventCountOf(context) >= 4,
    },
  },
  {
    cardNumber: "OP12-066",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => trashEventCountOf(context) >= 4,
    },
  },
  {
    cardNumber: "OP12-070",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => Math.floor(trashEventCountOf(context) / 5) * 1000,
    },
  },
  {
    cardNumber: "OP12-085",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 3 : 0),
  },
  {
    cardNumber: "OP12-087",
    scope: "self",
    cost: (context) => (robinLeader(context) ? 3 : 0),
  },
  {
    cardNumber: "OP12-087",
    scope: "self",
    keyword: { keyword: "Blocker", when: robinLeader },
  },
  {
    cardNumber: "OP12-089",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 4 : 0),
  },
  {
    cardNumber: "OP12-089",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => leaderHasType(context, "Revolutionary Army"),
    },
  },
  {
    cardNumber: "OP12-095",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 4 : 0),
  },
  {
    cardNumber: "OP12-100",
    scope: "self",
    cost: (context) => (lowLife(context, 3) ? 3 : 0),
  },
  {
    cardNumber: "OP12-100",
    scope: "self",
    keyword: { keyword: "Blocker", when: (context) => lowLife(context, 3) },
  },
  {
    cardNumber: "OP12-102",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        hasCardType(context.card.cardNumber, "Neptunian") &&
        shirahoshiCount(context) === 1
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "OP12-107",
    scope: "self",
    keyword: { keyword: "Rush", when: (context) => lowLife(context, 2) },
  },
  // "Total given DON!!" counts DON!! attached across Leader and all Characters, not just this card's attachedDon.
  {
    cardNumber: "OP12-015",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader && totalGivenDon(context.state, context.playerId) >= 2
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "OP12-043",
    scope: "self",
    cost: (context) =>
      context.state.players[context.playerId].hand.length >= 5 ? 1 : 0,
  },
  {
    cardNumber: "OP12-093",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 4 : 0),
  },
];

export const op12RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "OP12-024",
    from: "opponent",
    when: (state, ownerId, card) =>
      state.players[ownerId].board.some(
        (candidate) =>
          candidate.instanceId === card.instanceId && !candidate.rested,
      ),
  },
];
