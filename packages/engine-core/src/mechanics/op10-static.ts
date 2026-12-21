import { hasCardName, hasCardType } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  opponentOf,
  type RemovalImmunity,
  staticCostDeltaWhere,
} from "../static-abilities.js";
import {
  attachedDon,
  leaderHasType,
  restedCharacters,
  turnPlayer,
} from "./static-shared.js";

export const op10StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP10-005",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) === context.playerId ? 3000 : 0),
    },
  },
  {
    cardNumber: "OP10-011",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) !== context.playerId ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP10-086",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) !== context.playerId ? 2000 : 0),
    },
  },
  {
    cardNumber: "OP10-108",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        context.state.players[context.playerId].board.some(
          (card) =>
            card.instanceId !== context.card.instanceId &&
            !hasCardName(card.cardNumber, "Scratchmen Apoo") &&
            hasCardType(card.cardNumber, "Supernovas") &&
            (context.db.require(card.cardNumber).colors ?? []).includes(
              "Yellow",
            ),
        ),
    },
  },
  {
    cardNumber: "OP10-053",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].board.some(
          (card) =>
            card.instanceId !== context.card.instanceId &&
            !hasCardName(card.cardNumber, "Bian") &&
            hasCardType(card.cardNumber, "The Tontattas"),
        ),
    },
  },
  {
    cardNumber: "OP10-085",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 1 &&
        context.state.players[context.playerId].trash.length >= 8,
    },
  },
  {
    cardNumber: "OP10-104",
    scope: "self",
    battleKoImmune: (context) =>
      !context.isLeader &&
      attachedDon(context) >= 1 &&
      leaderHasType(context, "Supernovas") &&
      context.state.players[opponentOf(context.playerId)].life.length >= 3,
  },
  {
    cardNumber: "OP10-001",
    scope: "controller-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        (hasCardType(context.card.cardNumber, "Navy") ||
          hasCardType(context.card.cardNumber, "Punk Hazard"))
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "OP10-038",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        restedCharacters(context) >= 2
          ? 2000
          : 0,
    },
  },
  // Bandai OP10-042#4-6: check >=2 before & after turn mods (-3 on 4 -> 0); board check needed as cost auras read all matched zones.
  {
    cardNumber: "OP10-042",
    scope: "controller-aura",
    cost: (context) => {
      if (context.isLeader) return 0;
      const onBoard = context.state.players[context.playerId].board.find(
        (card) => card.instanceId === context.card.instanceId,
      );
      if (!onBoard || !hasCardType(context.card.cardNumber, "Dressrosa")) {
        return 0;
      }
      const printed = context.db.require(context.card.cardNumber).cost ?? 0;
      const others = (include: (ability: StaticAbility) => boolean) =>
        staticCostDeltaWhere(
          context.state,
          context.playerId,
          context.card,
          context.db,
          (ability) => ability.cardNumber !== "OP10-042" && include(ability),
        );
      const first = others(
        (ability) =>
          ability.scope === "opponent-aura" ||
          ability.scope === "opponent-board-aura",
      );
      if (printed + first < 2) return 0;
      const temporary = (onBoard.costModifiers ?? [])
        .filter((modifier) => modifier.expiresAtTurn >= context.state.turn)
        .reduce((total, modifier) => total + modifier.amount, 0);
      return printed + others(() => true) + temporary + 1 >= 2 ? 1 : 0;
    },
  },
  {
    cardNumber: "OP10-113",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        context.state.players[context.playerId].life.length <
        context.state.players[opponentOf(context.playerId)].life.length,
    },
  },
  {
    cardNumber: "OP10-094",
    scope: "self",
    keyword: {
      keyword: "Double Attack",
      when: (context) => attachedDon(context) >= 1,
    },
  },
];

export const op10RemovalImmunities: readonly RemovalImmunity[] = [
  { cardNumber: "OP10-082", from: "opponent" },
];
