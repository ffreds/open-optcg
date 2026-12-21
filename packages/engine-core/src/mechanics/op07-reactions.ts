import type { ReactionRule } from "../reaction-rules.js";
import { drawOneTrashOne } from "./reaction-shared.js";

export const op07ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP07-031",
    controller: "board",
    signal: { kind: "card-rested", restedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: { effect: drawOneTrashOne },
  },
  {
    cardNumber: "OP07-038",
    controller: "leader",
    signal: { kind: "card-moved", from: "board", bySource: "self" },
    ownTurn: true,
    oncePerTurn: true,
    optionalActivation: true,
    maxHandSize: 5,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
];
