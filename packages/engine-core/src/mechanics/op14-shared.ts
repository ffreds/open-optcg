import {
  type MechanicCondition,
  type MechanicProgram,
  SOURCE_BINDING,
} from "../mechanics.js";

export const sourceAtFivePower: MechanicCondition = {
  kind: "source-current-power",
  operator: "gte",
  value: 5000,
};

export const costZeroOrEightPlusBody: MechanicCondition = {
  kind: "any-of",
  conditions: [
    {
      kind: "selector-count",
      player: "either",
      selector: { zone: "board", category: "character", maxCost: 0 },
      operator: "gte",
      value: 1,
    },
    {
      kind: "selector-count",
      player: "either",
      selector: { zone: "board", category: "character", minCost: 8 },
      operator: "gte",
      value: 1,
    },
  ],
};

export const kujaTriggerPlay: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "leader-has-type",
      player: "self",
      type: "Kuja Pirates",
    },
    then: { kind: "play", binding: SOURCE_BINDING },
  },
};

export const playTriggerBodyFromHand: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "hand",
      category: "character",
      maxPower: 6000,
      hasTrigger: true,
    },
    bind: "op14-trigger-body",
    min: 0,
    max: 1,
    effect: { kind: "play", binding: "op14-trigger-body" },
  },
};

// Per OP14-115 Q&A, "up to 1" allows declining (optional) and places the card face-down.
export const topDeckToLife: MechanicProgram["effect"] = {
  kind: "optional",
  effect: {
    kind: "select",
    selector: { player: "self", zone: "deck", position: "top" },
    bind: "op14-deck-to-life",
    count: "all",
    effect: {
      kind: "move",
      binding: "op14-deck-to-life",
      to: { player: "self", zone: "life", position: "top" },
    },
  },
};

export const opponentLifeToHand: MechanicProgram["effect"] = {
  kind: "select",
  selector: { player: "opponent", zone: "life", position: "top" },
  bind: "op14-life-strip",
  count: "all",
  effect: {
    kind: "move",
    binding: "op14-life-strip",
    to: { player: "opponent", zone: "hand" },
  },
};
