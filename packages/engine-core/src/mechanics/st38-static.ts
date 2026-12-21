import type { StaticAbility } from "../static-abilities.js";

export const st38StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST38-009",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) =>
        context.state.players[context.playerId].trash.length >= 10,
    },
  },
];
