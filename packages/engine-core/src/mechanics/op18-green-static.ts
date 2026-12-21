import { hasCardName } from "@one-piece-sim/cards";
import { type StaticAbility } from "../static-abilities.js";
import { turnPlayer } from "./static-shared.js";

export const op18GreenStaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP18-021",
    scope: "controller-aura",
    handCounter: { category: "stage", amount: 3000 },
  },
  {
    cardNumber: "OP18-027",
    scope: "board-aura",
    power: {
      kind: "set-base",
      value: (context) => {
        if (!context.isLeader) return undefined;
        if (turnPlayer(context) === context.playerId) return undefined;
        const player = context.state.players[context.playerId];
        if (player.leaderRested) return undefined;
        if (!hasCardName(player.leaderCardNumber, "Monkey.D.Luffy")) {
          return undefined;
        }
        return player.leaderAttachedDon.length >= 3 ? 7000 : undefined;
      },
    },
  },
  {
    cardNumber: "OP18-030",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        "rested" in context.card &&
        context.card.rested
          ? -2000
          : 0,
    },
  },
];
