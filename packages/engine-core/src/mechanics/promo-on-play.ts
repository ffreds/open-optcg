import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { buffOwnCardForTurn } from "./op07-shared.js";
import { powerDebuff } from "./op08-shared.js";
import { lookAndAdd, payFromHand, restCostAtMost } from "./shared.js";
import { silenceBlockers, sortFiveDeep } from "./promo-shared.js";

export const promoOnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "P-157",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "p157-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                type: "Elbaph",
                maxCost: 4,
              },
              bind: "p157-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "p157-play" },
            },
          ),
        },
      },
    ],
    [
      "P-162",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "p162-look", { type: "Alabasta" }).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "p162-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "p162-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    ["P-063", { effect: restCostAtMost(1, "p063-rest") }],
    [
      "P-075",
      { effect: { kind: "give-rested-don", player: "self", count: 1 } },
    ],
    [
      "P-009",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "hand",
            operator: "gte",
            value: 6,
          },
          then: {
            kind: "select",
            selector: { player: "opponent", zone: "life", position: "top" },
            bind: "p009-life",
            count: 1,
            effect: {
              kind: "move",
              binding: "p009-life",
              to: { player: "opponent", zone: "hand" },
            },
          },
        },
      },
    ],
    ["P-017", { effect: powerDebuff(2_000, "p017-debuff") }],
    ["P-020", { effect: buffOwnCardForTurn(1_000, "p020-buff") }],
    [
      "P-031",
      { effect: { kind: "add-don", player: "self", count: 1, rested: true } },
    ],
    [
      "P-043",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 3,
          },
          bind: "p043-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "p043-bounce",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "P-046",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "select",
            selector: { player: "self", zone: "hand" },
            bind: "p046-hand",
            count: "all",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "order-to-bottom",
                  binding: "p046-hand",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "draw",
                  player: "self",
                  count: 0,
                  perCards: { binding: "p046-hand", each: 1 },
                },
              ],
            },
          },
        },
      },
    ],
    ["P-049", sortFiveDeep("p049-sort")],
    [
      "P-053",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 3,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 3,
            },
            bind: "p053-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "p053-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "P-055",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "p055-cost",
            2,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "p055-bury",
              chooser: "opponent",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "p055-bury",
                to: { player: "owner", zone: "deck", position: "bottom" },
              },
            },
          ),
        },
      },
    ],
    [
      "P-056",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 2,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 2 },
                {
                  kind: "choose",
                  selector: {
                    player: "either",
                    zone: "board",
                    category: "character",
                    maxCost: 5,
                  },
                  bind: "p056-bounce",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "p056-bounce",
                    to: { player: "owner", zone: "hand" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "P-082",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Cross Guild",
              },
              {
                kind: "leader-type-including",
                player: "self",
                text: "Baroque Works",
              },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 2_000,
            },
            bind: "p082-bury",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "p082-bury",
              to: { player: "owner", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "P-091",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            maxCost: 5,
            anyOf: [{ type: "Neptunian" }, { type: "Fish-Man Island" }],
          },
          bind: "p091-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "p091-play" },
        },
      },
    ],
    ["P-097", { effect: silenceBlockers }],
    [
      "P-098",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "board", category: "character", minCost: 5 },
            operator: "lte",
            value: 4,
          },
          then: {
            kind: "move",
            binding: SOURCE_BINDING,
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "P-102",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Straw Hat Crew",
          },
          then: { kind: "activate-don", player: "self", count: 2 },
        },
      },
    ],
    [
      "P-103",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "p103-back",
              min: 2,
              max: 2,
              effect: {
                kind: "order-to-bottom",
                binding: "p103-back",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
            {
              kind: "attach-don",
              player: "self",
              from: "rested",
              count: 1,
              target: "leader",
            },
          ],
        },
      },
    ],
    [
      "P-107",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              {
                kind: "field-don",
                player: "self",
                operator: "gte",
                value: 10,
              },
              {
                kind: "field-don",
                player: "opponent",
                operator: "gte",
                value: 10,
              },
            ],
          },
          then: {
            kind: "select",
            selector: { player: "self", zone: [], includeLeader: true },
            bind: "p107-leader",
            count: 1,
            effect: {
              kind: "modify-power",
              binding: "p107-leader",
              amount: 2_000,
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "P-112",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Nami",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "attach-don",
                player: "self",
                from: "rested",
                count: 1,
                target: "leader",
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  maxCost: 2,
                },
                bind: "p112-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "p112-play" },
              },
            ],
          },
        },
      },
    ],
    [
      "P-115",
      { effect: { kind: "give-rested-don", player: "self", count: 1 } },
    ],
    ["P-072", { effect: restCostAtMost(4, "p072-rest") }],
    [
      "P-084",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Cross Guild",
            maxCost: 6,
          },
          bind: "p084-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "p084-play" },
        },
      },
    ],
    [
      "P-093",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don-versus",
            player: "self",
            operator: "lte",
          },
          then: { kind: "add-don", player: "self", count: 1, rested: true },
        },
      },
    ],
    [
      "P-152",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: { player: "self", zone: "board", includeLeader: true },
              bind: "p152-team",
              count: "all",
              effect: {
                kind: "modify-power",
                binding: "p152-team",
                amount: 2000,
                expiresAfterTurns: 0,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCurrentPower: 3000,
              },
              bind: "p152-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "p152-ko" },
            },
          ],
        },
      },
    ],
    [
      "P-153",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "p153-debuff",
          min: 0,
          max: 2,
          effect: {
            kind: "modify-power",
            binding: "p153-debuff",
            amount: -3000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "P-154",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-name",
                player: "self",
                name: "Portgas.D.Ace",
              },
              { kind: "active-don", player: "self", operator: "gte", value: 3 },
            ],
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 3 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    name: "Portgas.D.Ace",
                    maxPower: 8000,
                  },
                  bind: "p154-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "p154-play" },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  onKo: [
    ["P-072", { effect: restCostAtMost(4, "p072-ko-rest") }],
    [
      "P-030",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 3,
          },
          bind: "p030-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "p030-bury",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "P-071",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "move",
            binding: SOURCE_BINDING,
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
  ],
};
