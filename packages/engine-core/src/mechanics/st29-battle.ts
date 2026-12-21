import { type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { drawOneTrashOne } from "./st29-triggers.js";

export const restByOpponentLife: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      canRest: true,
      maxCostFromZoneCount: { player: "opponent", zone: "life" },
    },
    bind: "st29-usopp-rest",
    min: 0,
    max: 1,
    effect: { kind: "rest", binding: "st29-usopp-rest" },
  },
};

export const st29BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST29-001",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 2,
            },
            then: drawOneTrashOne("st29-luffy-leader-trash"),
          },
        },
      },
    ],
    ["ST29-002", restByOpponentLife],
  ],
  counterEvent: [
    [
      "ST29-015",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                includeLeader: true,
              },
              bind: "st29-raw-heat-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "st29-raw-heat-debuff",
                amount: -2_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    ["ST29-016", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "ST29-017",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 2,
            },
            then: koCostAtMost(3, "st29-iai-ko"),
          },
        },
      },
    ],
  ],
};
