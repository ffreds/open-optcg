import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

export const prb02BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "PRB02-001",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxPower: 3_000,
              },
              bind: "prb02-koby-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "prb02-koby-ko" },
            },
            {
              kind: "if",
              condition: {
                kind: "zone-count",
                player: "self",
                zone: "hand",
                operator: "lte",
                value: 6,
              },
              then: { kind: "draw", player: "self", count: 1 },
            },
          ],
        },
      },
    ],
    [
      "PRB02-002",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "prb02-law-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "prb02-law-debuff",
            amount: -2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "PRB02-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 1,
          },
          bind: "prb02-jinbe-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "prb02-jinbe-bounce",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
  ],
  whenRested: [
    [
      "PRB02-009",
      {
        yourTurnOnly: false,
        source: "opponent-effect",
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "owner", zone: "trash" },
                },
                { kind: "draw", player: "self", count: 2 },
              ],
            },
          },
        },
      },
    ],
    [
      // replacement only covers removal, so this runs in whenRested as an undo (Zoro briefly rests before standing back up).
      "PRB02-006",
      {
        yourTurnOnly: false,
        source: "opponent-character-effect",
        program: {
          effect: {
            kind: "if",
            condition: { kind: "turn-player", player: "opponent" },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  excludeSource: true,
                  rested: false,
                  canRest: true,
                },
                bind: "prb02-zoro-instead",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest", binding: "prb02-zoro-instead" },
                    {
                      kind: "update",
                      binding: SOURCE_BINDING,
                      rested: false,
                    },
                  ],
                },
              },
            },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "PRB02-004",
      {
        oncePerTurn: true,
        program: {
          effect: { kind: "activate-don", player: "self", count: 1 },
        },
      },
    ],
  ],
};
