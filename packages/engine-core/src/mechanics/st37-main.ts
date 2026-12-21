import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";
import { powerDebuff } from "./op08-shared.js";
import { ALABASTA_LEADER, ONLY_ALABASTA_CHARACTERS } from "./st37-shared.js";

export const st37MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST37-005",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "move",
                binding: SOURCE_BINDING,
                to: { player: "self", zone: "trash" },
              },
              {
                kind: "if",
                condition: ALABASTA_LEADER,
                then: powerDebuff(2_000, "st37-005-debuff"),
              },
            ],
          },
        },
      },
    ],
    [
      "ST37-007",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "st37-007-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCurrentPower: 10_000,
              },
              bind: "st37-007-negate",
              min: 0,
              max: 1,
              already: "negated",
              effect: {
                kind: "negate",
                binding: "st37-007-negate",
                expiresAfterTurns: 0,
              },
            },
          ),
        },
      },
    ],
    [
      "ST37-013",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "st37-013-cost",
            1,
            {
              kind: "sequence",
              effects: [
                { kind: "give-rested-don", player: "self", count: 1 },
                {
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "opponent",
                    zone: "hand",
                    operator: "gte",
                    value: 5,
                  },
                  then: {
                    kind: "choose",
                    selector: { player: "opponent", zone: "hand" },
                    chooser: "opponent",
                    bind: "st37-013-opp-trash",
                    min: 1,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "st37-013-opp-trash",
                      to: { player: "owner", zone: "trash" },
                    },
                  },
                },
              ],
            },
          ),
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST37-016",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: ALABASTA_LEADER,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxPower: 3_000,
              },
              bind: "st37-016-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "st37-016-ko" },
            },
          },
        },
      },
    ],
    [
      "ST37-017",
      {
        cost: 6,
        program: {
          effect: {
            kind: "if",
            condition: ONLY_ALABASTA_CHARACTERS,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxPower: 10_000,
              },
              bind: "st37-017-trash",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "st37-017-trash",
                to: { player: "owner", zone: "trash" },
              },
            },
          },
        },
      },
    ],
  ],
};
