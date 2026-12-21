import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { restCostAtMost } from "./shared.js";
import { type SetMechanics } from "./registry.js";

// Leaders store printed Life in cost and selector cost bounds ignore Leaders, so the cost ceiling applies to Characters only.
export const restLeaderOrCharacterAtFour = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    includeLeader: true,
    maxCost: 4,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

export const st12MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST12-002",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                restCostAtMost(4, "st12-kuina-rest"),
              ],
            },
          },
        },
      },
    ],
    [
      "ST12-012",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "move",
            binding: SOURCE_BINDING,
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST12-016",
      {
        cost: 2,
        program: { effect: restLeaderOrCharacterAtFour("st12-lion-main") },
      },
    ],
  ],
};
