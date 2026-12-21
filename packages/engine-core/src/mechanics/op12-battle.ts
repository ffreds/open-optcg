import { type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { rayleighOrCharacter } from "./shared.js";
import { donMinus, payFromHand } from "./shared.js";

const revolutionaryArmyLeader = {
  kind: "leader-has-type",
  player: "self",
  type: "Revolutionary Army",
} as const;

const restOpponentUpToBaseCost = (
  cost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxBaseCost: cost,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

export const op12BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "OP12-024",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "given-don",
              player: "self",
              operator: "gte",
              value: 3,
            },
            then: restOpponentUpToBaseCost(6, "op12-gyukimaru-rest"),
          },
        },
      },
    ],
    [
      "OP12-041",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "field-don-versus",
              player: "self",
              operator: "lte",
            },
            then: { kind: "add-don", player: "self", count: 1, rested: true },
          },
        },
      },
    ],
    [
      "OP12-081",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "battle-target", filter: { isLeader: true } },
                {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    category: "character",
                    minCost: 8,
                  },
                  operator: "gte",
                  value: 2,
                },
              ],
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP12-085",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                revolutionaryArmyLeader,
                {
                  kind: "zone-count",
                  player: "opponent",
                  zone: "hand",
                  operator: "gte",
                  value: 5,
                },
              ],
            },
            then: {
              kind: "choose",
              selector: { player: "opponent", zone: "hand" },
              chooser: "opponent",
              bind: "op12-karasu-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op12-karasu-discard",
                to: { player: "owner", zone: "trash" },
              },
            },
          },
        },
      },
    ],
  ],
  onBlock: [
    [
      "OP12-033",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
              canRest: true,
            },
            bind: "op12-helmeppo-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op12-helmeppo-rest" },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP12-008",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op12-shanks-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  includeLeader: true,
                },
                bind: "op12-shanks-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op12-shanks-debuff",
                  amount: -2_000,
                  expiresAfterTurns: 0,
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP12-069",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1, leaderTypeIncluding: "Baroque Works" },
        program: {
          effect: donMinus(1, {
            kind: "if",
            condition: {
              kind: "leader-type-including",
              player: "self",
              text: "Baroque Works",
            },
            then: { kind: "battle-power", player: "self", amount: 2_000 },
          }),
        },
      },
    ],
  ],
  counterEvent: [
    ["OP12-016", { cost: 0, power: 2_000, target: rayleighOrCharacter }],
    [
      "OP12-018",
      {
        cost: 0,
        power: 2_000,
        target: rayleighOrCharacter,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "active-don",
              player: "self",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 1 },
                  {
                    kind: "select",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      includeLeader: true,
                    },
                    bind: "op12-supreme-debuff",
                    count: "all",
                    effect: {
                      kind: "modify-power",
                      binding: "op12-supreme-debuff",
                      amount: -1_000,
                      expiresAfterTurns: 0,
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    ["OP12-019", { cost: 0, power: 2_000, target: rayleighOrCharacter }],
    ["OP12-037", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP12-038", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP12-059",
      {
        cost: 1,
        power: 4_000,
        target: { isLeader: true },
        powerWhen: {
          kind: "selector-count",
          player: "self",
          selector: { zone: "trash", category: "event" },
          operator: "gte",
          value: 4,
        },
      },
    ],
    ["OP12-117", { cost: 1, power: 3_000, target: { isLeader: true } }],
  ],
};
