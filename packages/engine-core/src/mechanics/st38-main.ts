import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { BAROQUE_LEADER, st38PoisonEffect } from "./st38-shared.js";

export const st38MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST38-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Baroque Works",
              minBaseCost: 3,
            },
            bind: "st38-001-ko",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "knock-out", binding: "st38-001-ko" },
                { kind: "draw", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
    [
      "ST38-012",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              type: "Baroque Works",
            },
            bind: "st38-012-cost",
            min: 2,
            max: 2,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "order-to-bottom",
                  binding: "st38-012-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "modify-power",
                  binding: SOURCE_BINDING,
                  amount: 2_000,
                  expiresAfterTurns: 1,
                },
              ],
            },
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST38-015",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: BAROQUE_LEADER,
            then: {
              kind: "choose",
              selector: {
                player: "either",
                zone: "board",
                category: "character",
                maxCost: 2,
              },
              bind: "st38-015-target",
              min: 0,
              max: 1,
              effect: {
                kind: "choice",
                branches: [
                  {
                    id: "to-hand",
                    label: "Return to the owner's hand",
                    effect: {
                      kind: "move",
                      binding: "st38-015-target",
                      to: { player: "owner", zone: "hand" },
                    },
                  },
                  {
                    id: "to-deck-bottom",
                    label: "Place at the bottom of the owner's deck",
                    effect: {
                      kind: "move",
                      binding: "st38-015-target",
                      to: { player: "owner", zone: "deck", position: "bottom" },
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "ST38-016",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              type: "Baroque Works",
            },
            bind: "st38-016-recover",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "st38-016-recover",
              to: { player: "self", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "ST38-017",
      {
        cost: 5,
        program: { effect: st38PoisonEffect },
      },
    ],
  ],
};
