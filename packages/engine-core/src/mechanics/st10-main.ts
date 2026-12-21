import { type SetMechanics } from "./registry.js";
import { donMinus } from "./shared.js";
import { rampActive, rampRested } from "./st10-shared.js";

export const st10MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST10-001",
      {
        oncePerTurn: true,
        requires: { fieldDon: 3 },
        program: {
          effect: donMinus(3, {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCurrentPower: 3_000,
                },
                bind: "st10-law-bounce",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "st10-law-bounce",
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  maxCost: 4,
                },
                bind: "st10-law-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "st10-law-play" },
              },
            ],
          }),
        },
      },
    ],
    [
      "ST10-002",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "any-of",
              conditions: [
                {
                  kind: "field-don",
                  player: "self",
                  operator: "lte",
                  value: 0,
                },
                {
                  kind: "field-don",
                  player: "self",
                  operator: "gte",
                  value: 8,
                },
              ],
            },
            then: rampActive,
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST10-016",
      {
        cost: 5,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 7_000,
            },
            bind: "st10-gatling-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "st10-gatling-ko" },
          },
        },
      },
    ],
    [
      "ST10-017",
      {
        cost: 3,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 2,
                  canRest: true,
                },
                bind: "st10-punk-vise-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "st10-punk-vise-rest" },
              },
              rampRested,
            ],
          },
        },
      },
    ],
  ],
};
