import type { StaticAbility } from "../static-abilities.js";

export const st13StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST13-003",
    scope: "self",
    faceUpLifeGoesToDeckBottom: (context) => context.isLeader,
  },
];
