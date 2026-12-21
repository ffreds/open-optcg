import { attachedDon } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st01StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST01-004",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => !context.isLeader && attachedDon(context) >= 2,
    },
  },
  {
    cardNumber: "ST01-013",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (attachedDon(context) >= 1 ? 1_000 : 0),
    },
  },
];
