import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  addDonActive,
  addDonRested,
  donMinus,
  drawAndDiscard,
  koCostAtMost,
  payFromHand,
} from "./shared.js";

const playSelf: MechanicEffect = { kind: "play", binding: SOURCE_BINDING };

// ST04-014 Lead Performer "Disaster": its [Main], reused by its [Trigger].
const disaster: MechanicEffect = {
  kind: "sequence",
  effects: [{ kind: "draw", player: "self", count: 1 }, addDonActive],
};

export const st04Mechanics: SetMechanics = {
  activateMain: [
    [
      // CR 3-10-2: an unspecified Life card is the top one; with no Life, nothing happens (ST-04 FAQ).
      "ST04-001",
      {
        oncePerTurn: true,
        requires: { fieldDon: 7 },
        program: {
          effect: donMinus(7, {
            kind: "choose",
            selector: { player: "opponent", zone: "life", position: "top" },
            bind: "st04-kaido-life",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "st04-kaido-life",
              to: { player: "owner", zone: "trash" },
            },
          }),
        },
      },
    ],
    [
      "ST04-017",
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
                  kind: "if",
                  condition: {
                    kind: "leader-has-type",
                    player: "self",
                    type: "Animal Kingdom Pirates",
                  },
                  then: addDonRested,
                },
              ],
            },
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "ST04-002",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            name: "Page One",
            maxCost: 4,
          },
          bind: "st04-ulti-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st04-ulti-play" },
        }),
      },
    ],
    [
      "ST04-003",
      {
        effect: donMinus(5, {
          kind: "sequence",
          effects: [
            koCostAtMost(6, "st04-kaido-ko"),
            {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush",
              expiresAfterTurns: 0,
            },
          ],
        }),
      },
    ],
    ["ST04-004", { effect: donMinus(1, koCostAtMost(4, "st04-king-ko")) }],
    [
      "ST04-005",
      { effect: donMinus(1, drawAndDiscard(2, 1, "st04-queen-discard")) },
    ],
    [
      "ST04-006",
      { effect: donMinus(1, { kind: "draw", player: "self", count: 1 }) },
    ],
    [
      "ST04-008",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "st04-jack-cost",
            1,
            addDonActive,
          ),
        },
      },
    ],
    ["ST04-010", { effect: donMinus(1, koCostAtMost(3, "st04-whos-who-ko")) }],
  ],
  eventMain: [
    ["ST04-014", { cost: 4, program: { effect: disaster } }],
    [
      "ST04-015",
      {
        cost: 6,
        program: {
          effect: {
            kind: "sequence",
            effects: [koCostAtMost(6, "st04-brachio-ko"), addDonActive],
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      // ST-04 FAQ: it can be activated without paying DON!! -1; then nothing happens, so the -1 lives in the program, not as a gate.
      "ST04-016",
      {
        cost: 1,
        power: 0,
        program: {
          effect: donMinus(1, {
            kind: "battle-power",
            player: "self",
            amount: 4_000,
          }),
        },
      },
    ],
  ],
  trigger: [
    ["ST04-010", { effect: playSelf }],
    ["ST04-014", { effect: disaster }],
    ["ST04-015", { effect: addDonActive }],
  ],
};
