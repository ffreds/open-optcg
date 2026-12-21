import { type SetMechanics } from "./registry.js";

export const st22TriggerMechanics: SetMechanics = {
  trigger: [
    ["ST22-016", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "ST22-017",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 3,
          },
          bind: "st22-fire-fist-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "st22-fire-fist-bounce",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
  ],
};
