import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd, maserSaberKo } from "./shared.js";

export const op17TriggerMechanics: SetMechanics = {
  onKo: [
    ["OP10-005", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      // CR 8-4-4-1 requires placing 1 if hand has 1; split on count because exhaustive on a 2-card hand skips opponent's order choice.
      "OP17-053",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "opponent",
            selector: { zone: "hand" },
            operator: "gte",
            value: 2,
          },
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            bind: "op17-barbell-bury",
            min: 2,
            max: 2,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op17-barbell-bury",
              to: { player: "opponent", zone: "deck", position: "bottom" },
            },
          },
          else: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            bind: "op17-barbell-bury",
            min: 0,
            max: 1,
            exhaustive: true,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op17-barbell-bury",
              to: { player: "opponent", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "OP17-012",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            typeIncluding: "Whitebeard Pirates",
            minCost: 1,
            maxCost: 1,
          },
          bind: "op17-blenheim-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op17-blenheim-play" },
        },
      },
    ],
    [
      "OP17-102",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            maxPower: 4000,
            excludeName: "Charlotte Oven",
          },
          bind: "op17-oven-free-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op17-oven-free-play" },
        },
      },
    ],
    [
      // Play must stay nested in choose: an under-min choose is skipped without aborting a sibling sequence, letting Marco replay for free.
      "OP17-015",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              typeIncluding: "Whitebeard Pirates",
            },
            bind: "op17-marco-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op17-marco-cost",
                  to: { player: "self", zone: "trash" },
                },
                { kind: "play", binding: SOURCE_BINDING },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-025",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 6,
          },
          bind: "op17-building-snake-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op17-building-snake-ko" },
        },
      },
    ],
    ["OP17-026", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
  onEndOfYourTurn: [
    [
      "OP17-047",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            bind: "op17-shiki-bury",
            min: 1,
            max: 1,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op17-shiki-bury",
              to: { player: "opponent", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "OP17-031",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            typeIncluding: "Red-Haired Pirates",
            rested: true,
          },
          bind: "op17-yasopp-activate",
          min: 0,
          max: 1,
          effect: {
            kind: "update",
            binding: "op17-yasopp-activate",
            rested: false,
          },
        },
      },
    ],
  ],
  trigger: [
    [
      "OP17-076",
      { effect: donMinus(1, { kind: "draw", player: "self", count: 2 }) },
    ],
    ["OP17-102", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP17-107", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP17-101",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "op17-caribou-trigger-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op17-caribou-trigger-cost",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 5,
                  },
                  bind: "op17-caribou-trigger-ko",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "knock-out",
                    binding: "op17-caribou-trigger-ko",
                  },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP17-071", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP17-108",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 6,
          },
          bind: "op17-brulee-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op17-brulee-rest" },
        },
      },
    ],
    ["OP17-106", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP17-019",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            category: "leader",
          },
          bind: "op17-019-leader",
          count: 1,
          effect: {
            kind: "modify-power",
            binding: "op17-019-leader",
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["OP17-109", lookAndAdd(5, "op17-109-look", { type: "Big Mom Pirates" })],
    ["OP17-114", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP17-096",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "trash", type: "Elbaph" },
          bind: "op17-096-trigger-add",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op17-096-trigger-add",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    ["OP17-103", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP17-104", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP17-110", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP17-111", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      // Keep hand>=3 guard: bare choice lets opponent with <3 cards pick trash-3, silently skip under-min choose, and dodge the K.O.
      "OP17-117",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "hand",
            operator: "gte",
            value: 3,
          },
          then: {
            kind: "choice",
            chooser: "opponent",
            branches: [
              {
                id: "trash",
                label: "Trash 3 from hand",
                effect: {
                  kind: "choose",
                  selector: { player: "opponent", zone: "hand" },
                  bind: "op17-maser-saber-trash",
                  min: 3,
                  max: 3,
                  chooser: "opponent",
                  effect: {
                    kind: "move",
                    binding: "op17-maser-saber-trash",
                    to: { player: "opponent", zone: "trash" },
                  },
                },
              },
              {
                id: "decline",
                label: "Do not trash",
                effect: maserSaberKo,
              },
            ],
          },
          else: maserSaberKo,
        },
      },
    ],
  ],
};
