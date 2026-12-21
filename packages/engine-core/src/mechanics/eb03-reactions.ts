import type { ReactionRule } from "../reaction-rules.js";

export const eb03ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "EB03-033",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "if",
        condition: {
          kind: "leader-has-type",
          player: "self",
          type: "Big Mom Pirates",
        },
        then: { kind: "add-don", player: "self", count: 1, rested: true },
      },
    },
  },
];
