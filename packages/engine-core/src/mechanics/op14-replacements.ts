import { type SetMechanics } from "./registry.js";

export const op14ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP14-016",
      {
        opponentEffectOnly: true,
        opponentTurnOnly: true,
        oncePerTurn: true,
        protects: { category: "character", type: "Supernovas" },
        label: "Leader takes −2000",
        cost: { kind: "leader-power-penalty", amount: -2000 },
      },
    ],
    [
      "OP14-029",
      {
        opponentEffectOnly: true,
        opponentTurnOnly: true,
        oncePerTurn: false,
        label: "Rest 1 of your cards",
        cost: { kind: "rest-own-cards", count: 1 },
      },
    ],
    [
      "OP14-034",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        protects: { category: "character", type: "Straw Hat Crew" },
        label: "Rest one of yours",
        cost: {
          kind: "rest-own-cards",
          count: 1,
          match: { category: "character" },
        },
      },
    ],
    [
      "OP14-092",
      {
        opponentEffectOnly: false,
        opponentTurnOnly: true,
        oncePerTurn: true,
        label: "Bottom-deck 3 from trash",
        cost: { kind: "bury-from-trash", count: 3 },
      },
    ],
  ],
};
