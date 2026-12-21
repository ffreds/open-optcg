import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { restCostAtMost, restOrKoCostAtMost } from "./shared.js";
import { revealAndPlayCostTwo } from "./st12-shared.js";
import { restLeaderOrCharacterAtFour } from "./st12-main.js";
import { type SetMechanics } from "./registry.js";

const withOneDon = (effect: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: { kind: "source-attached-don", operator: "gte", value: 1 },
  then: effect,
});

export const st12BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST12-001",
      {
        oncePerTurn: true,
        program: {
          effect: withOneDon({
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                minCost: 2,
              },
              bind: "st12-leader-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st12-leader-cost",
                    to: { player: "owner", zone: "hand" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      maxCurrentPower: 7_000,
                      rested: true,
                    },
                    bind: "st12-leader-refresh",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "update",
                      binding: "st12-leader-refresh",
                      rested: false,
                    },
                  },
                ],
              },
            },
          }),
        },
      },
    ],
    [
      "ST12-006",
      {
        oncePerTurn: false,
        program: {
          effect: withOneDon(restOrKoCostAtMost(2, "st12-yosaku")),
        },
      },
    ],
    [
      "ST12-008",
      {
        oncePerTurn: false,
        program: { effect: withOneDon(restCostAtMost(6, "st12-zoro-rest")) },
      },
    ],
    [
      "ST12-010",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 6,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "ST12-011",
      {
        oncePerTurn: false,
        program: {
          effect: withOneDon({
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 5,
            },
            then: {
              kind: "modify-power",
              binding: SOURCE_BINDING,
              amount: 2_000,
              expiresAfterTurns: 1,
            },
          }),
        },
      },
    ],
    [
      "ST12-013",
      {
        oncePerTurn: false,
        program: { effect: revealAndPlayCostTwo("st12-zeff-reveal", true) },
      },
    ],
  ],
  counterEvent: [
    [
      "ST12-016",
      {
        cost: 2,
        power: 0,
        program: { effect: restLeaderOrCharacterAtFour("st12-lion-counter") },
      },
    ],
    [
      "ST12-017",
      {
        cost: 1,
        power: 2_000,
        program: { effect: revealAndPlayCostTwo("st12-surgery-reveal") },
      },
    ],
  ],
};
