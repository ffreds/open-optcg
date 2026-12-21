import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";
import { addDonRested } from "./op07-shared.js";
import { powerDebuff } from "./op08-shared.js";
import { filmCard, lifeTopToHand, newFishManLeader } from "./op06-shared.js";

const withDon = (count: number, then: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: { kind: "source-attached-don", operator: "gte", value: count },
  then,
});

const shuraiyaCopy: MechanicEffect = {
  kind: "sequence",
  effects: [
    {
      kind: "select",
      selector: { player: "opponent", zone: [], includeLeader: true },
      bind: "op06-shuraiya-leader",
      count: 1,
      effect: {
        kind: "copy-power",
        from: "op06-shuraiya-leader",
        to: SOURCE_BINDING,
        base: true,
        expiresAfterTurns: 1,
      },
    },
  ],
};

export const op06BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "OP06-001",
      {
        oncePerTurn: false,
        requires: { handCardsMatching: { match: filmCard, count: 1 } },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { ...filmCard, player: "self", zone: "hand" },
              "op06-uta-cost",
              1,
              {
                kind: "sequence",
                effects: [powerDebuff(2_000, "op06-uta"), addDonRested],
              },
            ),
          },
        },
      },
    ],
    [
      "OP06-006",
      {
        oncePerTurn: false,
        program: {
          effect: withDon(1, {
            kind: "sequence",
            effects: [
              {
                kind: "modify-power",
                binding: SOURCE_BINDING,
                amount: 1_000,
                expiresAfterTurns: 1,
              },
              {
                kind: "at-end-of-turn-effect",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "FILM",
                  },
                  bind: "op06-saga-price",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op06-saga-price",
                    to: { player: "self", zone: "trash" },
                  },
                },
              },
            ],
          }),
        },
      },
    ],
    ["OP06-009", { oncePerTurn: true, program: { effect: shuraiyaCopy } }],
    [
      "OP06-028",
      {
        oncePerTurn: false,
        program: {
          effect: withDon(1, {
            kind: "if",
            condition: newFishManLeader,
            then: {
              kind: "sequence",
              effects: [
                { kind: "activate-don", player: "self", count: 1 },
                {
                  kind: "modify-power",
                  binding: SOURCE_BINDING,
                  amount: 1_000,
                  expiresAfterTurns: 0,
                },
                lifeTopToHand,
              ],
            },
          }),
        },
      },
    ],
    [
      "OP06-029",
      {
        oncePerTurn: true,
        program: {
          effect: withDon(1, {
            kind: "if",
            condition: newFishManLeader,
            then: {
              kind: "sequence",
              effects: [
                { kind: "update", binding: SOURCE_BINDING, rested: false },
                {
                  kind: "modify-power",
                  binding: SOURCE_BINDING,
                  amount: 1_000,
                  expiresAfterTurns: 0,
                },
                lifeTopToHand,
              ],
            },
          }),
        },
      },
    ],
    [
      "OP06-030",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: newFishManLeader,
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "restrict",
                  binding: SOURCE_BINDING,
                  restriction: "battle-ko-immune",
                  expiresAfterTurns: 1,
                },
                {
                  kind: "modify-power",
                  binding: SOURCE_BINDING,
                  amount: 2_000,
                  expiresAfterTurns: 1,
                },
                lifeTopToHand,
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-055",
      {
        oncePerTurn: false,
        program: {
          effect: withDon(2, {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 4,
            },
            then: { kind: "disable-blockers" },
          }),
        },
      },
    ],
    [
      "OP06-080",
      {
        oncePerTurn: false,
        requires: { activeDon: 2, handCards: 1 },
        program: {
          effect: withDon(1, {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 2 },
                payFromHand(
                  { player: "self", zone: "hand" },
                  "op06-moria-leader-cost",
                  1,
                  {
                    kind: "sequence",
                    effects: [
                      { kind: "trash-top", player: "self", count: 2 },
                      {
                        kind: "choose",
                        selector: {
                          player: "self",
                          zone: "trash",
                          category: "character",
                          type: "Thriller Bark Pirates",
                          maxCost: 4,
                        },
                        bind: "op06-moria-leader",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "play",
                          binding: "op06-moria-leader",
                        },
                      },
                    ],
                  },
                ),
              ],
            },
          }),
        },
      },
    ],
    [
      "OP06-100",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: withDon(2, {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op06-inuarashi-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCostFromZoneCount: { player: "opponent", zone: "life" },
                },
                bind: "op06-inuarashi",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op06-inuarashi" },
              },
            ),
          }),
        },
      },
    ],
    [
      // Bandai OP06-103 Q&A 1: 0 power is exact after DON!! (negative-power bodies are ineligible), and Life card enters face-up.
      "OP06-103",
      {
        oncePerTurn: false,
        requires: { handCards: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op06-kawamatsu-cost",
              2,
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  minCurrentPower: 0,
                  maxCurrentPower: 0,
                },
                bind: "op06-kawamatsu",
                min: 0,
                max: 1,
                effect: {
                  kind: "choice",
                  branches: [
                    {
                      id: "life-top",
                      label: "Put it on top of Life",
                      effect: {
                        kind: "move",
                        binding: "op06-kawamatsu",
                        to: { player: "owner", zone: "life", position: "top" },
                        faceUp: true,
                      },
                    },
                    {
                      id: "life-bottom",
                      label: "Add it to the bottom of your Life cards",
                      effect: {
                        kind: "move",
                        binding: "op06-kawamatsu",
                        to: {
                          player: "owner",
                          zone: "life",
                          position: "bottom",
                        },
                        faceUp: true,
                      },
                    },
                  ],
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP06-112",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op06-raizo-cost",
              1,
              { kind: "rest-don", player: "opponent", count: 1 },
            ),
          },
        },
      },
    ],
  ],
  onBlock: [
    ["OP06-009", { oncePerTurn: true, program: { effect: shuraiyaCopy } }],
  ],
  onOpponentAttack: [
    [
      "OP06-014",
      {
        oncePerTurn: false,
        requires: { handCardsMatching: { match: filmCard, count: 1 } },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { ...filmCard, player: "self", zone: "hand" },
              bind: "op06-ratchet",
              min: 1,
              max: 10,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op06-ratchet",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "battle-power",
                    player: "self",
                    amount: 1_000,
                    perCard: "op06-ratchet",
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
};
