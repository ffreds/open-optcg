import { type SetMechanics } from "./registry.js";

export const eb04ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "EB04-043",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "ko",
        protects: {
          category: "character",
          color: "Black",
          maxBaseCost: 5,
        },
        label: "Bottom-deck 3 from trash",
        cost: { kind: "bury-from-trash", count: 3 },
      },
    ],
    [
      "EB04-044",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        removal: "off-field",
        requires: {
          kind: "leader-type-including",
          player: "self",
          text: "Navy",
        },
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
  ],
};
