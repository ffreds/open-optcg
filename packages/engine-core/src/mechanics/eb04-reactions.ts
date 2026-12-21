import type { ReactionRule } from "../reaction-rules.js";

export const eb04ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "EB04-035",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "if",
        condition: {
          kind: "leader-has-type",
          player: "self",
          type: "Kid Pirates",
        },
        then: { kind: "add-don", player: "self", count: 1, rested: true },
      },
    },
  },
  {
    cardNumber: "EB04-044",
    controller: "board",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "trash",
      ko: true,
      movedOwner: "opponent",
    },
    ownTurn: true,
    oncePerTurn: true,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
];
