import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus } from "./shared.js";
import { koCostAtMost } from "./eb01-shared.js";
import { costDebuff } from "./eb01-on-play.js";

const burnLifeToOne: MechanicEffect = {
  kind: "trash-life-down-to",
  player: "self",
  size: 1,
};

const trashSelfToPlay = (
  match: { type: string; maxCost: number; excludeName: string },
  bind: string,
  rested: boolean,
  then: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "sequence",
    effects: [
      {
        kind: "move",
        binding: SOURCE_BINDING,
        to: { player: "self", zone: "trash" },
      },
      {
        kind: "choose",
        selector: {
          player: "self",
          zone: "hand",
          category: "character",
          type: match.type,
          maxCost: match.maxCost,
          excludeName: match.excludeName,
        },
        bind,
        min: 0,
        max: 1,
        effect: { kind: "play", binding: bind, ...(rested ? { rested } : {}) },
      },
      then,
    ],
  },
});

const chambresSwap: MechanicEffect = {
  kind: "if",
  condition: {
    kind: "leader-has-type",
    player: "self",
    type: "Supernovas",
  },
  then: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "board",
      category: "character",
    },
    bind: "eb01-chambres-return",
    min: 1,
    max: 1,
    effect: {
      kind: "sequence",
      effects: [
        {
          kind: "move",
          binding: "eb01-chambres-return",
          to: { player: "owner", zone: "hand" },
        },
        {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            maxCost: 2,
            differentColorFromBinding: "eb01-chambres-return",
          },
          bind: "eb01-chambres-play",
          min: 0,
          max: 1,
          effect: {
            kind: "play",
            binding: "eb01-chambres-play",
          },
        },
      ],
    },
  },
};

// Per Q&A EB01-051#1, milling 2 is a cost paid in full or not at all, so K.O. is gated on deck count >= 2.
const fingerPistolKo: MechanicEffect = {
  kind: "if",
  condition: {
    kind: "zone-count",
    player: "self",
    zone: "deck",
    operator: "gte",
    value: 2,
  },
  then: {
    kind: "optional",
    effect: {
      kind: "sequence",
      effects: [
        { kind: "trash-top", player: "self", count: 2 },
        koCostAtMost(5, "eb01-finger-pistol"),
      ],
    },
  },
};

export const eb01MainMechanics: SetMechanics = {
  activateMain: [
    [
      "EB01-007",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "EB01-011",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                minPower: 1_000,
                maxPower: 1_000,
              },
              bind: "eb01-merry-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "move",
                    binding: "eb01-merry-cost",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  { kind: "draw", player: "self", count: 1 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB01-013",
      {
        oncePerTurn: false,
        program: {
          effect: trashSelfToPlay(
            {
              type: "Land of Wano",
              maxCost: 5,
              excludeName: "Kouzuki Hiyori",
            },
            "eb01-hiyori",
            false,
            { kind: "draw", player: "self", count: 1 },
          ),
        },
      },
    ],
    [
      "EB01-016",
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
                    maxCost: 1,
                    rested: true,
                  },
                  bind: "eb01-bingoh",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "eb01-bingoh" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB01-030",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb01-loguetown-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: SOURCE_BINDING,
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  {
                    kind: "move",
                    binding: "eb01-loguetown-cost",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  { kind: "draw", player: "self", count: 2 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB01-040",
      {
        oncePerTurn: true,
        requires: { lifeCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "life",
                position: "top",
                faceUp: false,
              },
              bind: "eb01-kyros-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "update",
                    binding: "eb01-kyros-cost",
                    faceUp: true,
                  },
                  koCostAtMost(0, "eb01-kyros"),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB01-042",
      {
        oncePerTurn: false,
        program: {
          effect: trashSelfToPlay(
            { type: "Dressrosa", maxCost: 3, excludeName: "Scarlet" },
            "eb01-scarlet",
            true,
            costDebuff(2, "eb01-scarlet-cost"),
          ),
        },
      },
    ],
    [
      "EB01-044",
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
                    player: "self",
                    zone: "board",
                    category: "character",
                    name: "Spandam",
                  },
                  bind: "eb01-funkfreed",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "eb01-funkfreed",
                    amount: 3_000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  eventMain: [
    ["EB01-020", { cost: 1, program: { effect: chambresSwap } }],
    [
      "EB01-039",
      {
        cost: 5,
        program: { effect: donMinus(1, koCostAtMost(8, "eb01-ragnaraku")) },
      },
    ],
    ["EB01-051", { cost: 4, program: { effect: fingerPistolKo } }],
    [
      "EB01-059",
      {
        cost: 6,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "eb01-kingdom-come",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "eb01-kingdom-come" },
              },
              burnLifeToOne,
            ],
          },
        },
      },
    ],
    [
      "EB01-060",
      {
        cost: 4,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: ["hand", "trash"],
                  name: "Enel",
                  maxCost: 7,
                },
                bind: "eb01-kami",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "eb01-kami" },
              },
              burnLifeToOne,
            ],
          },
        },
      },
    ],
  ],
};

export { burnLifeToOne, chambresSwap, fingerPistolKo };
