import { hasCardName } from "@one-piece-sim/cards";
import { storedBasePower } from "../base-power.js";
import type { StaticAbility } from "../static-abilities.js";

export const st26StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST26-001",
    scope: "self",
    costZone: "hand",
    cost: (context) =>
      context.state.players[context.playerId].board.some((board) => {
        const definition = context.db.require(board.cardNumber);
        return (
          definition.category === "character" &&
          (storedBasePower(board.basePowerOverrides, context.state.turn) ??
            definition.power ??
            0) >= 7000 &&
          (hasCardName(board.cardNumber, "San-Gorou") ||
            hasCardName(board.cardNumber, "Sanji"))
        );
      })
        ? -5
        : 0,
  },
];
