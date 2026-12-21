import type { ReactionRule } from "../reaction-rules.js";
import { deckTopToLife } from "./eb05-shared.js";

export const eb05ReactionRules: readonly ReactionRule[] = [
  {
    // Printed [Blocker] check holds even if negated (EB05-010#1); mandatory reaction spends Once Per Turn even if choosing 0 (ST10-014#2).
    cardNumber: "EB05-010",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "trash",
      ko: true,
      movedOwner: "self",
      movedAttribute: "Wisdom",
      movedLacksKeyword: "Blocker",
    },
    ownTurn: false,
    oncePerTurn: true,
    program: { effect: deckTopToLife("eb05-010-life") },
  },
];
