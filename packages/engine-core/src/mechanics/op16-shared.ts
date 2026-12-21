import { type MechanicEffect, type MechanicProgram } from "../mechanics.js";
import { payFromHand } from "./shared.js";

export const powerEightThousand = {
  category: "character",
  minPower: 8000,
  maxPower: 8000,
} as const;

export const revealEightThousand = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    // Nest payoff inside choose: engine skips an unpayable choose and continues any outer sequence, which would grant a free payoff.
    effect: {
      kind: "choose",
      selector: { ...powerEightThousand, player: "self", zone: "hand" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [{ kind: "reveal", binding: bind }, effect],
      },
    },
  },
});

export const trashEightThousand = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: payFromHand(
      { ...powerEightThousand, player: "self", zone: "hand" },
      bind,
      1,
      effect,
    ),
  },
});
