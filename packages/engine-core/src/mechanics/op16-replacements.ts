import { type SetMechanics } from "./registry.js";

export const replacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP15-009",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxPower: 7000 },
        label: "Leader takes −2000",
        cost: { kind: "leader-power-penalty", amount: -2000 },
      },
    ],
    [
      "OP15-003",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        label: "Trash a 6000-or-less Character from hand",
        cost: {
          kind: "trash-from-hand",
          count: 1,
          match: { category: "character", maxPower: 6000 },
        },
      },
    ],
    [
      "OP15-014",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        label: "Trash an Event from your hand",
        cost: {
          kind: "trash-from-hand",
          count: 1,
          match: { category: "event" },
        },
      },
    ],
    [
      "OP15-052",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxPower: 7000 },
        label: "Bottom-deck one of yours",
        cost: { kind: "bottom-deck-own-character", count: 1 },
      },
    ],
    [
      "OP15-035",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxPower: 7000 },
        label: "Rest 2 of your cards",
        cost: { kind: "rest-own-cards", count: 2 },
      },
    ],
    [
      "OP15-094",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: { category: "character", type: "Straw Hat Crew" },
        excludesSelf: true,
        label: "Trash Roronoa Zoro",
        cost: { kind: "trash-self" },
      },
    ],
    [
      "OP15-098",
      {
        opponentEffectOnly: false,
        opponentOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", type: "Sky Island", minPower: 6000 },
        label: "Take the top Life card",
        cost: { kind: "life-to-hand", count: 1 },
      },
    ],
    [
      "OP15-105",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxPower: 7000 },
        label: "Take the top Life card",
        cost: { kind: "life-to-hand", count: 1 },
      },
    ],
    [
      "OP15-069",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxPower: 7000 },
        label: "Return 1 DON!! card to your DON!! deck",
        cost: { kind: "return-don", count: 1 },
      },
    ],
    [
      "OP15-090",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", maxPower: 7000 },
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
    [
      "OP16-014",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        protects: { category: "character" },
        label: "K.O. Marco",
        cost: { kind: "ko-self" },
      },
    ],
    [
      "OP16-033",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        label: "Rest 2 of your cards",
        cost: { kind: "rest-own-cards", count: 2 },
      },
    ],
    [
      "OP16-018",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        protects: { category: "character", type: "Red-Haired Pirates" },
        label: "Trash a Character with 6000 power or more from your hand",
        cost: {
          kind: "trash-from-hand",
          count: 1,
          match: { category: "character", minPower: 6000 },
        },
      },
    ],
  ],
};
