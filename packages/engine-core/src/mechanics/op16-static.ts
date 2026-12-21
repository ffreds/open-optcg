import { hasCardType, hasCardTypeIncluding } from "@one-piece-sim/cards";
import { type StaticAbility, costOf } from "../static-abilities.js";
import {
  attachedDon,
  opposingLeaderPower,
  turnPlayer,
} from "./static-shared.js";

export const op16StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP16-003",
    scope: "board-aura",
    keyword: {
      keyword: "Double Attack",
      when: (context) =>
        context.isLeader && turnPlayer(context) === context.playerId,
    },
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader && turnPlayer(context) === context.playerId ? 2000 : 0,
    },
  },
  {
    cardNumber: "OP16-054",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 &&
        turnPlayer(context) === context.playerId &&
        context.state.players[context.playerId].hand.length >= 5
          ? 3000
          : 0,
    },
  },
  {
    cardNumber: "OP16-027",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (attachedDon(context) >= 1 ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP16-034",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 && turnPlayer(context) === context.playerId
          ? new Set(
              context.state.players[context.playerId].board.map(
                (candidate) => context.db.require(candidate.cardNumber).name,
              ),
            ).size * 1000
          : 0,
    },
  },
  {
    cardNumber: "OP16-082",
    scope: "self",
    cost: (context) =>
      context.state.players[context.playerId].board.some(
        (card) => card.instanceId === context.card.instanceId,
      )
        ? 3
        : 0,
  },
  {
    cardNumber: "OP16-079",
    scope: "self",
    trashPlayRush: (context, cardNumber) =>
      context.db.require(cardNumber).category === "character" &&
      hasCardType(cardNumber, "Land of Wano"),
  },
  {
    cardNumber: "OP16-113",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        context.state.players[context.playerId].life.length <= 2,
    },
  },
  {
    cardNumber: "OP16-080",
    scope: "controller-aura",
    cost: (context) =>
      !context.isLeader &&
      context.db.require(context.card.cardNumber).category === "character" &&
      turnPlayer(context) !== context.playerId
        ? 1
        : 0,
  },
  {
    cardNumber: "OP16-017",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.state.players[context.playerId].board.some(
          (card) =>
            hasCardTypeIncluding(card.cardNumber, "Whitebeard Pirates") &&
            costOf(context.state, context.playerId, card, context.db) >= 8,
        )
          ? 0
          : -4000,
    },
  },
  {
    cardNumber: "OP16-036",
    scope: "self",
    implementsClause: "[When Attacking]",
    power: {
      kind: "set-base",
      value: (context) =>
        context.state.activeAttack?.attackerInstanceId ===
        context.card.instanceId
          ? opposingLeaderPower(context)
          : undefined,
    },
  },
  {
    cardNumber: "OP16-055",
    scope: "self",
    implementsClause: "[When Attacking]",
    power: {
      kind: "set-base",
      value: (context) =>
        attachedDon(context) >= 1 &&
        context.state.activeAttack?.attackerInstanceId ===
          context.card.instanceId
          ? opposingLeaderPower(context)
          : undefined,
    },
  },
];
