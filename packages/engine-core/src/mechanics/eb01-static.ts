import { hasCardType } from "@one-piece-sim/cards";
import { attachedDon, turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const eb01StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "EB01-024",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        hasCardType(context.card.cardNumber, "SMILE") &&
        context.state.players[context.playerId].hand.length <= 4
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "EB01-014",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 && turnPlayer(context) === context.playerId
          ? Math.floor(
              context.state.players[context.playerId].restedDon.length / 3,
            ) * 1000
          : 0,
    },
  },
  {
    cardNumber: "EB01-058",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 &&
        turnPlayer(context) === context.playerId &&
        context.state.players[context.playerId].life.length <= 2
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "EB01-027",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => {
        const player = context.state.players[context.playerId];
        const leaderTypes = context.db.require(player.leaderCardNumber).types;
        if (!leaderTypes.some((type) => type.includes("Baroque Works"))) {
          return 0;
        }
        const events = player.trash.filter(
          (card) => context.db.require(card.cardNumber).category === "event",
        ).length;
        return Math.floor(events / 2) * 1000;
      },
    },
  },
];
