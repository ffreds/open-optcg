import { type SetMechanics } from "./registry.js";

export const offFieldReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP10-037",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        label: "Rest an {ODYSSEY} Character",
        cost: {
          kind: "rest-own-cards",
          count: 1,
          match: { category: "character", type: "ODYSSEY" },
        },
      },
    ],
    [
      "OP10-032",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: {
          category: "character",
          color: "Green",
          excludeName: "Tashigi",
        },
        label: "Rest Tashigi",
        cost: { kind: "rest-self" },
      },
    ],
    [
      "OP11-001",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", type: "Navy", maxPower: 7_000 },
        label: "Bottom-deck 3 from trash",
        cost: { kind: "bury-from-trash", count: 3 },
      },
    ],
    [
      "OP11-101",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: {
          category: "character",
          type: "Supernovas",
          excludeName: 'Capone"Gang"Bege',
        },
        excludesSelf: true,
        redirect: "own-life-face-down",
        label: "Put it on top of Life, face-down",
        cost: { kind: "none" },
      },
    ],
    [
      "OP12-048",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        opponentTurnOnly: true,
        removal: "off-field",
        protects: { category: "character", color: "Blue", type: "Navy" },
        label: "Rest Rosinante, trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1, restsSelf: true },
      },
    ],
    [
      "OP12-053",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
    [
      "OP12-102",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxBaseCost: 6 },
        label: "Flip the top Life card face-up",
        cost: { kind: "turn-life-face-up" },
      },
    ],
    [
      // Per Bandai OP13-008 Q&A (1), Ivankov may save itself and uses trash-self (not K.O.), so on-K.O. triggers do not fire.
      "OP13-008",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: { category: "character", type: "Revolutionary Army" },
        label: "Trash Emporio.Ivankov",
        cost: { kind: "trash-self" },
      },
    ],
    [
      // Per Bandai OP13-017 Q&A (1), Dragon may pay the -2000 power cost even when at 2000 power or less.
      "OP13-017",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", type: "Revolutionary Army" },
        label: "Give Monkey.D.Dragon -2000 power",
        cost: { kind: "self-power-penalty", amount: -2_000 },
      },
    ],
    [
      // Per Bandai OP13-047 Q&A (1), Fossa may replace its own K.O. by trashing itself.
      "OP13-047",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: {
          category: "character",
          typeIncluding: "Whitebeard Pirates",
        },
        label: "Trash Fossa",
        cost: { kind: "trash-self" },
      },
    ],
    [
      // Per Bandai OP13-060 Q&A (1), Toki may replace her own K.O. via trash-self (no K.O. triggers fire).
      "OP13-060",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: { category: "character", typeIncluding: "Roger Pirates" },
        label: "Trash Amatsuki Toki",
        cost: { kind: "trash-self" },
      },
    ],
    [
      "OP13-046",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        label: 'Trash 1 "Whitebeard Pirates" card from your hand',
        cost: {
          kind: "trash-from-hand",
          count: 1,
          match: { typeIncluding: "Whitebeard Pirates" },
        },
      },
    ],
    [
      "OP13-109",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        label: "Flip the top Life card face-up",
        cost: { kind: "turn-life-face-up" },
      },
    ],
  ],
};
