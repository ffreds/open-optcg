import type { ReactionRule } from "../reaction-rules.js";

export const op10ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP10-042",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      movedType: "Dressrosa",
      movedOwner: "self",
    },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: true,
    optionalActivation: true,
    maxHandSize: 5,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
  {
    cardNumber: "OP10-003",
    controller: "leader",
    signal: { kind: "event-activated", activatedBy: "self" },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: true,
    program: {
      effect: { kind: "add-don", player: "self", count: 1, rested: false },
    },
  },
];
