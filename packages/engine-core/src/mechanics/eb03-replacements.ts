import { type SetMechanics } from "./registry.js";

export const eb03ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "EB03-001",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        protects: { category: "character", minBaseCost: 4 },
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
  ],
};
