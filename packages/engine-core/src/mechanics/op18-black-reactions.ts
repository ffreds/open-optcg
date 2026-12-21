import type { ReactionRule } from "../reaction-rules.js";

export const op18BlackReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP18-080",
    controller: "board",
    signal: {
      kind: "card-moved",
      from: "hand",
      to: "trash",
      sourceLeaderName: "Marshall.D.Teach",
    },
    ownTurn: true,
    oncePerTurn: true,
    condition: {
      kind: "selector-count",
      player: "self",
      selector: {
        zone: "board",
        category: "character",
        name: "Van Augur",
        excludeSource: true,
      },
      operator: "eq",
      value: 0,
    },
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
];
