import { type SetMechanics } from "./registry.js";

export const op11ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP11-110",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        label: "Rest your Fish-Man Island or your Shirahoshi Leader",
        cost: {
          kind: "rest-own-cards",
          count: 1,
          match: {
            anyOf: [{ name: "Fish-Man Island" }, { name: "Shirahoshi" }],
          },
          zones: ["stage"],
          includeLeader: true,
        },
      },
    ],
  ],
};
