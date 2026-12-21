import { type SetMechanics } from "./registry.js";

export const st21Mechanics: SetMechanics = {
  activateMain: [
    [
      "ST21-001",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
              },
              bind: "st21-luffy-gift",
              min: 0,
              max: 1,
              effect: {
                kind: "attach-don",
                player: "self",
                from: "rested",
                count: 2,
                target: { binding: "st21-luffy-gift" },
              },
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "ST21-014",
      {
        effect: {
          kind: "give-rested-don",
          player: "self",
          count: 1,
        },
      },
    ],
  ],
  onPlay: [
    [
      "ST21-003",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Straw Hat Crew",
            minCurrentPower: 6_000,
          },
          bind: "st21-003-silencing-target",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "st21-003-silencing-target",
            keyword: "Unblockable",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "ST21-015",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            color: "Red",
            maxPower: 6000,
            excludeName: "Roronoa Zoro",
          },
          bind: "st21-015-free-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st21-015-free-play" },
        },
      },
    ],
  ],
};
