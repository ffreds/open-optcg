import { hasCardName, hasCardType } from "@one-piece-sim/cards";
import { storedBasePower } from "../base-power.js";
import { fieldDonCount } from "../don.js";
import type { BoardCard } from "../model.js";
import {
  type StaticAbility,
  boardCardPower,
  opponentOf,
  type RemovalImmunity,
} from "../static-abilities.js";
import {
  attachedDon,
  fieldDon,
  leaderHasType,
  turnPlayer,
} from "./static-shared.js";

export const op06StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP06-110",
    scope: "self",
    attacksActive: (context) => !context.isLeader && attachedDon(context) >= 2,
  },
  {
    cardNumber: "OP06-002",
    scope: "self",
    keyword: {
      keyword: "Banish",
      when: (context) =>
        !context.isLeader &&
        boardCardPower(
          context.state,
          context.playerId,
          context.card as BoardCard,
          true,
          context.db,
        ) >= 7_000,
    },
  },
  {
    cardNumber: "OP06-010",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => !context.isLeader && leaderHasType(context, "FILM"),
    },
  },
  {
    cardNumber: "OP06-012",
    scope: "self",
    battleKoImmune: (context) => {
      if (context.isLeader) return false;
      const opponentId = opponentOf(context.playerId);
      const opponent = context.state.players[opponentId];
      const leaderBase =
        storedBasePower(opponent.leaderBasePowers, context.state.turn) ??
        context.db.require(opponent.leaderCardNumber).power ??
        0;
      if (leaderBase >= 6_000) return true;
      return opponent.board.some(
        (card) =>
          (storedBasePower(card.basePowerOverrides, context.state.turn) ??
            context.db.require(card.cardNumber).power ??
            0) >= 6_000,
      );
    },
  },
  {
    cardNumber: "OP06-052",
    scope: "self",
    battleKoImmune: (context) =>
      !context.isLeader &&
      attachedDon(context) >= 1 &&
      context.state.players[context.playerId].hand.length <= 4,
  },
  {
    cardNumber: "OP06-054",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].hand.length <= 5,
    },
  },
  {
    cardNumber: "OP06-067",
    scope: "self",
    readsDon: ["own-ceiling", "opponent"],
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        fieldDon(context) <=
          fieldDonCount(context.state, opponentOf(context.playerId))
          ? 1_000
          : 0,
    },
  },
  {
    cardNumber: "OP06-072",
    scope: "self",
    readsDon: ["own-ceiling", "opponent"],
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        leaderHasType(context, "GERMA 66") &&
        fieldDon(context) <=
          fieldDonCount(context.state, opponentOf(context.playerId)) - 2,
    },
  },
  {
    cardNumber: "OP06-085",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 2 &&
        turnPlayer(context) === context.playerId
          ? Math.floor(
              context.state.players[context.playerId].trash.length / 5,
            ) * 1_000
          : 0,
    },
  },
  {
    cardNumber: "OP06-088",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        leaderHasType(context, "Dressrosa") &&
        !context.state.players[context.playerId].leaderRested
          ? 2_000
          : 0,
    },
  },
  {
    cardNumber: "OP06-113",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].board.some(
          (card) =>
            context.db.require(card.cardNumber).category === "character" &&
            hasCardType(card.cardNumber, "Shandian Warrior") &&
            !hasCardName(card.cardNumber, "Raki"),
        ),
    },
  },
];

export const op06RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "OP06-109",
    from: "any",
    koOnly: true,
    when: (state, ownerId, card) =>
      state.players[opponentOf(ownerId)].life.length <= 3 &&
      state.players[ownerId].board.some(
        (candidate) =>
          candidate.instanceId === card.instanceId &&
          (candidate.attachedDon?.length ?? 0) >= 2,
      ),
  },
];
