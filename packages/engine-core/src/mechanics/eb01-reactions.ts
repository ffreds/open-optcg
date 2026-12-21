import type { ReactionRule } from "../reaction-rules.js";
import { drawOneTrashOne } from "./reaction-shared.js";

export const eb01ReactionRules: readonly ReactionRule[] = [
  {
    // Bandai Q&A EB01-047#1: Laboon's own K.O. triggers this clause (answersOwnExit), and it applies to any Character on either turn.
    cardNumber: "EB01-047",
    controller: "board",
    signal: { kind: "card-moved", from: "board", to: "trash", ko: true },
    ownTurn: false,
    oncePerTurn: true,
    answersOwnExit: true,
    program: { effect: drawOneTrashOne },
  },
];
