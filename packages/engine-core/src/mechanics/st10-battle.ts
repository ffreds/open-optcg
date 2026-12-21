import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { powerDebuff } from "./op08-shared.js";
import { donMinus } from "./shared.js";
import { bepoRamp, kidLeaderBuff } from "./st10-shared.js";

export const st10BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST10-003",
      {
        oncePerTurn: false,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 2_000,
            expiresAfterTurns: 0,
          }),
        },
      },
    ],
    [
      "ST10-005",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 1,
            },
            then: powerDebuff(2_000, "st10-jinbe-debuff"),
          },
        },
      },
    ],
    ["ST10-012", bepoRamp],
    ["ST10-013", kidLeaderBuff],
  ],
  counterEvent: [
    [
      "ST10-015",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 2_000,
            },
            bind: "st10-sumo-slap-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "st10-sumo-slap-ko" },
          },
        },
      },
    ],
  ],
};
