import { hasCardName } from "@one-piece-sim/cards";
import { leaderHasType, restedCardCount } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st16StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST16-003",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        leaderHasType(context, "FILM") &&
        restedCardCount(context) >= 6
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "ST16-005",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].board.some(
          (card) => card.rested && hasCardName(card.cardNumber, "Uta"),
        )
          ? 1000
          : 0,
    },
  },
];
