import {
  SOURCE_BINDING,
  type MechanicEffect,
  restableCards,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { op13EventPrograms, restOpponentUpToCost } from "./op13-main.js";
import { op13OnPlayMechanics } from "./op13-on-play.js";
import { snakeShotEffect } from "./op13-battle.js";
import { filmOrStrawHatLeader, setDonActive } from "./op13-shared.js";
import { asOnPlayTrigger, payFromHand } from "./shared.js";

const drawOne: MechanicEffect = { kind: "draw", player: "self", count: 1 };

const lilithOnPlay = (op13OnPlayMechanics.onPlay ?? []).find(
  ([cardNumber]) => cardNumber === "OP13-113",
)![1];

export const op13TriggerMechanics: SetMechanics = {
  onKo: [
    [
      "OP13-023",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            maxCost: 5,
          },
          bind: "op13-uta-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op13-uta-play", rested: true },
        },
      },
    ],
    [
      "OP13-033",
      {
        effect: {
          kind: "choose",
          selector: restableCards("opponent"),
          bind: "op13-franky-rest",
          min: 0,
          max: 2,
          effect: { kind: "rest", binding: "op13-franky-rest" },
        },
      },
    ],
    ["OP13-044", { effect: drawOne }],
    [
      "OP13-051",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              {
                kind: "leader-has-name",
                player: "self",
                name: "Boa Hancock",
              },
              { kind: "leader-multicolored", player: "self" },
            ],
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    ["OP13-089", { effect: drawOne }],
    [
      "OP13-104",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op13-hiyori-cost",
            1,
            {
              kind: "if",
              condition: { kind: "leader-multicolored", player: "self" },
              then: {
                kind: "select",
                selector: { player: "self", zone: "deck", position: "top" },
                bind: "op13-hiyori-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "op13-hiyori-life",
                  to: { player: "self", zone: "life", position: "top" },
                },
              },
            },
          ),
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP13-027",
      {
        effect: {
          kind: "if",
          condition: filmOrStrawHatLeader,
          then: setDonActive(1),
        },
      },
    ],
    [
      "OP13-035",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "self",
              label: "Make this Character active",
              effect: {
                kind: "update",
                binding: SOURCE_BINDING,
                rested: false,
              },
            },
            {
              id: "don",
              label: "Set 1 of your DON!! cards as active",
              effect: setDonActive(1),
            },
          ],
        },
      },
    ],
    [
      "OP13-037",
      { effect: { kind: "update", binding: SOURCE_BINDING, rested: false } },
    ],
  ],
  trigger: [
    [
      "OP13-014",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            name: "Portgas.D.Ace",
          },
          bind: "op13-rouge-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op13-rouge-buff",
            amount: 3_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["OP13-020", op13EventPrograms["OP13-020"]!],
    ["OP13-038", { effect: restOpponentUpToCost(5, "op13-elephant-trigger") }],
    ["OP13-039", { effect: snakeShotEffect }],
    ["OP13-059", { effect: drawOne }],
    ["OP13-096", op13EventPrograms["OP13-096"]!],
    [
      "OP13-102",
      {
        effect: {
          kind: "sequence",
          effects: [drawOne, restOpponentUpToCost(3, "op13-edison-trigger")],
        },
      },
    ],
    ["OP13-106", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP13-108",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 1,
          },
          then: restOpponentUpToCost(7, "op13-bonney-trigger"),
        },
      },
    ],
    [
      "OP13-109",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op13-bonney-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op13-bonney-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    ["OP13-113", asOnPlayTrigger(lilithOnPlay)],
    [
      "OP13-114",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op13-snake-trigger-cost",
            1,
            { kind: "play", binding: SOURCE_BINDING },
          ),
        },
      },
    ],
    ["OP13-115", { effect: drawOne }],
    ["OP13-117", { effect: drawOne }],
  ],
};
