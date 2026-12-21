import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";
import { playFromHand } from "./op08-shared.js";
import { buffOwnCardForTurn, restCostAtMost } from "./op07-shared.js";
import {
  bounceEitherCostAtMost,
  koCostAtMostOpponentLife,
  koRestedCostAtMost,
  multicoloredLeader,
  revolutionaryArmyBody,
  trashToPlaySelfBehindMulticolor,
} from "./op05-shared.js";
import { fireFist, hinoBirdZap, wanoSearch } from "./op05-main.js";

const rampActive: MechanicEffect = {
  kind: "add-don",
  player: "self",
  count: 1,
  rested: false,
};

const playSelfBehindMulticolor: MechanicEffect = {
  kind: "if",
  condition: multicoloredLeader,
  then: { kind: "play", binding: SOURCE_BINDING },
};

export const op05TriggerMechanics: SetMechanics = {
  trigger: [
    ["OP05-011", { effect: playSelfBehindMulticolor }],
    [
      "OP05-016",
      { effect: trashToPlaySelfBehindMulticolor("op05-morley-trigger") },
    ],
    [
      "OP05-017",
      { effect: trashToPlaySelfBehindMulticolor("op05-lindbergh-trigger") },
    ],
    [
      "OP05-018",
      { effect: playFromHand(revolutionaryArmyBody, "op05-hormone-trigger") },
    ],
    ["OP05-019", { effect: fireFist }],
    [
      "OP05-020",
      { effect: buffOwnCardForTurn(1_000, "op05-brick-fist-trigger") },
    ],
    ["OP05-037", { effect: restCostAtMost(4, "op05-justice-trigger") }],
    [
      "OP05-038",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
            maxCost: 3,
            canRest: true,
          },
          bind: "op05-charlestone-trigger",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op05-charlestone-trigger" },
        },
      },
    ],
    ["OP05-039", { effect: koRestedCostAtMost(5, "op05-meteora-trigger") }],
    [
      "OP05-057",
      { effect: bounceEitherCostAtMost(3, "op05-hound-blaze-trigger") },
    ],
    [
      "OP05-058",
      {
        effect: {
          kind: "select",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op05-waste-trigger",
          count: "all",
          effect: {
            kind: "order-to-bottom",
            binding: "op05-waste-trigger",
            byOwner: true,
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "OP05-059",
      {
        effect: {
          kind: "if",
          condition: multicoloredLeader,
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP05-073",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                { kind: "play", binding: SOURCE_BINDING },
              ],
            },
          },
        },
      },
    ],
    ["OP05-076", wanoSearch],
    ["OP05-078", { effect: rampActive }],
    [
      "OP05-094",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            payFromHand(
              { player: "self", zone: "hand" },
              "op05-patchwork-trigger",
              1,
              {
                kind: "sequence",
                effects: [],
              },
            ),
          ],
        },
      },
    ],
    [
      "OP05-096",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 6,
          },
          bind: "op05-bid-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "choice",
            branches: [
              {
                id: "ko",
                label: "K.O. it",
                effect: { kind: "knock-out", binding: "op05-bid-trigger" },
              },
              {
                id: "bounce",
                label: "Bounce it to hand",
                effect: {
                  kind: "move",
                  binding: "op05-bid-trigger",
                  to: { player: "owner", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP05-105",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op05-satori-trigger",
            1,
            {
              kind: "play",
              binding: SOURCE_BINDING,
            },
          ),
        },
      },
    ],
    ["OP05-106", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP05-114", { effect: koCostAtMostOpponentLife("op05-el-thor-trigger") }],
    [
      "OP05-115",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op05-amaru-trigger",
            2,
            {
              kind: "select",
              selector: { player: "self", zone: "deck", position: "top" },
              bind: "op05-amaru-life",
              count: 1,
              effect: {
                kind: "move",
                binding: "op05-amaru-life",
                to: { player: "self", zone: "life", position: "top" },
              },
            },
          ),
        },
      },
    ],
    ["OP05-116", { effect: hinoBirdZap }],
  ],
  onEndOfYourTurn: [
    [
      "OP05-022",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 6,
          },
          then: {
            kind: "select",
            selector: { player: "self", zone: [], includeLeader: true },
            bind: "op05-rosinante-leader-stand",
            count: "all",
            effect: {
              kind: "update",
              binding: "op05-rosinante-leader-stand",
              rested: false,
            },
          },
        },
      },
    ],
    [
      "OP05-032",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "update", binding: SOURCE_BINDING, rested: false },
              ],
            },
          },
        },
      },
    ],
    [
      "OP05-040",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 10,
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "select",
                selector: {
                  player: "either",
                  zone: "board",
                  category: "character",
                  rested: true,
                  maxCost: 5,
                },
                bind: "op05-birdcage-ko",
                count: "all",
                effect: { kind: "knock-out", binding: "op05-birdcage-ko" },
              },
              {
                kind: "move",
                binding: SOURCE_BINDING,
                to: { player: "self", zone: "trash" },
              },
            ],
          },
        },
      },
    ],
  ],
};
