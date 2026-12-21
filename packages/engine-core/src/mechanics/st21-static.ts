import { hasCardType } from "@one-piece-sim/cards";
import { attachedDon, turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st21StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST21-015",
    scope: "self",
    keyword: { keyword: "Rush", when: (context) => attachedDon(context) >= 2 },
  },
  {
    cardNumber: "ST21-002",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        attachedDon(context) >= 2 &&
        turnPlayer(context) !== context.playerId
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "ST21-011",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        hasCardType(context.card.cardNumber, "Straw Hat Crew") &&
        (context.db.require(context.card.cardNumber).power ?? 0) <= 4000 &&
        context.state.players[context.playerId].board.some(
          (card) =>
            card.cardNumber === "ST21-011" &&
            (card.attachedDon?.length ?? 0) >= 2,
        )
          ? 1000
          : 0,
    },
  },
];
