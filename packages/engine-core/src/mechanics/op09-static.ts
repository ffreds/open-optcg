import { hasCardName } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  type RemovalImmunity,
} from "../static-abilities.js";
import {
  attachedDon,
  currentLeaderPower,
  leaderHasType,
} from "./static-shared.js";

export const op09StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP09-004",
    scope: "opponent-board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        context.db.require(context.card.cardNumber).category === "character"
          ? -1000
          : 0,
    },
  },
  {
    cardNumber: "OP09-017",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 1 &&
        leaderHasType(context, "Kid Pirates") &&
        currentLeaderPower(context) >= 7000,
    },
  },
  {
    cardNumber: "OP09-022",
    scope: "self",
    charactersPlayRested: () => true,
  },
  {
    cardNumber: "OP09-025",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      attacker.isLeader && leaderHasType(context, "ODYSSEY"),
  },
  {
    cardNumber: "OP09-045",
    scope: "self",
    battleKoImmune: (context) =>
      context.state.players[context.playerId].board.some(
        (card) =>
          hasCardName(card.cardNumber, "Buggy") ||
          hasCardName(card.cardNumber, "Mohji"),
      ),
  },
  {
    cardNumber: "OP09-061",
    scope: "controller-aura",
    cost: (context) =>
      !context.isLeader &&
      context.db.require(context.card.cardNumber).category === "character" &&
      context.state.players[context.playerId].leaderAttachedDon.length >= 1
        ? 1
        : 0,
  },
  {
    cardNumber: "OP09-081",
    scope: "self",
    onPlayNegated: () => true,
  },
  // Printed condition checks either player at 0 Life (not just opponent).
  {
    cardNumber: "OP09-118",
    scope: "self",
    winsOnOpponentBlock: (context) =>
      context.state.players.p1.life.length === 0 ||
      context.state.players.p2.life.length === 0,
  },
  {
    cardNumber: "OP09-086",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader && leaderHasType(context, "Blackbeard Pirates")
          ? Math.floor(
              context.state.players[context.playerId].trash.length / 4,
            ) * 1000
          : 0,
    },
  },
];

export const op09RemovalImmunities: readonly RemovalImmunity[] = [
  { cardNumber: "OP09-086", from: "opponent", koOnly: true },
];
