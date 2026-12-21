import { hasCardType } from "@one-piece-sim/cards";
import { attachedDon } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st37StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST37-008",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (attachedDon(context) >= 1 ? 1_000 : 0),
    },
  },
  {
    cardNumber: "ST37-014",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        context.state.players[context.playerId].board.every((card) =>
          hasCardType(card.cardNumber, "Alabasta"),
        ),
    },
  },
];
