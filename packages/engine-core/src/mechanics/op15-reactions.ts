import type { ReactionRule } from "../reaction-rules.js";
import { op15LuffyReveal } from "./reaction-shared.js";

export const op15ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP15-119",
    controller: "board",
    signal: { kind: "blocker-activated", activatedBy: "opponent" },
    ownTurn: false,
    oncePerTurn: false,
    program: { effect: op15LuffyReveal },
  },
  {
    cardNumber: "OP15-119",
    controller: "board",
    signal: { kind: "event-activated", activatedBy: "opponent" },
    ownTurn: false,
    oncePerTurn: false,
    program: { effect: op15LuffyReveal },
  },
];
