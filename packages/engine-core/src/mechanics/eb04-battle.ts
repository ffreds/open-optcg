import { type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand, rayleighOrCharacter, donMinus } from "./shared.js";
import { restOpponentCharacterUpToCost } from "./eb04-on-play.js";

const setFishManActive: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "self",
    zone: "board",
    category: "character",
    type: "Fish-Man",
  },
  bind: "eb04-020-active",
  min: 0,
  max: 1,
  effect: { kind: "update", binding: "eb04-020-active", rested: false },
};

export const eb04BattleMechanics: SetMechanics = {
  counterEvent: [
    ["EB04-008", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["EB04-009", { cost: 0, power: 2_000, target: rayleighOrCharacter }],
    ["EB04-019", { cost: 1, power: 3_000, target: { type: "Minks" } }],
    [
      "EB04-020",
      {
        cost: 1,
        power: 3_000,
        target: { type: "Fish-Man" },
        program: { effect: setFishManActive },
      },
    ],
    [
      "EB04-029",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb04-029-counter-cost",
              1,
              {
                kind: "battle-power",
                player: "self",
                amount: 4_000,
                target: { name: "Sanji" },
              },
            ),
          },
        },
      },
    ],
    [
      "EB04-040",
      {
        cost: 1,
        power: 0,
        program: {
          effect: donMinus(1, {
            kind: "battle-power",
            player: "self",
            amount: 4_000,
            target: { isLeader: true },
          }),
        },
      },
    ],
    ["EB04-050", { cost: 1, power: 3_000, target: { isLeader: true } }],
  ],
  whenAttacking: [
    [
      "EB04-004",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "set-leader-base-power",
            player: "self",
            value: 7_000,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "EB04-016",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                type: "Neptunian",
              },
              operator: "gte",
              value: 3,
            },
            then: restOpponentCharacterUpToCost("eb04-016-rest", 8),
          },
        },
      },
    ],
    [
      "EB04-022",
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
            then: {
              kind: "optional",
              effect: payFromHand(
                { player: "self", zone: "hand" },
                "eb04-022-attack-cost",
                1,
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "eb04-022-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "eb04-022-debuff",
                    amount: -2_000,
                    expiresAfterTurns: 0,
                  },
                },
              ),
            },
          },
        },
      },
    ],
  ],
  onBlock: [
    [
      "EB04-053",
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
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      // Cost precedes the 4-Event check per printed text ("trash 1: if 4+ Events"); do not hoist the gate outside payFromHand.
      "EB04-034",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb04-034-cost",
              1,
              {
                kind: "if",
                condition: {
                  kind: "selector-count",
                  player: "self",
                  selector: { zone: "trash", category: "event" },
                  operator: "gte",
                  value: 4,
                },
                then: {
                  kind: "battle-power",
                  player: "self",
                  amount: 2_000,
                },
              },
            ),
          },
        },
      },
    ],
  ],
};
