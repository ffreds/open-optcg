import { paidToHand } from "./shared.js";
import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  BROTHERS,
  digForABrother,
  readLifeAndBankOne,
  trashLifeFor,
} from "./st13-shared.js";

export const st13OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST13-004",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: { player: "self", zone: "deck", position: "top" },
              bind: "st13-newgate-bank",
              count: 1,
              effect: {
                kind: "move",
                binding: "st13-newgate-bank",
                to: { player: "self", zone: "life", position: "top" },
              },
            },
            readLifeAndBankOne("st13-newgate-read"),
          ],
        },
      },
    ],
    [
      "ST13-005",
      {
        effect: trashLifeFor("st13-ivankov-cost", {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            minCost: 5,
            maxCost: 5,
          },
          bind: "st13-ivankov-bank",
          min: 0,
          max: 1,
          effect: {
            kind: "sequence",
            effects: [
              { kind: "reveal", binding: "st13-ivankov-bank" },
              {
                kind: "move",
                binding: "st13-ivankov-bank",
                to: { player: "self", zone: "life", position: "top" },
              },
            ],
          },
        }),
      },
    ],
    [
      "ST13-006",
      {
        effect: {
          kind: "sequence",
          effects: BROTHERS.map((name) => ({
            kind: "choose" as const,
            selector: {
              player: "self" as const,
              zone: "hand" as const,
              category: "character",
              name,
              minCost: 2,
              maxCost: 2,
            },
            bind: `st13-dadan-${name.toLowerCase().replaceAll(".", "")}`,
            min: 0,
            max: 1,
            effect: {
              kind: "play" as const,
              binding: `st13-dadan-${name.toLowerCase().replaceAll(".", "")}`,
            },
          })),
        },
      },
    ],
    [
      "ST13-008",
      {
        effect: trashLifeFor("st13-sabo-ko-cost", {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 5,
          },
          bind: "st13-sabo-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st13-sabo-ko" },
        }),
      },
    ],
    [
      "ST13-009",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "life", faceUp: true },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", faceUp: true },
              bind: "st13-shanks-hide",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "update",
                    binding: "st13-shanks-hide",
                    faceUp: false,
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "zone-count",
                      player: "opponent",
                      zone: "hand",
                      operator: "gte",
                      value: 7,
                    },
                    then: {
                      kind: "select",
                      selector: {
                        player: "opponent",
                        zone: "life",
                        position: "top",
                      },
                      bind: "st13-shanks-burn",
                      count: 1,
                      effect: {
                        kind: "move",
                        binding: "st13-shanks-burn",
                        to: { player: "owner", zone: "trash" },
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "ST13-011",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "ST13-012",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "st13-makino-take",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st13-makino-take",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("st13-makino-take", [
                    {
                      kind: "look-at",
                      player: "self",
                      count: "all",
                      bind: "st13-makino-read",
                      zone: "life",
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "life",
                        binding: "st13-makino-read",
                      },
                      bind: "st13-makino-order",
                      count: "all",
                      effect: {
                        kind: "order-to-bottom",
                        binding: "st13-makino-order",
                        to: {
                          player: "self",
                          zone: "life",
                          position: "bottom",
                        },
                      },
                    },
                  ]),
                ],
              },
            },
          },
        },
      },
    ],
    ["ST13-013", { effect: digForABrother("st13-garp") }],
    ["ST13-016", { effect: readLifeAndBankOne("st13-yamato-read") }],
  ],
};
