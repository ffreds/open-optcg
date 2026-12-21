import { type SetMechanics } from "./registry.js";

export const st37ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "ST37-009",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", type: "Alabasta" },
        label: "Place Igaram at the bottom of your deck",
        cost: { kind: "bottom-deck-self" },
      },
    ],
  ],
};
