import { type SetMechanics } from "./registry.js";

export const op09ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP09-012",
      {
        opponentEffectOnly: false,
        effectOnly: true,
        oncePerTurn: false,
        protects: { name: "Bonk Punch" },
        label: "Trash Monster",
        cost: { kind: "trash-self" },
      },
    ],
  ],
};
