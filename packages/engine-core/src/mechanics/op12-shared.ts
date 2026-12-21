import { type MechanicEffect, type MechanicProgram } from "../mechanics.js";

export const revealTwoEvents = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", zone: "hand", category: "event" },
      bind,
      min: 2,
      max: 2,
      effect: {
        kind: "sequence",
        effects: [{ kind: "reveal", binding: bind }, effect],
      },
    },
  },
});
