import { SOURCE_BINDING, type MechanicCondition } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { drawAndDiscard, payFromHand } from "./shared.js";

const buggyLeader: MechanicCondition = {
  kind: "leader-has-name",
  player: "self",
  name: "Buggy",
};

export const st25Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST25-001",
      {
        effect: {
          kind: "if",
          condition: buggyLeader,
          then: drawAndDiscard(3, 2, "st25-alvida-discard"),
        },
      },
    ],
    [
      "ST25-003",
      {
        effect: {
          kind: "sequence",
          effects: [
            drawAndDiscard(2, 1, "st25-croc-mihawk-discard"),
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                type: "Cross Guild",
                maxCost: 4,
              },
              bind: "st25-croc-mihawk-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "st25-croc-mihawk-play" },
            },
          ],
        },
      },
    ],
  ],
  activateMain: [
    [
      // Cost precedes the colon, so a non-Buggy Leader still pays both costs before the gate resolves; trashing self limits uses.
      "ST25-004",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "st25-buggy-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: SOURCE_BINDING,
                    to: { player: "owner", zone: "trash" },
                  },
                  {
                    kind: "if",
                    condition: buggyLeader,
                    then: {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "hand",
                        category: "character",
                        type: "Cross Guild",
                        maxCost: 6,
                      },
                      bind: "st25-buggy-play",
                      min: 0,
                      max: 1,
                      effect: { kind: "play", binding: "st25-buggy-play" },
                    },
                  },
                ],
              },
            ),
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "ST25-005",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              buggyLeader,
              {
                kind: "zone-count",
                player: "self",
                zone: "hand",
                operator: "lte",
                value: 3,
              },
            ],
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
  ],
  replacement: [
    [
      "ST25-003",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", type: "Cross Guild" },
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
  ],
};
