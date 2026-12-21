import { SOURCE_BINDING } from "../mechanics.js";
import type { ReactionRule } from "../reaction-rules.js";
import { drawOneTrashOne } from "./reaction-shared.js";

export const st10ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "ST10-006",
    controller: "board",
    signal: { kind: "blocker-activated", activatedBy: "opponent" },
    ownTurn: false,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCurrentPower: 8_000,
        },
        bind: "st10-luffy-ko",
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: "st10-luffy-ko" },
      },
    },
  },
  {
    cardNumber: "ST10-007",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          rested: true,
          maxCost: 3,
        },
        bind: "st10-killer-ko",
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: "st10-killer-ko" },
      },
    },
  },
  {
    cardNumber: "ST10-011",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "modify-power",
        binding: SOURCE_BINDING,
        amount: 2_000,
        expiresAfterTurns: 1,
      },
    },
  },
  {
    cardNumber: "ST10-014",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: false,
    oncePerTurn: true,
    program: { effect: drawOneTrashOne },
  },
];
