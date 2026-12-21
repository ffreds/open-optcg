import { hasCardName, hasCardType } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  boardCardPower,
  opponentOf,
  type RemovalImmunity,
} from "../static-abilities.js";
import {
  attachedDon,
  fieldDon,
  fieldHasName,
  isNamedOrSelf,
  leaderHasType,
  ownLeaderPower,
  trashEventCountOf,
  turnPlayer,
} from "./static-shared.js";
import { fieldDonCount } from "../don.js";

export const op15StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP15-011",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        leaderHasType(context, "East Blue")
          ? 2000
          : 0,
    },
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        turnPlayer(context) !== context.playerId &&
        leaderHasType(context, "East Blue"),
    },
  },
  {
    cardNumber: "OP15-070",
    scope: "board-aura",
    keyword: {
      keyword: "Unblockable",
      when: (context) => isNamedOrSelf(context, "Shura", "OP15-070"),
    },
    power: {
      kind: "set-base",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        isNamedOrSelf(context, "Shura", "OP15-070")
          ? 6000
          : undefined,
    },
  },
  {
    cardNumber: "OP15-080",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => {
        const board = context.state.players[context.playerId].board;
        const moria = board.some(
          (card) =>
            hasCardName(card.cardNumber, "Gecko Moria") &&
            boardCardPower(context.state, context.playerId, card) >= 10_000,
        );
        const otherOars = board.some(
          (card) =>
            card.instanceId !== context.card.instanceId &&
            hasCardName(card.cardNumber, "Oars"),
        );
        return moria && !otherOars ? 7000 : 0;
      },
    },
  },
  {
    cardNumber: "OP15-006",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (trashEventCountOf(context) >= 4 ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP15-021",
    scope: "self",
    costZone: "hand",
    cost: (context) => (trashEventCountOf(context) >= 4 ? -3 : 0),
  },
  {
    cardNumber: "OP15-102",
    scope: "self",
    costZone: "hand",
    cost: (context) =>
      context.state.players[context.playerId].board.some(
        (card) =>
          hasCardType(card.cardNumber, "Sky Island") &&
          boardCardPower(context.state, context.playerId, card) >= 7000,
      )
        ? -3
        : 0,
  },
  {
    cardNumber: "OP15-071",
    scope: "board-aura",
    keyword: {
      keyword: "Double Attack",
      when: (context) => isNamedOrSelf(context, "Ohm", "OP15-071"),
    },
    power: {
      kind: "set-base",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        isNamedOrSelf(context, "Ohm", "OP15-071")
          ? 6000
          : undefined,
    },
  },
  {
    cardNumber: "OP15-001",
    scope: "opponent-aura",
    power: {
      kind: "add",
      value: (context) => {
        if (context.isLeader) return 0;
        const kriegPlayerId = opponentOf(context.playerId);
        const krieg = context.state.players[kriegPlayerId];
        if (turnPlayer(context) !== context.playerId) return 0;
        if (krieg.leaderAttachedDon.length < 1) return 0;
        const characters = krieg.board.filter(
          (card) =>
            context.db.require(card.cardNumber).category === "character",
        );
        const onlyEastBlue =
          characters.length > 0 &&
          characters.every((card) => hasCardType(card.cardNumber, "East Blue"));
        return onlyEastBlue ? -2000 : 0;
      },
    },
  },
  {
    cardNumber: "OP15-024",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => turnPlayer(context) !== context.playerId,
    },
    restImmune: (context) => turnPlayer(context) !== context.playerId,
  },
  {
    cardNumber: "OP15-051",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        leaderHasType(context, "Dressrosa")
          ? 3000
          : 0,
    },
  },
  {
    cardNumber: "OP15-088",
    scope: "self",
    cost: () => 6,
  },
  {
    cardNumber: "OP15-053",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => attachedDon(context) >= 1,
    },
  },
  {
    cardNumber: "OP15-087",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        context.state.players[context.playerId].trash.length >= 10,
    },
  },
  {
    cardNumber: "OP15-092",
    scope: "self",
    power: {
      kind: "set-base",
      value: (context) =>
        context.state.players[context.playerId].trash.length >= 10
          ? 9000
          : undefined,
    },
    cost: (context) =>
      context.state.players[context.playerId].trash.length >= 10 ? 10 : 0,
  },
  {
    cardNumber: "OP15-092",
    scope: "board-aura",
    power: {
      kind: "set-base",
      value: (context) => {
        if (!context.isLeader) return undefined;
        if (turnPlayer(context) === context.playerId) return undefined;
        return context.state.players[context.playerId].trash.length >= 20
          ? 7000
          : undefined;
      },
    },
  },
  {
    cardNumber: "OP15-092",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.state.players[context.playerId].trash.length >= 30 ? 1000 : 0,
    },
  },
  {
    cardNumber: "OP15-067",
    scope: "self",
    readsDon: ["own-ceiling"],
    keyword: {
      keyword: "Rush",
      when: (context) => fieldDon(context) <= 6,
    },
  },
  {
    cardNumber: "OP15-119",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => fieldDon(context) >= 6,
    },
  },
  {
    cardNumber: "OP15-068",
    scope: "self",
    readsDon: ["own-ceiling"],
    keyword: {
      keyword: "Blocker",
      when: (context) => fieldDon(context) <= 6,
    },
  },
  // Leader counts for [Kelly Funk] if treated as having all names (Bandai ruling EB02-012).
  {
    cardNumber: "OP15-050",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (fieldHasName(context, "Kelly Funk") ? 3000 : 0),
    },
  },
  {
    cardNumber: "OP15-013",
    scope: "self",
    costZone: "hand",
    cost: (context) => (ownLeaderPower(context) <= 0 ? -2 : 0),
  },
  {
    cardNumber: "OP15-060",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (fieldDon(context) <= 6 ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP15-118",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (fieldDon(context) <= 6 ? 2000 : 0),
    },
  },
];

export const op15RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "OP15-060",
    from: "opponent",
    readsDon: ["own-ceiling"],
    when: (state, ownerId) => fieldDonCount(state, ownerId) <= 6,
  },
  {
    cardNumber: "OP15-118",
    from: "opponent",
    readsDon: ["own-ceiling"],
    when: (state, ownerId) => fieldDonCount(state, ownerId) <= 6,
  },
];
