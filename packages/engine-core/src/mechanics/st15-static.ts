import { leaderHasType } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st15StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST15-005",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => leaderHasType(context, "Whitebeard Pirates"),
    },
  },
];
