import { type SetMechanics } from "./registry.js";

export const eb05ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      // Covers battle K.O.s too (opponentEffectOnly: false) and guards Nami herself (EB05-061#1).
      "EB05-061",
      {
        opponentEffectOnly: false,
        opponentOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", maxPower: 6000 },
        label: "Take the top Life card",
        cost: { kind: "life-to-hand", count: 1 },
      },
    ],
  ],
  damageReplacement: [["EB05-052", { cost: "trash-self" }]],
};
