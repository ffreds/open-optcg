import { type SetMechanics } from "./registry.js";

export const prb02ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "PRB02-002",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        label: "Give it −2000 power instead",
        cost: { kind: "power-penalty", amount: -2_000 },
      },
    ],
  ],
};
