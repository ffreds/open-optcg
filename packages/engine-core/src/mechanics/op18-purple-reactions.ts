import type { ReactionRule } from "../reaction-rules.js";
import { drawAndDiscard } from "./shared.js";

export const op18PurpleReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP18-060",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "trash",
      to: "board",
      movedOwner: "self",
    },
    ownTurn: false,
    oncePerTurn: true,
    program: { effect: drawAndDiscard(2, 1, "op18-060-discard") },
  },
];
