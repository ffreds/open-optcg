import { turnPlayer, twoBaseCostFiveCharacters } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st25StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST25-001",
    scope: "self",
    cost: (context) => (twoBaseCostFiveCharacters(context) ? 1 : 0),
  },
  {
    cardNumber: "ST25-002",
    scope: "self",
    cost: (context) => (twoBaseCostFiveCharacters(context) ? 1 : 0),
  },
  {
    cardNumber: "ST25-002",
    scope: "self",
    keyword: { keyword: "Blocker", when: twoBaseCostFiveCharacters },
  },
  {
    cardNumber: "ST25-002",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (turnPlayer(context) !== context.playerId ? 5000 : 0),
    },
  },
  {
    cardNumber: "ST25-005",
    scope: "self",
    cost: (context) => (twoBaseCostFiveCharacters(context) ? 1 : 0),
  },
  {
    cardNumber: "ST25-005",
    scope: "self",
    keyword: { keyword: "Blocker", when: twoBaseCostFiveCharacters },
  },
];
