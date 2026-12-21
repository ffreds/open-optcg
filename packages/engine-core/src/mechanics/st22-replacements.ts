import { type SetMechanics } from "./registry.js";

export const st22ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "ST22-005",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        label: "Trash 2 from hand",
        cost: { kind: "trash-from-hand", count: 2 },
      },
    ],
    [
      "ST22-012",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
  ],
};
