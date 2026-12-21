import type { StaticAbility } from "../static-abilities.js";

export const op03StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP03-008",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      attacker.attributes.includes("Slash"),
  },
];
