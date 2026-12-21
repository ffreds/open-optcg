import { storedBasePower } from "../base-power.js";
import {
  leaderHasType,
  leaderMulticolored,
  turnPlayer,
} from "./static-shared.js";
import type { StaticAbility, RemovalImmunity } from "../static-abilities.js";

export const eb03StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "EB03-004",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => {
        if (context.isLeader) return 0;
        if (turnPlayer(context) === context.playerId) return 0;
        if (!leaderMulticolored(context)) return 0;
        const big = context.state.players[context.playerId].board.some(
          (card) =>
            (storedBasePower(card.basePowerOverrides, context.state.turn) ??
              context.db.require(card.cardNumber).power ??
              0) >= 6000,
        );
        return big ? 0 : 4000;
      },
    },
  },
  {
    cardNumber: "EB03-018",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader && turnPlayer(context) !== context.playerId,
    },
  },
  {
    cardNumber: "EB03-041",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) => {
        if (context.isLeader) return 0;
        if (turnPlayer(context) === context.playerId) return 0;
        const definition = context.db.require(context.card.cardNumber);
        if (!definition.types.includes("SWORD")) return 0;
        return (definition.cost ?? 0) <= 6 ? 2000 : 0;
      },
    },
  },
  {
    cardNumber: "EB03-042",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Revolutionary Army") ? 4 : 0),
  },
  {
    cardNumber: "EB03-044",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => !context.isLeader && leaderMulticolored(context),
    },
  },
];

export const eb03RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "EB03-018",
    from: "opponent",
    when: (state, ownerId) => state.turnPlayerId !== ownerId,
  },
];
