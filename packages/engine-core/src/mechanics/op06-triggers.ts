import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { buffOwnCardForTurn, restCostAtMost } from "./op07-shared.js";
import {
  battleShield,
  killingTime,
  murakumoSword,
  negativeHollow,
  sharkArrows,
} from "./op06-main.js";
import {
  buryOpponentCostAtMost,
  filmSearch,
  koPowerAtMost,
  playSelfWhenBehind,
  playSelfWhenOpponentBehind,
  trashFromHand,
} from "./op06-shared.js";
import { SOURCE_BINDING } from "../mechanics.js";
import { asOnPlayTrigger, paidToHand } from "./shared.js";

export const op06TriggerMechanics: SetMechanics = {
  trigger: [
    ["OP06-013", asOnPlayTrigger(filmSearch)],
    ["OP06-018", { effect: koPowerAtMost(5_000, "op06-gatling-trigger") }],
    ["OP06-019", { effect: koPowerAtMost(4_000, "op06-water-stream-trigger") }],
    ["OP06-023", { effect: restCostAtMost(4, "op06-arlong-trigger") }],
    [
      "OP06-031",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
            maxCost: 3,
          },
          bind: "op06-hatchan",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op06-hatchan" },
        },
      },
    ],
    ["OP06-039", { effect: killingTime }],
    ["OP06-040", { effect: sharkArrows }],
    ["OP06-056", { effect: murakumoSword }],
    ["OP06-097", { effect: negativeHollow }],
    ["OP06-041", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP06-057",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            minCost: 2,
            maxCost: 2,
          },
          bind: "op06-tears-trigger",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op06-tears-trigger" },
        },
      },
    ],
    [
      "OP06-058",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 5,
          },
          bind: "op06-gravity-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op06-gravity-trigger",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      // Bandai OP15-066 Q&A 1: all 5 must go to one end (top or bottom), not split; order-to-bottom alternate enforces this.
      "OP06-059",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "op06-white-snake-look",
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op06-white-snake-look",
              },
              bind: "op06-white-snake-order",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "op06-white-snake-order",
                to: { player: "self", zone: "deck", position: "bottom" },
                alternate: { player: "self", zone: "deck", position: "top" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP06-077",
      { effect: buryOpponentCostAtMost(4, "op06-black-bug-trigger") },
    ],
    ["OP06-078", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP06-116", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP06-095",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            trashFromHand(1, "op06-asgard-trigger"),
          ],
        },
      },
    ],
    [
      "OP06-096",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "top" },
            bind: "op06-nothing-trigger-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op06-nothing-trigger-cost",
                  to: { player: "self", zone: "hand" },
                },
                paidToHand("op06-nothing-trigger-cost", [battleShield]),
              ],
            },
          },
        },
      },
    ],
    ["OP06-100", playSelfWhenOpponentBehind],
    ["OP06-103", playSelfWhenOpponentBehind],
    ["OP06-112", playSelfWhenOpponentBehind],
    ["OP06-102", playSelfWhenBehind],
    ["OP06-111", playSelfWhenBehind],
    ["OP06-101", { effect: koCostAtMost(5, "op06-onami-trigger") }],
    [
      "OP06-108",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            type: "Land of Wano",
          },
          bind: "op06-hitetsu",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op06-hitetsu",
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
  onKo: [
    ["OP06-027", { effect: restCostAtMost(3, "op06-gyro") }],
    [
      "OP06-036",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 4,
          },
          bind: "op06-ryuma-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op06-ryuma-ko" },
        },
      },
    ],
    [
      "OP06-053",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op06-saul",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op06-saul",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "OP06-082",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Thriller Bark Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              trashFromHand(2, "op06-inuppe-ko"),
            ],
          },
        },
      },
    ],
    ["OP06-084", { effect: buffOwnCardForTurn(1_000, "op06-jigoro") }],
    ["OP06-089", { effect: { kind: "trash-top", player: "self", count: 3 } }],
  ],
};
