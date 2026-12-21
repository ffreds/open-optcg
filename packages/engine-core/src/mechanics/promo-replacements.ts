import { type SetMechanics } from "./registry.js";

export const promoReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "P-111",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", type: "Straw Hat Crew" },
        label: "Rest 1 DON!!",
        cost: { kind: "rest-don", count: 1 },
      },
    ],
  ],
};
