import {
  cardBasePower,
  opponentOf,
  type AbilityContext,
  type RemovalImmunity,
  type StaticAbility,
} from "../static-abilities.js";
import { leaderHasType } from "./static-shared.js";

const opponentHasBigBase = (context: AbilityContext): boolean => {
  const opponent = opponentOf(context.playerId);
  return context.state.players[opponent].board.some(
    (card) =>
      (cardBasePower(context.state, opponent, card, context.db) ?? 0) >= 8_000,
  );
};

export const eb05StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "EB05-024",
    scope: "self",
    cost: (context) => (leaderHasType(context, "Impel Down") ? 2 : 0),
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader && leaderHasType(context, "Impel Down"),
    },
  },
  {
    cardNumber: "EB05-046",
    scope: "self",
    keyword: { keyword: "Blocker", when: opponentHasBigBase },
    power: {
      kind: "add",
      value: (context) => (opponentHasBigBase(context) ? 3_000 : 0),
    },
  },
  { cardNumber: "EB05-047", scope: "self", cost: () => 12 },
];

export const eb05RemovalImmunities: readonly RemovalImmunity[] = [];
