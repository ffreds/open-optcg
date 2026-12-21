import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

export const prb02TriggerMechanics: SetMechanics = {
  trigger: [
    ["PRB02-012", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "PRB02-017",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 4,
          },
          bind: "prb02-hancock-trigger",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "prb02-hancock-trigger" },
        },
      },
    ],
  ],
};
