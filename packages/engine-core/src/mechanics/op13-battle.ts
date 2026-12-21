import {
  SOURCE_BINDING,
  type BattleTargetFilter,
  type MechanicEffect,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { trashAtLeast } from "./op13-shared.js";
import { turnLifeFaceUp } from "./op11-shared.js";
import { payFromHand } from "./shared.js";

// Only the attacked card's power matters in battle, so the target filter gates on the defender to avoid no-op payments.
const LUFFY_LEADER_TARGET: BattleTargetFilter = {
  anyOf: [{ isLeader: true }, { type: "Straw Hat Crew" }],
};

const LUFFY_LEADER_MAX_REST = 5;

function luffyLeaderChoice(available: number): MechanicEffect {
  return {
    kind: "choice",
    branches: Array.from({ length: available }, (_, index) => {
      const count = index + 1;
      return {
        id: `rest-${count}`,
        label: `Rest ${count} DON!! for +${count * 2000} power`,
        effect: {
          kind: "sequence",
          effects: [
            { kind: "rest-don", player: "self", count },
            {
              kind: "battle-power",
              player: "self",
              amount: count * 2_000,
              target: LUFFY_LEADER_TARGET,
            },
          ],
        },
      };
    }),
  };
}

function luffyLeaderLadder(available: number): MechanicEffect {
  if (available === 1) return luffyLeaderChoice(1);
  return {
    kind: "if",
    condition: {
      kind: "active-don",
      player: "self",
      operator: "gte",
      value: available,
    },
    then: luffyLeaderChoice(available),
    else: luffyLeaderLadder(available - 1),
  };
}

const luffyLeaderBranches: MechanicEffect = {
  kind: "optional",
  effect: luffyLeaderLadder(LUFFY_LEADER_MAX_REST),
};

export const snakeShotEffect: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    rested: true,
    maxCost: 4,
  },
  bind: "op13-snake-shot-ko",
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: "op13-snake-shot-ko" },
};

export const op13BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "OP13-044",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            typeIncluding: "Whitebeard Pirates",
          },
        },
      },
    ],
    [
      "OP13-045",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 4,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP13-053",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                typeIncluding: "Whitebeard Pirates",
              },
              bind: "op13-teach-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op13-teach-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  { kind: "draw", player: "self", count: 1 },
                  {
                    kind: "grant-keyword",
                    binding: SOURCE_BINDING,
                    keyword: "Banish",
                    expiresAfterTurns: 0,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP13-055",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 4,
            },
            then: {
              kind: "select",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                typeIncluding: "Whitebeard Pirates",
              },
              bind: "op13-rakuyo-buff",
              count: "all",
              effect: {
                kind: "modify-power",
                binding: "op13-rakuyo-buff",
                amount: 1_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP13-056",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-type-including",
              player: "self",
              text: "Whitebeard Pirates",
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP13-062",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 3_000,
            },
            bind: "op13-crocus-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op13-crocus-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "OP13-080",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: trashAtLeast(10),
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op13-nusjuro-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op13-nusjuro-debuff",
                amount: -2_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP13-114",
      {
        oncePerTurn: false,
        program: turnLifeFaceUp("op13-snake-attack-cost", {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op13-snake-attack-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op13-snake-attack-debuff",
            amount: -2_000,
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP13-001",
      {
        oncePerTurn: false,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 1 },
                {
                  kind: "active-don",
                  player: "self",
                  operator: "lte",
                  value: 5,
                },
                { kind: "battle-target", filter: LUFFY_LEADER_TARGET },
              ],
            },
            then: luffyLeaderBranches,
          },
        },
      },
    ],
    [
      // Uses battle-power on attacker because modify-power lasts rest-of-turn and would persist into a later attack by that Character.
      "OP13-002",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op13-ace-leader-cost",
              1,
              { kind: "battle-power", player: "opponent", amount: -2_000 },
            ),
          },
        },
      },
    ],
  ],
  counterEvent: [
    ["OP13-039", { cost: 2, power: 0, program: { effect: snakeShotEffect } }],
    ["OP13-019", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP13-040", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP13-057", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP13-058", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP13-075", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP13-077", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP13-097", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP13-098",
      {
        cost: 1,
        power: 4_000,
        powerWhen: { kind: "leader-has-name", player: "self", name: "Imu" },
      },
    ],
    [
      "OP13-115",
      {
        cost: 2,
        power: 3_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "opponent",
              zone: "life",
              operator: "lte",
              value: 2,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                includeLeader: true,
              },
              bind: "op13-afterimage-rider",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op13-afterimage-rider",
                amount: 1_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
  ],
};
