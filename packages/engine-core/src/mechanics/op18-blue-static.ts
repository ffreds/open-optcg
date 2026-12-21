import { type StaticAbility } from "../static-abilities.js";
import { attachedDon, trashEventCountOf } from "./static-shared.js";

const DON_ONE_PAIRS = [
  "OP18-044",
  "OP18-051",
  "OP18-052",
  "OP18-053",
  "OP18-054",
  "OP18-055",
  "OP18-056",
] as const;

export const op18BlueStaticAbilities: readonly StaticAbility[] = [
  ...DON_ONE_PAIRS.map((cardNumber): StaticAbility => ({
    cardNumber,
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader && attachedDon(context) >= 1 ? 1_000 : 0,
    },
  })),
  {
    cardNumber: "OP18-045",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader
          ? 0
          : Math.floor(trashEventCountOf(context) / 5) * 1_000,
    },
  },
];
