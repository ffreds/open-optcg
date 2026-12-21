import { SOURCE_BINDING } from "../mechanics.js";
import type { ReactionRule } from "../reaction-rules.js";
import { koalaLifeToHand } from "./reaction-shared.js";

export const op12ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP12-040",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "hand",
      to: "trash",
      movedOwner: "self",
      sourceType: "Navy",
    },
    // Both false means any turn: ownTurn and opponentTurn are restriction flags, not permission flags.
    ownTurn: false,
    opponentTurn: false,
    oncePerTurn: false,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
  {
    // Two rules share one oncePerTurn key (by cardNumber), so the clause fires at most once per turn across both triggers.
    cardNumber: "OP12-081",
    controller: "leader",
    signal: {
      kind: "card-played",
      category: "character",
      playedBy: "opponent",
      minBaseCost: 8,
    },
    ownTurn: false,
    oncePerTurn: true,
    optionalActivation: true,
    program: { effect: koalaLifeToHand },
  },
  {
    cardNumber: "OP12-081",
    controller: "leader",
    signal: {
      kind: "card-played",
      category: "character",
      playedBy: "opponent",
      bySourceCategory: "character",
    },
    ownTurn: false,
    oncePerTurn: true,
    optionalActivation: true,
    program: { effect: koalaLifeToHand },
  },
  {
    cardNumber: "OP12-099",
    controller: "board",
    signal: { kind: "card-moved", from: "life" },
    ownTurn: true,
    oncePerTurn: false,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          { kind: "draw", player: "self", count: 1 },
          {
            kind: "restrict-player",
            player: "self",
            restriction: "cannot-draw-by-effect",
            expiresAfterTurns: 0,
          },
        ],
      },
    },
  },
  {
    // Deliberate deviation from printed text: opponent-turn [Rush] expires unused and repeat grants are no-ops.
    cardNumber: "OP12-072",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "if",
        condition: { kind: "leader-has-name", player: "self", name: "Sanji" },
        then: {
          kind: "grant-keyword",
          binding: SOURCE_BINDING,
          keyword: "Rush",
          expiresAfterTurns: 0,
        },
      },
    },
  },
];
