import { type SetMechanics } from "./registry.js";

export const st29ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "ST29-008",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: { category: "character", type: "Egghead" },
        label: "Turn 1 of your Life cards face-up",
        cost: { kind: "turn-life-face-up" },
      },
    ],
  ],
};
