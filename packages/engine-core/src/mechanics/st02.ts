import { SOURCE_BINDING } from "../mechanics.js";
import { lookAndAdd } from "./shared.js";
import { type SetMechanics } from "./registry.js";

export const st02Mechanics: SetMechanics = {
  activateMain: [
    [
      "ST02-007",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              { kind: "rest", binding: SOURCE_BINDING },
              lookAndAdd(5, "st02-bonney-look", { type: "Supernovas" }).effect,
            ],
          },
        },
      },
    ],
  ],
};
