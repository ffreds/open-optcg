import type { ReactionRule } from "../reaction-rules.js";

export const op18RedReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP18-001",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "trash",
      ko: true,
      movedOwner: "self",
      movedType: "Alabasta",
    },
    ownTurn: false,
    oncePerTurn: true,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
];
