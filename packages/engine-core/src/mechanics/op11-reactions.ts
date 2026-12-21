import type { ReactionRule } from "../reaction-rules.js";
import { camieTrashBothLives } from "./reaction-shared.js";

export const op11ReactionRules: readonly ReactionRule[] = [
  {
    // Bandai OP11-012 Q&A 2/3: fires after the Event resolves, so a Counter K.O.ing a Character or Franky resolves before the +2000.
    cardNumber: "OP11-012",
    controller: "board",
    signal: { kind: "event-activated", activatedBy: "opponent" },
    ownTurn: true,
    oncePerTurn: true,
    oncePerCopy: true,
    program: {
      effect: {
        kind: "select",
        selector: { player: "self", zone: "board", category: "character" },
        bind: "op11-franky-buff",
        count: "all",
        effect: {
          kind: "modify-power",
          binding: "op11-franky-buff",
          amount: 2_000,
          expiresAfterTurns: 0,
        },
      },
    },
  },
  {
    // OP11-102 splits Event and Trigger into two rules, relying on once-per-turn being keyed by cardNumber so only one fires.
    cardNumber: "OP11-102",
    controller: "board",
    signal: { kind: "event-activated", activatedBy: "opponent" },
    ownTurn: true,
    oncePerTurn: true,
    optionalActivation: true,
    program: { effect: camieTrashBothLives },
  },
  {
    cardNumber: "OP11-102",
    controller: "board",
    signal: { kind: "trigger-activated" },
    ownTurn: true,
    oncePerTurn: true,
    optionalActivation: true,
    program: { effect: camieTrashBothLives },
  },
  {
    cardNumber: "OP11-077",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "choose",
        selector: {
          player: "self",
          zone: "board",
          category: "character",
          type: "Big Mom Pirates",
        },
        bind: "op11-randolph-target",
        min: 0,
        max: 1,
        effect: {
          kind: "modify-cost",
          binding: "op11-randolph-target",
          amount: 2,
          expiresAfterTurns: 1,
        },
      },
    },
  },
  {
    cardNumber: "OP11-041",
    controller: "leader",
    signal: { kind: "card-moved", from: "life" },
    ownTurn: true,
    oncePerTurn: true,
    optionalActivation: true,
    maxHandSize: 7,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
];
