import { type MechanicCondition } from "../mechanics.js";
import { lookAndReplace } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const WARLORDS = "The Seven Warlords of the Sea";

const warlordLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: WARLORDS,
};

export const st17Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST17-001",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 1,
              bind: "st17-crocodile",
            },
            { kind: "reveal", binding: "st17-crocodile" },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: "deck",
                  binding: "st17-crocodile",
                  type: WARLORDS,
                },
                operator: "gte",
                value: 1,
              },
              then: {
                kind: "sequence",
                effects: [
                  { kind: "draw", player: "self", count: 2 },
                  {
                    kind: "choose",
                    selector: { player: "self", zone: "hand" },
                    bind: "st17-crocodile-back",
                    min: 1,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "st17-crocodile-back",
                      to: {
                        player: "self",
                        zone: "deck",
                        position: "top",
                      },
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
    [
      "ST17-002",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
            },
            bind: "st17-law-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "st17-law-cost",
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "if",
                  condition: warlordLeader,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "either",
                      zone: "board",
                      category: "character",
                      maxCost: 4,
                    },
                    bind: "st17-law-bounce",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "st17-law-bounce",
                      to: { player: "owner", zone: "hand" },
                    },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    ["ST17-003", { effect: lookAndReplace(3, "st17-buggy", false) }],
    [
      "ST17-004",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndReplace(3, "st17-hancock", true),
            {
              kind: "give-rested-don",
              player: "self",
              count: 1,
              type: WARLORDS,
            },
          ],
        },
      },
    ],
  ],
  activateMain: [
    [
      "ST17-005",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "st17-teach-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st17-teach-cost",
                    to: { player: "self", zone: "deck", position: "top" },
                  },
                  { kind: "give-rested-don", player: "self", count: 2 },
                ],
              },
            },
          },
        },
      },
    ],
  ],
};
