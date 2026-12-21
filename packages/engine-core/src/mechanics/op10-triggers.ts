import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { op10EventPrograms } from "./op10-main.js";
import { donMinus, lookAndAdd, payFromHand } from "./shared.js";

const drawTwoTrashOne = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 2 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: bind,
        to: { player: "self", zone: "trash" },
      },
    },
  ],
});

const restOpponentUpToCost = (cost: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost: cost,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

export const op10TriggerMechanics: SetMechanics = {
  onKo: [
    [
      "OP10-035",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
            maxCost: 5,
            canRest: true,
          },
          bind: "op10-brook-ko-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op10-brook-ko-rest" },
        },
      },
    ],
    [
      "OP10-055",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 4,
          },
          bind: "op10-marco-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op10-marco-bounce",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP10-062",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Donquixote Pirates",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "event",
              color: "Purple",
            },
            bind: "op10-violet-recur",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op10-violet-recur",
              to: { player: "self", zone: "hand" },
            },
          },
        }),
      },
    ],
    [
      "OP10-090",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "Dressrosa",
            maxCost: 3,
            excludeSource: true,
          },
          bind: "op10-franky-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "play",
            binding: "op10-franky-recur",
            rested: true,
          },
        },
      },
    ],
    [
      "OP10-106",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Supernovas",
          },
          then: lookAndAdd(3, "op10-killer-look", {
            anyOf: [{ type: "Supernovas" }, { type: "Kid Pirates" }],
          }).effect,
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP10-003",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              type: "Donquixote Pirates",
              minCurrentPower: 6_000,
            },
            operator: "gte",
            value: 1,
          },
          then: { kind: "activate-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP10-037",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "ODYSSEY",
            rested: true,
          },
          bind: "op10-lim-active",
          min: 0,
          max: 1,
          effect: { kind: "update", binding: "op10-lim-active", rested: false },
        },
      },
    ],
    [
      "OP10-072",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 7,
          },
          then: { kind: "activate-don", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP10-112",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op10-kid-end-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op10-kid-end-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
  ],
  trigger: [
    [
      "OP10-018",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", includeLeader: true },
          bind: "op10-igloo-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op10-igloo-trigger",
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP10-020",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 3_000,
          },
          bind: "op10-ufo-trigger-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op10-ufo-trigger-ko" },
        },
      },
    ],
    [
      "OP10-039",
      { effect: restOpponentUpToCost(5, "op10-twister-trigger-rest") },
    ],
    [
      "OP10-041",
      { effect: restOpponentUpToCost(4, "op10-radio-trigger-rest") },
    ],
    ["OP10-059", op10EventPrograms["OP10-059"]!],
    ["OP10-060", op10EventPrograms["OP10-060"]!],
    [
      "OP10-061",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op10-bagworm-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op10-bagworm-trigger",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP10-079",
      { effect: { kind: "add-don", player: "self", count: 1, rested: false } },
    ],
    [
      "OP10-080",
      { effect: { kind: "add-don", player: "self", count: 1, rested: false } },
    ],
    [
      "OP10-096",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            type: "The Seven Warlords of the Sea",
            maxCost: 4,
          },
          bind: "op10-warlords-trigger-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op10-warlords-trigger-ko" },
        },
      },
    ],
    ["OP10-097", { effect: drawTwoTrashOne("op10-rhino-trigger-discard") }],
    [
      "OP10-098",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: [],
                includeLeader: true,
              },
              bind: "op10-liberation-negate-leader",
              min: 0,
              max: 1,
              effect: {
                kind: "negate",
                binding: "op10-liberation-negate-leader",
                expiresAfterTurns: 0,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op10-liberation-negate-character",
              min: 0,
              max: 1,
              effect: {
                kind: "negate",
                binding: "op10-liberation-negate-character",
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
    [
      "OP10-100",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Revolutionary Army",
              },
              { kind: "combined-life", operator: "lte", value: 5 },
            ],
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "OP10-110",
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
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "OP10-113",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op10-zoro-trigger-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Supernovas",
              },
              then: { kind: "play", binding: SOURCE_BINDING },
            },
          ),
        },
      },
    ],
    [
      "OP10-115",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCostFromZoneCount: { player: "opponent", zone: "life" },
          },
          bind: "op10-meet-again-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op10-meet-again-ko" },
        },
      },
    ],
    ["OP10-116", { effect: drawTwoTrashOne("op10-damned-trigger-discard") }],
    ["OP10-117", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
};
