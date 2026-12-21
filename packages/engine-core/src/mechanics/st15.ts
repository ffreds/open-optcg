import { SOURCE_BINDING } from "../mechanics.js";
import { type MechanicCondition } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

const whitebeardLeader: MechanicCondition = {
  kind: "leader-type-including",
  player: "self",
  text: "Whitebeard Pirates",
};

export const st15Mechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST15-001",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Edward.Newgate",
            },
            then: {
              kind: "restrict-player",
              player: "self",
              restriction: "cannot-life-to-hand",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "ST15-002",
      { effect: { kind: "give-rested-don", player: "self", count: 1 } },
    ],
    [
      "ST15-004",
      {
        effect: {
          kind: "if",
          condition: whitebeardLeader,
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "st15-thatch-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "st15-thatch-debuff",
                  amount: -2_000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "life",
                  position: "top",
                },
                bind: "st15-thatch-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "st15-thatch-life",
                  to: { player: "self", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
  ],
  activateMain: [
    [
      "ST15-002",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCurrentPower: 5_000,
                  },
                  bind: "st15-newgate-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "st15-newgate-ko" },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "ST15-003",
      {
        opponentEffectOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: { player: "self", zone: [], includeLeader: true },
            bind: "st15-kingdew-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "st15-kingdew-buff",
              amount: 2_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
  ],
  replacement: [
    [
      "ST15-005",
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
