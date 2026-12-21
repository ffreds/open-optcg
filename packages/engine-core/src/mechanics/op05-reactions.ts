import { SOURCE_BINDING } from "../mechanics.js";
import type { ReactionRule } from "../reaction-rules.js";

export const op05ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP05-053",
    controller: "board",
    signal: { kind: "card-drawn", drawnBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "modify-power",
        binding: SOURCE_BINDING,
        amount: 2_000,
        expiresAfterTurns: 0,
      },
    },
  },
  {
    cardNumber: "OP05-074",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: { kind: "add-don", player: "self", count: 1, rested: false },
    },
  },
  {
    // condition runs before oncePerTurn is spent, so losing Life above 0 does not burn the turn's reprieve.
    cardNumber: "OP05-098",
    controller: "leader",
    signal: { kind: "card-moved", from: "life", movedOwner: "self" },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: true,
    condition: {
      kind: "zone-count",
      player: "self",
      zone: "life",
      operator: "eq",
      value: 0,
    },
    program: {
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "select",
            selector: { player: "self", zone: "deck", position: "top" },
            bind: "op05-enel-leader-life",
            count: 1,
            effect: {
              kind: "move",
              binding: "op05-enel-leader-life",
              to: { player: "self", zone: "life", position: "top" },
            },
          },
          {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "op05-enel-leader-trash",
            min: 1,
            max: 1,
            effect: {
              kind: "move",
              binding: "op05-enel-leader-trash",
              to: { player: "self", zone: "trash" },
            },
          },
        ],
      },
    },
  },
  {
    cardNumber: "OP05-107",
    controller: "board",
    signal: {
      kind: "card-moved",
      from: "life",
      to: "hand",
      movedOwner: "self",
    },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "modify-power",
        binding: SOURCE_BINDING,
        amount: 2_000,
        expiresAfterTurns: 0,
      },
    },
  },
  {
    cardNumber: "OP05-109",
    controller: "board",
    signal: { kind: "trigger-activated" },
    ownTurn: false,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          { kind: "draw", player: "self", count: 2 },
          {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "op05-pagaya-trash",
            min: 2,
            max: 2,
            effect: {
              kind: "move",
              binding: "op05-pagaya-trash",
              to: { player: "self", zone: "trash" },
            },
          },
        ],
      },
    },
  },
];
