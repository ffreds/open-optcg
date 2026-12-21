import { hasCardName, hasCardType, cards } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  costOf,
  opponentOf,
  type RemovalImmunity,
} from "../static-abilities.js";
import { leaderHasType, turnPlayer } from "./static-shared.js";
import { fieldDonCount } from "../don.js";

export const op07StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP07-023",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].restedDon.length >= 6
          ? 1_000
          : 0,
    },
  },
  {
    cardNumber: "OP07-029",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader && leaderHasType(context, "Supernovas"),
    },
  },
  {
    cardNumber: "OP07-030",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].board.some(
          (card) =>
            context.db.require(card.cardNumber).category === "character" &&
            hasCardName(card.cardNumber, "Camie"),
        ),
    },
  },
  {
    cardNumber: "OP07-032",
    scope: "self",
    keyword: {
      keyword: "Rush: Character",
      when: (context) => !context.isLeader,
    },
  },
  // Bandai OP07-064 ruling 1: hand cost reduction also applies to cost-checking play effects like ST10-001.
  {
    cardNumber: "OP07-064",
    scope: "self",
    costZone: "hand",
    readsDon: ["own-ceiling", "opponent"],
    cost: (context) =>
      fieldDonCount(context.state, context.playerId) <=
      fieldDonCount(context.state, opponentOf(context.playerId)) - 2
        ? -3
        : 0,
  },
  // In opponent-board-aura, predicates are relative to the affected player, so Foxy's [Opponent's Turn] is the affected player's own turn.
  {
    cardNumber: "OP07-071",
    scope: "opponent-board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) === context.playerId &&
        hasCardType(
          context.state.players[opponentOf(context.playerId)].leaderCardNumber,
          "Foxy Pirates",
        )
          ? -1_000
          : 0,
    },
  },
  {
    cardNumber: "OP07-081",
    scope: "opponent-board-aura",
    cost: (context) =>
      !context.isLeader &&
      turnPlayer(context) !== context.playerId &&
      context.state.players[opponentOf(context.playerId)].board.some(
        (card) =>
          card.cardNumber === "OP07-081" &&
          (card.attachedDon?.length ?? 0) >= 1,
      )
        ? -1
        : 0,
  },
  {
    cardNumber: "OP07-087",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => {
        if (context.isLeader) return 0;
        if (turnPlayer(context) !== context.playerId) return 0;
        const opponentId = opponentOf(context.playerId);
        return context.state.players[opponentId].board.some(
          (card) => costOf(context.state, opponentId, card, context.db) <= 0,
        )
          ? 3_000
          : 0;
      },
    },
  },
  {
    cardNumber: "OP07-098",
    scope: "self",
    battleKoImmune: (context) =>
      !context.isLeader &&
      context.state.players[context.playerId].life.length <
        context.state.players[opponentOf(context.playerId)].life.length,
  },
];

export const op07RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "OP07-033",
    from: "opponent",
    koOnly: true,
    protects: (definition) =>
      definition.category === "character" &&
      (definition.cost ?? 0) <= 3 &&
      !hasCardName(definition.cardNumber, "Monkey.D.Luffy"),
    when: (state, ownerId) =>
      state.players[ownerId].board.filter(
        (card) => cards.require(card.cardNumber).category === "character",
      ).length >= 3,
  },
  {
    cardNumber: "OP07-069",
    from: "opponent",
    koOnly: true,
    readsDon: ["own-ceiling", "opponent"],
    protects: (definition) =>
      definition.category === "character" &&
      definition.types.includes("Foxy Pirates") &&
      !hasCardName(definition.cardNumber, "Pickles"),
    when: (state, ownerId) =>
      fieldDonCount(state, ownerId) <=
      fieldDonCount(state, opponentOf(ownerId)),
  },
];
