import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { buffOwnCardForTurn } from "./op07-shared.js";
import { ownBodyAtCost, raiseStrawHatCost } from "./st14-shared.js";

const restSelfFor = (effect: MechanicEffect): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "sequence",
    effects: [{ kind: "rest", binding: SOURCE_BINDING }, effect],
  },
});

export const st14MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST14-004",
      {
        oncePerTurn: true,
        program: { effect: raiseStrawHatCost("st14-jinbe-cost") },
      },
    ],
    [
      "ST14-008",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: restSelfFor({
            kind: "sequence",
            effects: [
              raiseStrawHatCost("st14-haredas-cost"),
              {
                kind: "if",
                condition: ownBodyAtCost(8),
                then: {
                  kind: "sequence",
                  effects: [
                    { kind: "draw", player: "self", count: 1 },
                    {
                      kind: "choose",
                      selector: { player: "self", zone: "hand" },
                      bind: "st14-haredas-trash",
                      min: 1,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "st14-haredas-trash",
                        to: { player: "self", zone: "trash" },
                      },
                    },
                  ],
                },
              },
            ],
          }),
        },
      },
    ],
    [
      "ST14-011",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: restSelfFor(raiseStrawHatCost("st14-heracles-cost")),
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST14-015",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(3_000, "st14-phoenix-buff"),
              {
                kind: "if",
                condition: ownBodyAtCost(8),
                then: koCostAtMost(2, "st14-phoenix-ko"),
              },
            ],
          },
        },
      },
    ],
    [
      "ST14-016",
      {
        cost: 1,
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
                  category: "character",
                },
                bind: "st14-crew-cost",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-cost",
                  binding: "st14-crew-cost",
                  amount: 3,
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
  ],
};
