import { type SetMechanics } from "./registry.js";

export const op05ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP05-001",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        opponentTurnOnly: true,
        leaderAttachedDon: 1,
        protects: { category: "character", minCurrentPower: 5_000 },
        label: "Give it −1000 power",
        cost: { kind: "power-penalty", amount: -1_000 },
      },
    ],
    [
      // May trash itself to replace its own K.O., which then does not count as a K.O. (Bandai Q&A OP05-030 Q1, Q3).
      "OP05-030",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        opponentTurnOnly: true,
        protects: { category: "character", rested: true },
        label: "Trash Donquixote Rosinante",
        cost: { kind: "trash-self" },
      },
    ],
    [
      "OP05-032",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        label: "Rest 1 of your other Characters with a cost of 3 or more",
        cost: {
          kind: "rest-own-cards",
          count: 1,
          match: { category: "character", minCost: 3, excludeName: "Pica" },
        },
      },
    ],
    [
      "OP05-100",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        removal: "off-field",
        requires: {
          kind: "selector-count",
          player: "either",
          selector: {
            zone: "board",
            category: "character",
            name: "Monkey.D.Luffy",
          },
          operator: "eq",
          value: 0,
        },
        label: "Trash the top card of your Life",
        cost: { kind: "trash-life", count: 1 },
      },
    ],
  ],
};
