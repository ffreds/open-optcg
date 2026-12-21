import { type MechanicEffect, type MechanicProgram } from "../mechanics.js";

export const embarrassingLock: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "zone-count",
      player: "self",
      zone: "trash",
      operator: "gte",
      value: 10,
    },
    then: {
      kind: "choose",
      selector: {
        player: "opponent",
        zone: "board",
        category: "character",
        maxBaseCost: 5,
      },
      bind: "op15-embarrassing-lock",
      min: 0,
      max: 1,
      effect: {
        kind: "restrict",
        binding: "op15-embarrassing-lock",
        restriction: "cannot-attack",
        expiresAfterTurns: 1,
      },
    },
  },
};

export const impactDialKo: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost: 4,
  },
  bind: "op15-impact-dial-ko",
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: "op15-impact-dial-ko" },
};

export const absalomRecursion: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "trash",
      type: "Thriller Bark Pirates",
    },
    bind: "op15-absalom-recur",
    min: 0,
    max: 1,
    effect: {
      kind: "move",
      binding: "op15-absalom-recur",
      to: { player: "self", zone: "hand" },
    },
  },
};
