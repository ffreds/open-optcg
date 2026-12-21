import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { restOwnCardCost } from "./eb04-main.js";
import { fishManOrMerfolkLeader } from "./eb05-shared.js";
import { koThrillerBarkFor } from "./eb05-main.js";
import { turnLifeFaceUp } from "./op11-shared.js";
import { payFromHand } from "./shared.js";

export const eb05BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "EB05-008",
      {
        cost: 1,
        power: 4000,
        powerWhen: {
          kind: "selector-count",
          player: "self",
          selector: { zone: "board", category: "character", minCost: 5 },
          operator: "eq",
          value: 0,
        },
      },
    ],
    ["EB05-009", { cost: 1, power: 3000, target: { isLeader: true } }],
    [
      "EB05-019",
      {
        cost: 1,
        power: 0,
        program: {
          effect: restOwnCardCost("eb05-019-rest", {
            kind: "battle-power",
            player: "self",
            amount: 4000,
            target: { type: "Land of Wano" },
          }),
        },
      },
    ],
    [
      "EB05-030",
      {
        cost: 2,
        power: 0,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  includeLeader: true,
                },
                bind: "eb05-030-buff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "eb05-030-buff",
                  amount: 1_000,
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB05-039",
      { cost: 1, donMinus: 1, power: 4_000, target: { isLeader: true } },
    ],
    ["EB05-040", { cost: 0, power: 2_000, target: { isLeader: true } }],
    ["EB05-048", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "EB05-049",
      {
        cost: 1,
        power: 0,
        program: {
          effect: koThrillerBarkFor("eb05-049-counter-cost", {
            kind: "battle-power",
            player: "self",
            amount: 4_000,
          }),
        },
      },
    ],
    [
      "EB05-060",
      {
        cost: 1,
        power: 0,
        program: turnLifeFaceUp("eb05-060-counter-cost", {
          kind: "battle-power",
          player: "self",
          amount: 4_000,
        }),
      },
    ],
  ],
  onOpponentAttack: [
    [
      "EB05-013",
      {
        oncePerTurn: true,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                {
                  kind: "battle-power",
                  player: "self",
                  amount: 2000,
                  target: fishManOrMerfolkLeader,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB05-017",
      {
        oncePerTurn: false,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "battle-power",
                  player: "self",
                  amount: 4000,
                  target: fishManOrMerfolkLeader,
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Bandai EB05-046 ruling 1: trash count is checked after discarding the cost card (9 in trash + 1 paid qualifies).
      "EB05-046",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb05-046-cost",
              1,
              {
                kind: "if",
                condition: {
                  kind: "zone-count",
                  player: "self",
                  zone: "trash",
                  operator: "gte",
                  value: 10,
                },
                then: {
                  kind: "set-leader-base-power",
                  player: "self",
                  value: 7_000,
                  expiresAfterTurns: 0,
                },
              },
            ),
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "EB05-021",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "eb05-021-negate",
            min: 0,
            max: 1,
            effect: {
              kind: "negate",
              binding: "eb05-021-negate",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "EB05-053",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "opponent",
              zone: "hand",
              operator: "gte",
              value: 9,
            },
            then: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb05-053-life",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb05-053-life",
                to: { player: "self", zone: "life", position: "top" },
              },
            },
          },
        },
      },
    ],
  ],
};
