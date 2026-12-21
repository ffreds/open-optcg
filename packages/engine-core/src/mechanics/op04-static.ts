import { hasCardType } from "@one-piece-sim/cards";
import type { StaticAbility } from "../static-abilities.js";

export const op04StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP04-096",
    scope: "stage-aura",
    keyword: {
      keyword: "Rush: Character",
      when: (context) =>
        !context.isLeader &&
        hasCardType(context.card.cardNumber, "Dressrosa") &&
        hasCardType(
          context.state.players[context.playerId].leaderCardNumber,
          "Dressrosa",
        ),
    },
  },
];
