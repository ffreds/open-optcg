import { hasCardName } from "@one-piece-sim/cards";
import { turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st30StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST30-001",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        context.isLeader &&
        context.state.players[context.playerId].board.some(
          (card) => (context.db.require(card.cardNumber).power ?? 0) >= 7000,
        )
          ? -2000
          : 0,
    },
  },
  {
    cardNumber: "ST30-001",
    scope: "controller-aura",
    power: {
      kind: "add",
      value: (context) => {
        if (turnPlayer(context) === context.playerId) return 0;
        return hasCardName(context.card.cardNumber, "Portgas.D.Ace") ||
          hasCardName(context.card.cardNumber, "Monkey.D.Luffy")
          ? 3000
          : 0;
      },
    },
  },
  {
    cardNumber: "ST30-003",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) === context.playerId &&
        context.db.require(context.card.cardNumber).power === 6000
          ? 1000
          : 0,
    },
  },
];
