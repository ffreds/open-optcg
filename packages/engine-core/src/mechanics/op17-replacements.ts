import { type SetMechanics } from "./registry.js";

export const op17ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP17-015",
      {
        opponentEffectOnly: true,
        removal: "off-field",
        oncePerTurn: false,
        protects: { category: "character" },
        label: "K.O. Marco",
        cost: { kind: "ko-self" },
      },
    ],
    [
      "OP17-021",
      {
        opponentEffectOnly: true,
        removal: "off-field",
        oncePerTurn: false,
        protects: {
          category: "character",
          typeIncluding: "Red-Haired Pirates",
        },
        label: "Rest 1 of your cards",
        cost: { kind: "rest-own-cards", count: 1 },
      },
    ],
    [
      "OP17-023",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        protects: {
          category: "character",
          anyOf: [{ type: "East Blue" }, { type: "Straw Hat Crew" }],
        },
        label: "Rest Nami",
        cost: { kind: "rest-self" },
      },
    ],
    [
      "OP17-043",
      {
        opponentEffectOnly: false,
        removal: "off-field",
        oncePerTurn: false,
        label: "Trash 2 from hand",
        cost: { kind: "trash-from-hand", count: 2 },
      },
    ],
    [
      "OP17-095",
      {
        opponentEffectOnly: true,
        removal: "off-field",
        oncePerTurn: false,
        protects: { category: "character" },
        label: "Bottom-deck 3 from trash",
        cost: { kind: "bury-from-trash", count: 3 },
      },
    ],
  ],
};
