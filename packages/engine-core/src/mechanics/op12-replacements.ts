import { type SetMechanics } from "./registry.js";

export const op12ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP12-070",
      {
        opponentEffectOnly: true,
        removal: "off-field",
        oncePerTurn: false,
        label: "Return 1 DON!! card to your DON!! deck",
        cost: { kind: "return-don", count: 1 },
      },
    ],
    [
      "OP12-027",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: { category: "character", attribute: "Slash", maxCost: 5 },
        excludesSelf: true,
        label: "Rest Koushirou",
        cost: { kind: "rest-self" },
      },
    ],
  ],
};
