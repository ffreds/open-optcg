import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { playSelfBehindLuffy } from "./st29-shared.js";

// Distinct bind per caller prevents queued programs in the same turn from reading each other's bindings.
export const drawOneTrashOne = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 1 },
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

export const st29TriggerMechanics: SetMechanics = {
  trigger: [
    ["ST29-003", { effect: koCostAtMost(3, "st29-kaku-ko") }],
    [
      "ST29-004",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "st29-sanji-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "st29-sanji-cost",
                  to: { player: "self", zone: "trash" },
                },
                { kind: "play", binding: SOURCE_BINDING },
              ],
            },
          },
        },
      },
    ],
    ["ST29-005", { effect: playSelfBehindLuffy }],
    ["ST29-008", { effect: playSelfBehindLuffy }],
    ["ST29-009", { effect: playSelfBehindLuffy }],
    [
      "ST29-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            name: "Monkey.D.Luffy",
          },
          bind: "st29-chopper-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "st29-chopper-buff",
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["ST29-012", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "ST29-013",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCostFromZoneCount: { player: "either", zone: "life" },
          },
          bind: "st29-lucci-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st29-lucci-ko" },
        },
      },
    ],
    ["ST29-015", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "ST29-017",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "st29-iai-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "st29-iai-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
};
