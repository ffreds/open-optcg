import { attachedDon, lowLife, turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st28StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST28-005",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) === context.playerId &&
        attachedDon(context) >= 2
          ? 3000
          : 0,
    },
  },
  {
    cardNumber: "ST28-002",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => attachedDon(context) >= 2,
    },
  },
  {
    cardNumber: "ST28-004",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        turnPlayer(context) === context.playerId &&
        lowLife(context, 2)
          ? 1000
          : 0,
    },
  },
];
