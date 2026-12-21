import { turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st10StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST10-003",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        turnPlayer(context) === context.playerId &&
        context.state.players[context.playerId].life.length >= 4
          ? -1000
          : 0,
    },
  },
];
