import { SOURCE_BINDING } from "../mechanics.js";
import type { ReactionRule } from "../reaction-rules.js";
import { bonneyDrawTwoTrashOne } from "./reaction-shared.js";

export const op08ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP08-046",
    controller: "board",
    signal: { kind: "card-moved", from: "board", bySource: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "if",
        condition: {
          kind: "zone-count",
          player: "opponent",
          zone: "hand",
          operator: "gte",
          value: 5,
        },
        then: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              chooser: "opponent",
              selector: { player: "opponent", zone: "hand" },
              bind: "op08-shakuyaku-bury",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op08-shakuyaku-bury",
                to: { player: "owner", zone: "deck", position: "bottom" },
              },
            },
            { kind: "rest", binding: SOURCE_BINDING },
          ],
        },
      },
    },
  },
  {
    cardNumber: "OP08-056",
    controller: "stage",
    signal: {
      kind: "card-moved",
      from: "board",
      movedTypeIncluding: "Whitebeard Pirates",
      movedOwner: "self",
    },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          { kind: "draw", player: "self", count: 1 },
          {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "op08-moby-back",
            min: 1,
            max: 1,
            effect: {
              kind: "order-to-bottom",
              binding: "op08-moby-back",
              to: { player: "self", zone: "deck", position: "top" },
              alternate: { player: "self", zone: "deck", position: "bottom" },
            },
          },
        ],
      },
    },
  },
  {
    cardNumber: "OP08-067",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: { kind: "add-don", player: "self", count: 1, rested: true },
    },
  },
  {
    cardNumber: "OP08-105",
    controller: "board",
    signal: { kind: "card-moved", from: "life", movedOwner: "opponent" },
    ownTurn: true,
    oncePerTurn: true,
    sourceAttachedDon: 1,
    program: { effect: bonneyDrawTwoTrashOne },
  },
];
