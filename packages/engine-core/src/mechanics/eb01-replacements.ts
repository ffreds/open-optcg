import { type SetMechanics } from "./registry.js";

export const eb01ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "EB01-008",
      {
        opponentEffectOnly: false,
        effectOnly: true,
        oncePerTurn: true,
        label: "Trash an Event or Stage from hand",
        cost: {
          kind: "trash-from-hand",
          count: 1,
          match: { anyOf: [{ category: "event" }, { category: "stage" }] },
        },
      },
    ],
  ],
};
