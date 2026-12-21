import { hasCardType } from "@one-piece-sim/cards";
import { attachedDon, turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st02StaticAbilities: readonly StaticAbility[] = [
  {
    // Per ST02 FAQ, the Character count is checked when power is read (damage step), not when the attack is declared.
    cardNumber: "ST02-003",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 1 &&
        context.state.players[context.playerId].board.filter(
          (card) =>
            context.db.require(card.cardNumber).category === "character",
        ).length >= 3
          ? 2_000
          : 0,
    },
  },
  {
    // Per ST02 FAQ, a card that is both Supernovas and Navy still gains only +1000 from each X.Drake.
    cardNumber: "ST02-014",
    scope: "board-aura",
    sourceActive: (_state, source) =>
      source.rested && (source.attachedDon?.length ?? 0) >= 1,
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) === context.playerId &&
        (hasCardType(context.card.cardNumber, "Supernovas") ||
          hasCardType(context.card.cardNumber, "Navy"))
          ? 1_000
          : 0,
    },
  },
];
