import { type StaticAbility, opponentOf } from "../static-abilities.js";

export const st29StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST29-003",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].life.length <=
          context.state.players[opponentOf(context.playerId)].life.length
          ? 1000
          : 0,
    },
  },
];
