import { type SetMechanics } from "./registry.js";

export const op10ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP10-034",
      {
        opponentEffectOnly: false,
        battleOnly: true,
        oncePerTurn: true,
        label: "Add the top card of your Life cards to your hand",
        cost: { kind: "life-to-hand", count: 1 },
      },
    ],
    [
      "OP10-074",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        label: "Rest 2 DON!!",
        cost: { kind: "rest-don", count: 2 },
      },
    ],
    [
      "OP10-118",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        label: "Prevent the K.O.",
        cost: { kind: "none" },
        mandatory: true,
      },
    ],
    [
      "OP10-049",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: {
          category: "character",
          maxBaseCost: 7,
          excludeName: "Sabo",
        },
        label: "Return Sabo to the owner's hand",
        cost: { kind: "return-self-to-hand" },
      },
    ],
  ],
};
