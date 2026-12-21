import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { buffOwnCardForTurn } from "./op07-shared.js";
import { koCostAtMost } from "./op08-shared.js";
import { handRefresh, utaRestLock } from "./promo-main.js";

export const promoTriggerMechanics: SetMechanics = {
  trigger: [
    ["P-002", handRefresh],
    ["P-014", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["P-024", { effect: buffOwnCardForTurn(1_000, "p024-trigger-buff") }],
    ["P-042", { effect: koCostAtMost(4, "p042-ko") }],
    ["P-057", utaRestLock],
    [
      "P-058",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "FILM",
          },
          bind: "p058-trigger-film",
          count: "all",
          effect: {
            kind: "update",
            binding: "p058-trigger-film",
            rested: false,
          },
        },
      },
    ],
    [
      "P-106",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            koCostAtMost(2, "p106-ko"),
          ],
        },
      },
    ],
    ["P-113", { effect: koCostAtMost(3, "p113-ko") }],
    [
      "P-115",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            color: "Yellow",
            maxPower: 5_000,
            hasTrigger: true,
          },
          bind: "p115-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "p115-play" },
        },
      },
    ],
    [
      "P-155",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "P-010",
      { effect: { kind: "add-don", player: "self", count: 1, rested: false } },
    ],
    [
      "P-029",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "FILM",
                  excludeName: "Bartolomeo",
                  rested: true,
                },
                bind: "p029-wake",
                min: 0,
                max: 1,
                effect: { kind: "update", binding: "p029-wake", rested: false },
              },
            ],
          },
        },
      },
    ],
    [
      "P-079",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              type: "ODYSSEY",
              rested: true,
            },
            operator: "gte",
            value: 2,
          },
          then: { kind: "update", binding: SOURCE_BINDING, rested: false },
        },
      },
    ],
    [
      "P-106",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "life",
              position: "top",
              faceUp: false,
            },
            bind: "p106-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "update", binding: "p106-cost", faceUp: true },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "Egghead",
                    rested: true,
                  },
                  bind: "p106-wake",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "update",
                    binding: "p106-wake",
                    rested: false,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
};
