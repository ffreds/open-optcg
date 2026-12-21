import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd } from "./shared.js";
import { musicSearch } from "./eb02-shared.js";
import { peekAtLife, restOpponentCostFour } from "./eb02-on-play.js";

export const eb02TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "EB02-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 4_000,
          },
          bind: "eb02-007-trigger-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "eb02-007-trigger-ko" },
        },
      },
    ],
    ["EB02-008", musicSearch],
    ["EB02-020", musicSearch],
    ["EB02-031", musicSearch],
    ["EB02-040", musicSearch],
    ["EB02-050", musicSearch],
    ["EB02-058", musicSearch],
    ["EB02-018", { effect: restOpponentCostFour("eb02-018-trigger-rest") }],
    ["EB02-021", { effect: restOpponentCostFour("eb02-021-trigger-rest") }],
    ["EB02-030", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "EB02-055",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "any-of",
                conditions: [
                  { kind: "leader-has-type", player: "self", type: "Fish-Man" },
                  { kind: "leader-has-type", player: "self", type: "Merfolk" },
                ],
              },
              {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "lte",
                value: 2,
              },
            ],
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    ["EB02-056", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
  onKo: [
    [
      "EB02-036",
      {
        effect: donMinus(
          1,
          lookAndAdd(3, "eb02-036-look", { type: "Straw Hat Crew" }).effect,
        ),
      },
    ],
    [
      "EB02-048",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            name: "Laboon",
            maxCost: 4,
          },
          bind: "eb02-048-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "eb02-048-play" },
        },
      },
    ],
    ["EB02-053", peekAtLife],
  ],
  replacement: [
    [
      "EB02-030",
      {
        label: "Trash 1 from hand",
        opponentEffectOnly: false,
        battleOnly: true,
        oncePerTurn: false,
        protects: { category: "character" },
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
  ],
};
