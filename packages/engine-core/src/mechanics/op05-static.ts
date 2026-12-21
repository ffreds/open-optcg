import { hasCardType } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  boardCardPower,
  opponentOf,
} from "../static-abilities.js";
import {
  attachedDon,
  birdcageHolds,
  celestialDragonsCourt,
  fieldDon,
  lowLife,
  trashAtLeastCount,
  turnPlayer,
} from "./static-shared.js";

export const op05StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP05-066",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId && fieldDon(context) >= 10
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "OP05-070",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 1 &&
        fieldDon(context) >= 8,
    },
  },
  {
    cardNumber: "OP05-003",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].board.some(
          (card) =>
            card.instanceId !== context.card.instanceId &&
            context.db.require(card.cardNumber).category === "character" &&
            boardCardPower(
              context.state,
              context.playerId,
              card,
              true,
              context.db,
            ) >= 7000,
        ),
    },
  },
  {
    cardNumber: "OP05-062",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => fieldDon(context) >= 10,
    },
  },
  {
    cardNumber: "OP05-086",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => trashAtLeastCount(context, 10),
    },
  },
  {
    cardNumber: "OP05-101",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (lowLife(context, 2) ? 1000 : 0),
    },
  },
  {
    cardNumber: "OP05-084",
    scope: "opponent-board-aura",
    cost: (context) => (celestialDragonsCourt(context) ? -4 : 0),
  },
  {
    cardNumber: "OP05-092",
    scope: "opponent-board-aura",
    cost: (context) => (celestialDragonsCourt(context) ? -6 : 0),
  },
  {
    cardNumber: "OP05-097",
    scope: "stage-aura",
    handPlayDiscount: (context) => {
      const card = context.db.require(context.card.cardNumber);
      return turnPlayer(context) === context.playerId &&
        card.category === "character" &&
        (card.cost ?? 0) >= 2 &&
        hasCardType(context.card.cardNumber, "Celestial Dragons")
        ? 1
        : 0;
    },
  },
  {
    cardNumber: "OP05-040",
    scope: "stage-aura",
    blocksRefresh: (context) => birdcageHolds(context, context.playerId),
  },
  {
    cardNumber: "OP05-040",
    scope: "opponent-stage-aura",
    blocksRefresh: (context) =>
      birdcageHolds(context, opponentOf(context.playerId)),
  },
];
