import { SOURCE_BINDING, type MechanicProgram } from "../mechanics.js";
import { lookAndAdd } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const molePistol: MechanicProgram = {
  effect: {
    kind: "sequence",
    effects: [
      {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
        },
        bind: "st21-017-debuff",
        min: 0,
        max: 1,
        effect: {
          kind: "modify-power",
          binding: "st21-017-debuff",
          amount: -5000,
          expiresAfterTurns: 0,
        },
      },
      {
        kind: "if",
        condition: {
          kind: "selector-count",
          player: "self",
          selector: {
            zone: "board",
            category: "character",
            minCurrentPower: 6000,
          },
          operator: "gte",
          value: 1,
        },
        then: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 2000,
          },
          bind: "st21-017-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st21-017-ko" },
        },
      },
    ],
  },
};

export const op17LuffyAceMechanics: SetMechanics = {
  onPlay: [
    [
      "ST30-012",
      {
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
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Rush",
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      } satisfies MechanicProgram,
    ],
    [
      "EB02-017",
      lookAndAdd(5, "eb02-017-look", {
        type: "Straw Hat Crew",
        excludeName: "Nami",
      }),
    ],
    [
      "EB04-002",
      lookAndAdd(4, "eb04-002-look", {
        anyOf: [{ type: "Egghead" }, { type: "Straw Hat Crew" }],
        excludeName: "Jewelry Bonney",
      }),
    ],
    [
      "P-135",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 5,
            canRest: true,
          },
          bind: "p-135-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "p-135-rest" },
        },
      } satisfies MechanicProgram,
    ],
  ],
  whenAttacking: [
    [
      "ST30-012",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            keyword: "Blocker",
            canRest: true,
          },
          bind: "st30-012-rest-blocker",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "st30-012-rest-blocker" },
        },
      } satisfies MechanicProgram,
    ],
  ],
  eventMain: [["ST21-017", { cost: 4, program: molePistol }]],
  trigger: [["ST21-017", molePistol]],
};
