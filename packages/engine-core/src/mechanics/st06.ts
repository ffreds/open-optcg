import { type SetMechanics } from "./registry.js";

export const st06Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST06-008",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "st06-hina-cost",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-cost",
            binding: "st06-hina-cost",
            amount: -4,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
};
