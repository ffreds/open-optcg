import { type SetMechanics } from "./registry.js";
import { powerDebuff } from "./op08-shared.js";
import { ALABASTA_LEADER } from "./st37-shared.js";

export const st37OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST37-003",
      {
        effect: {
          kind: "if",
          condition: ALABASTA_LEADER,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 4_000,
            },
            bind: "st37-003-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "st37-003-ko" },
          },
        },
      },
    ],
    ["ST37-006", { effect: powerDebuff(3_000, "st37-006-debuff") }],
    [
      "ST37-010",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "st37-010-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "st37-010-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
  onKo: [
    [
      "ST37-002",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 2_000,
          },
          bind: "st37-002-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st37-002-ko" },
        },
      },
    ],
    [
      "ST37-010",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "hand" },
          chooser: "opponent",
          bind: "st37-010-opp-trash",
          min: 1,
          max: 1,
          effect: {
            kind: "move",
            binding: "st37-010-opp-trash",
            to: { player: "owner", zone: "trash" },
          },
        },
      },
    ],
    [
      "ST37-013",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            maxCost: 5,
          },
          bind: "st37-013-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st37-013-play" },
        },
      },
    ],
  ],
};
