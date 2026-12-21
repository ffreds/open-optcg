import { type MechanicCondition } from "../mechanics.js";
import { donMinus } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const st26LuffyGate: MechanicCondition = {
  kind: "all-of",
  conditions: [
    { kind: "leader-multicolored", player: "self" },
    { kind: "field-don", player: "opponent", operator: "gte", value: 5 },
    { kind: "leader-has-type", player: "self", type: "Straw Hat Crew" },
  ],
};

const st26LuffyProgram = {
  effect: {
    kind: "if" as const,
    condition: st26LuffyGate,
    then: donMinus(2, {
      kind: "set-leader-base-power" as const,
      player: "self" as const,
      value: 7_000,
      expiresAfterTurns: 1,
    }),
  },
};

export const st26Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST26-001",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            anyOf: [{ name: "San-Gorou" }, { name: "Sanji" }],
          },
          bind: "st26-soba-mask-return",
          count: "all",
          effect: {
            kind: "move",
            binding: "st26-soba-mask-return",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "ST26-002",
      {
        effect: donMinus(2, {
          kind: "rest-opponent-cards",
          player: "opponent",
          count: 1,
          maxCost: 1,
        }),
      },
    ],
    [
      "ST26-003",
      {
        effect: donMinus(2, {
          kind: "add-don",
          player: "self",
          count: 1,
          rested: false,
        }),
      },
    ],
    [
      "ST26-004",
      {
        effect: donMinus(2, {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "st26-franky-debuff",
          min: 0,
          max: 2,
          effect: {
            kind: "modify-power",
            binding: "st26-franky-debuff",
            amount: -2_000,
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
    ["ST26-005", st26LuffyProgram],
  ],
  whenAttacking: [
    ["ST26-005", { oncePerTurn: false, program: st26LuffyProgram }],
  ],
};
