import { SOURCE_BINDING } from "../mechanics.js";
import type { ReactionRule } from "../reaction-rules.js";

export const op09ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP09-061",
    controller: "leader",
    signal: { kind: "don-returned", returnedBy: "self", minCount: 2 },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          { kind: "add-don", player: "self", count: 1, rested: false },
          { kind: "add-don", player: "self", count: 1, rested: true },
        ],
      },
    },
  },
  {
    cardNumber: "OP09-074",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "choose",
        selector: { player: "self", zone: "board", includeLeader: true },
        bind: "op09-bepo-buff",
        min: 0,
        max: 1,
        effect: {
          kind: "modify-power",
          binding: "op09-bepo-buff",
          amount: 1_000,
          expiresAfterTurns: 0,
        },
      },
    },
  },
  {
    cardNumber: "OP09-080",
    controller: "stage",
    signal: {
      kind: "card-moved",
      from: "board",
      movedType: "Straw Hat Crew",
      movedOwner: "self",
    },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: false,
    program: {
      effect: {
        kind: "if",
        condition: {
          kind: "selector-count",
          player: "self",
          selector: { zone: "stage", rested: false },
          operator: "gte",
          value: 1,
        },
        then: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              { kind: "add-don", player: "self", count: 1, rested: true },
            ],
          },
        },
      },
    },
  },
];
