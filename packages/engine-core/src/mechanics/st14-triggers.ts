import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { ownBodyAtCost } from "./st14-shared.js";

export const st14TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "ST14-014",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            maxCost: 2,
          },
          bind: "st14-rifle-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "st14-rifle-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "ST14-015",
      {
        effect: {
          kind: "if",
          condition: ownBodyAtCost(8),
          then: koCostAtMost(5, "st14-phoenix-trigger-ko"),
        },
      },
    ],
    ["ST14-016", { effect: koCostAtMost(3, "st14-crew-trigger-ko") }],
  ],
};
