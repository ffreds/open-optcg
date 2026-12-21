import { attachedDon, turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st19StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST19-004",
    scope: "self",
    cost: (context) =>
      !context.isLeader &&
      turnPlayer(context) !== context.playerId &&
      attachedDon(context) >= 1
        ? 4
        : 0,
  },
];
