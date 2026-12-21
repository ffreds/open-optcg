import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  BROTHERS,
  digForABrother,
  hasLife,
  revealLifeAndPlayBrother,
} from "./st13-shared.js";

const withDon = (count: number, then: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: { kind: "source-attached-don", operator: "gte", value: count },
  then,
});

export const st13MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST13-001",
      {
        oncePerTurn: true,
        program: {
          effect: withDon(1, {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                minCost: 3,
                minCurrentPower: 7_000,
              },
              bind: "st13-sabo-bank",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st13-sabo-bank",
                    to: { player: "self", zone: "life", position: "top" },
                    faceUp: true,
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                    },
                    bind: "st13-sabo-buff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "st13-sabo-buff",
                      amount: 2_000,
                      expiresAfterTurns: 1,
                    },
                  },
                ],
              },
            },
          }),
        },
      },
    ],
    [
      "ST13-002",
      {
        oncePerTurn: true,
        program: {
          effect: withDon(2, {
            kind: "sequence",
            effects: [
              {
                kind: "look-at",
                player: "self",
                count: 5,
                bind: "st13-ace-dig",
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "st13-ace-dig",
                  category: "character",
                  minCost: 5,
                  maxCost: 5,
                },
                bind: "st13-ace-dig-bank",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "st13-ace-dig-bank",
                  to: { player: "self", zone: "life", position: "top" },
                  faceUp: true,
                },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "st13-ace-dig",
                },
                bind: "st13-ace-dig-rest",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "st13-ace-dig-rest",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
              },
            ],
          }),
        },
      },
    ],
    [
      "ST13-003",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: withDon(2, {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "st13-luffy-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st13-luffy-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "zone-count",
                      player: "self",
                      zone: "life",
                      operator: "lte",
                      value: 0,
                    },
                    then: {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: ["hand", "trash"],
                        category: "character",
                        minCost: 5,
                        maxCost: 5,
                      },
                      bind: "st13-luffy-bank",
                      min: 0,
                      max: 2,
                      effect: {
                        kind: "move",
                        binding: "st13-luffy-bank",
                        to: { player: "self", zone: "life", position: "top" },
                        faceUp: true,
                      },
                    },
                  },
                ],
              },
            },
          }),
        },
      },
    ],
    ...BROTHERS.map(
      (name, index) =>
        [
          ["ST13-007", "ST13-010", "ST13-014"][index]!,
          {
            oncePerTurn: false,
            requires: { lifeCards: 1 },
            program: {
              effect: revealLifeAndPlayBrother(
                name,
                `st13-${name.toLowerCase().replaceAll(".", "")}-reveal`,
                SOURCE_BINDING,
              ),
            },
          },
        ] as const,
    ),
    [
      "ST13-015",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "modify-power",
                binding: SOURCE_BINDING,
                amount: 2_000,
                expiresAfterTurns: 1,
              },
              {
                kind: "if",
                condition: hasLife,
                then: {
                  kind: "sequence",
                  effects: [
                    { kind: "draw", player: "self", count: 1 },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "life",
                        position: "top",
                      },
                      bind: "st13-luffy-burn",
                      count: 1,
                      effect: {
                        kind: "move",
                        binding: "st13-luffy-burn",
                        to: { player: "self", zone: "trash" },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
  ],
  eventMain: [
    ["ST13-019", { cost: 1, program: { effect: digForABrother("st13-bond") } }],
  ],
};
