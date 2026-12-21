import { type SetMechanics } from "./registry.js";

export const st37TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "ST37-015",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 5_000,
          },
          bind: "st37-015-trigger-trash",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "st37-015-trigger-trash",
            to: { player: "owner", zone: "trash" },
          },
        },
      },
    ],
    [
      "ST37-017",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            includeLeader: true,
          },
          bind: "st37-017-trigger-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "st37-017-trigger-debuff",
            amount: -3_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
};
