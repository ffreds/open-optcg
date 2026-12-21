import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, drawAndDiscard, lookAndReplace } from "./shared.js";
import { bounceEitherCostAtMost } from "./op05-shared.js";
import { buryCostAtMost } from "./op07-shared.js";

const hasDon = (value: number) =>
  ({ kind: "source-attached-don", operator: "gte", value }) as const;

// ST03-015 Sables: its [Main], reused by its [Trigger].
const sables: MechanicEffect = bounceEitherCostAtMost(7, "st03-sables-bounce");
// ST03-016 Thrust Pad Cannon: its [Counter], reused by its [Trigger].
const thrustPad: MechanicEffect = bounceEitherCostAtMost(
  3,
  "st03-thrust-pad-bounce",
);

export const st03Mechanics: SetMechanics = {
  activateMain: [
    [
      "ST03-001",
      {
        oncePerTurn: true,
        requires: { fieldDon: 4 },
        program: {
          effect: donMinus(4, bounceEitherCostAtMost(5, "st03-croc-bounce")),
        },
      },
    ],
    [
      "ST03-007",
      {
        oncePerTurn: true,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "if",
            condition: hasDon(1),
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 2 },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "deck",
                      category: "character",
                      name: "Pacifista",
                      maxCost: 4,
                    },
                    bind: "st03-sentomaru-play",
                    min: 0,
                    max: 1,
                    effect: { kind: "play", binding: "st03-sentomaru-play" },
                  },
                  { kind: "shuffle-deck", player: "self" },
                ],
              },
            },
          },
        },
      },
    ],
  ],
  onBlock: [
    [
      "ST03-003",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: hasDon(1),
            then: buryCostAtMost(2, "st03-croc-bury"),
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "ST03-004",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            anyOf: [
              { type: "The Seven Warlords of the Sea" },
              { type: "Thriller Bark Pirates" },
            ],
            maxCost: 4,
            excludeName: "Gecko Moria",
          },
          bind: "st03-moria-add",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "st03-moria-add",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "ST03-009",
      { effect: bounceEitherCostAtMost(7, "st03-doflamingo-bounce") },
    ],
    ["ST03-010", { effect: lookAndReplace(3, "st03-kuma-look", true) }],
    ["ST03-014", { effect: bounceEitherCostAtMost(3, "st03-teach-bounce") }],
  ],
  whenAttacking: [
    [
      "ST03-005",
      {
        effect: {
          kind: "if",
          condition: hasDon(1),
          then: drawAndDiscard(2, 2, "st03-mihawk-discard"),
        },
      },
    ],
  ],
  eventMain: [["ST03-015", { cost: 4, program: { effect: sables } }]],
  counterEvent: [
    ["ST03-016", { cost: 2, power: 0, program: { effect: thrustPad } }],
    [
      "ST03-017",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 3,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
  trigger: [
    ["ST03-010", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["ST03-013", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["ST03-015", { effect: sables }],
    ["ST03-016", { effect: thrustPad }],
  ],
};
