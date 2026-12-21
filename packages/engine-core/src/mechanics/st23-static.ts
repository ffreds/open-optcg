import { storedBasePower } from "../base-power.js";
import { boardCardPower, type StaticAbility } from "../static-abilities.js";

export const st23StaticAbilities: readonly StaticAbility[] = [
  // Read board power via boardCardPower to avoid re-entering the static-ability query layer.
  {
    cardNumber: "ST23-001",
    scope: "self",
    costZone: "hand",
    cost: (context) =>
      context.state.players[context.playerId].board.some(
        (board) =>
          context.db.require(board.cardNumber).category === "character" &&
          boardCardPower(
            context.state,
            context.playerId,
            board,
            context.state.turnPlayerId === context.playerId,
            context.db,
          ) >= 10000,
      )
        ? -4
        : 0,
  },
  {
    cardNumber: "ST23-002",
    scope: "self",
    costZone: "hand",
    cost: (context) => {
      const opponent = context.playerId === "p1" ? "p2" : "p1";
      return context.state.players[opponent].board.some((board) => {
        const definition = context.db.require(board.cardNumber);
        return (
          definition.category === "character" &&
          (storedBasePower(board.basePowerOverrides, context.state.turn) ??
            definition.power ??
            0) >= 8000
        );
      })
        ? -3
        : 0;
    },
  },
];
