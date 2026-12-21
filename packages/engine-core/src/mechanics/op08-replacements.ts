import { type SetMechanics } from "./registry.js";

export const op08ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP08-045",
      {
        opponentEffectOnly: true,
        alsoAnyKo: true,
        removal: "off-field",
        oncePerTurn: false,
        label: "Trash Thatch and draw 1 card",
        cost: { kind: "trash-self-and-draw", draw: 1 },
      },
    ],
  ],
};
