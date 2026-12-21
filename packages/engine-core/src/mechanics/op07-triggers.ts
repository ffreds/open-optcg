import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { koCostAtMost, playFromHand } from "./op08-shared.js";
import { op07MainMechanics } from "./op07-main.js";
import { op07BattleMechanics } from "./op07-battle.js";
import {
  addDonActive,
  bounceCostAtMost,
  buffOwnCardForTurn,
  lifeAtMost,
  playSelfBehindVegapunk,
  restCostAtMost,
} from "./op07-shared.js";

const ownEventProgram = (cardNumber: string) => {
  const entry = (op07MainMechanics.eventMain ?? []).find(
    ([number]) => number === cardNumber,
  )?.[1];
  if (!entry) throw new Error(`MISSING_OP07_EVENT_PROGRAM: ${cardNumber}`);
  return entry.program;
};

const ownCounterProgram = (cardNumber: string) => {
  const entry = (op07BattleMechanics.counterEvent ?? []).find(
    ([number]) => number === cardNumber,
  )?.[1];
  if (!entry?.program) {
    throw new Error(`MISSING_OP07_COUNTER_PROGRAM: ${cardNumber}`);
  }
  return entry.program;
};

const selfToHand: MechanicEffect = {
  kind: "move",
  binding: SOURCE_BINDING,
  to: { player: "self", zone: "hand" },
};

const rampActiveProgram = { effect: addDonActive };

export const op07TriggerMechanics: SetMechanics = {
  trigger: [
    ["OP07-008", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP07-016", ownEventProgram("OP07-016")],
    ["OP07-017", ownEventProgram("OP07-017")],
    ["OP07-018", ownCounterProgram("OP07-018")],
    [
      "OP07-056",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op07-slave-arrow-bottom",
              min: 2,
              max: 2,
              effect: {
                kind: "move",
                binding: "op07-slave-arrow-bottom",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP07-035",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 4,
          },
          bind: "op07-karmic-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op07-karmic-ko" },
        },
      },
    ],
    ["OP07-036", { effect: restCostAtMost(4, "op07-asura-trigger-rest") }],
    ["OP07-037", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP07-057", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP07-055",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
            },
            bind: "op07-snake-trigger-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op07-snake-trigger-cost",
                  to: { player: "owner", zone: "hand" },
                },
                bounceCostAtMost(5, "op07-snake-trigger-bounce"),
              ],
            },
          },
        },
      },
    ],
    ["OP07-076", rampActiveProgram],
    ["OP07-078", rampActiveProgram],
    [
      "OP07-094",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", category: "character" },
          bind: "op07-shave-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op07-shave-trigger",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    ["OP07-095", { effect: buffOwnCardForTurn(1_000, "op07-iron-trigger") }],
    ["OP07-096", { effect: koCostAtMost(3, "op07-tempest-trigger") }],
    ["OP07-098", { effect: playSelfBehindVegapunk }],
    ["OP07-100", { effect: playSelfBehindVegapunk }],
    ["OP07-101", { effect: playSelfBehindVegapunk }],
    ["OP07-105", { effect: playSelfBehindVegapunk }],
    ["OP07-110", { effect: playSelfBehindVegapunk }],
    ["OP07-111", { effect: playSelfBehindVegapunk }],
    [
      "OP07-099",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            type: "Egghead",
          },
          bind: "op07-usopp-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op07-usopp-buff",
            amount: 2_000,
            expiresAfterTurns: 2,
          },
        },
      },
    ],
    [
      "OP07-102",
      {
        effect: {
          kind: "sequence",
          effects: [bounceCostAtMost(4, "op07-jinbe-trigger"), selfToHand],
        },
      },
    ],
    [
      "OP07-103",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                type: "Egghead",
              },
              bind: "op07-chopper-grant",
              min: 0,
              max: 1,
              effect: {
                kind: "grant-keyword",
                binding: "op07-chopper-grant",
                keyword: "Blocker",
                expiresAfterTurns: 0,
              },
            },
            selfToHand,
          ],
        },
      },
    ],
    [
      "OP07-104",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Egghead",
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    ["OP07-109", { effect: koCostAtMost(4, "op07-luffy-trigger") }],
    [
      "OP07-113",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Egghead",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              includeLeader: true,
              canRest: true,
            },
            bind: "op07-zoro-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op07-zoro-rest" },
          },
        },
      },
    ],
    [
      "OP07-115",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "Egghead",
            maxCost: 5,
          },
          bind: "op07-quasar-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op07-quasar-play" },
        },
      },
    ],
    ["OP07-116", { effect: restCostAtMost(4, "op07-blaze-trigger") }],
    ["OP07-117", { effect: { kind: "play", binding: SOURCE_BINDING } }],
  ],
  onKo: [
    [
      "OP07-020",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Fish-Man",
          },
          then: playFromHand(
            {
              category: "character",
              anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
              maxCost: 3,
            },
            "op07-aladine-play",
          ),
        },
      },
    ],
    [
      "OP07-105",
      {
        effect: {
          kind: "if",
          condition: lifeAtMost(2),
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "character",
              type: "Egghead",
              maxCost: 4,
              excludeSource: true,
            },
            bind: "op07-pythagoras-play",
            min: 0,
            max: 1,
            effect: {
              kind: "play",
              binding: "op07-pythagoras-play",
              rested: true,
            },
          },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP07-021",
      { effect: { kind: "activate-don", player: "self", count: 1 } },
    ],
    [
      "OP07-117",
      {
        effect: {
          kind: "if",
          condition: lifeAtMost(3),
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Egghead",
              maxCost: 5,
              rested: true,
            },
            bind: "op07-egghead-active",
            min: 0,
            max: 1,
            effect: {
              kind: "update",
              binding: "op07-egghead-active",
              rested: false,
            },
          },
        },
      },
    ],
  ],
};
