import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { eb04FingerPistolKo, restOwnCardCost } from "./eb04-main.js";
import {
  playFromHandUpToCost,
  restOpponentCharacterUpToCost,
} from "./eb04-on-play.js";

const triggerDrawTwoTrashOne = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 2 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: bind,
        to: { player: "self", zone: "trash" },
      },
    },
  ],
});

export const eb04TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "EB04-020",
      { effect: restOpponentCharacterUpToCost("eb04-020-trigger-rest", 4) },
    ],
    [
      "EB04-027",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            maxPower: 5_000,
            hasTrigger: true,
          },
          bind: "eb04-027-trigger-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "eb04-027-trigger-play" },
        },
      },
    ],
    ["EB04-041", { effect: triggerDrawTwoTrashOne("eb04-041-trigger-trash") }],
    ["EB04-049", { effect: eb04FingerPistolKo }],
    [
      "EB04-051",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "eb04-051-debuff",
              count: "all",
              effect: {
                kind: "modify-power",
                binding: "eb04-051-debuff",
                amount: -3_000,
                expiresAfterTurns: 0,
              },
            },
            {
              kind: "if",
              condition: {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "eq",
                value: 0,
              },
              then: { kind: "play", binding: SOURCE_BINDING },
            },
          ],
        },
      },
    ],
    [
      "EB04-055",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Revolutionary Army",
              },
              { kind: "combined-life", operator: "lte", value: 5 },
            ],
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    ["EB04-060", { effect: triggerDrawTwoTrashOne("eb04-060-trigger-trash") }],
  ],
  onKo: [
    [
      "EB04-015",
      {
        effect: restOwnCardCost("eb04-015-rest", {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "Fish-Man" },
              { kind: "leader-has-type", player: "self", type: "Merfolk" },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              color: "Green",
              maxCost: 6,
            },
            bind: "eb04-015-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "eb04-015-play" },
          },
        }),
      },
    ],
    [
      "EB04-055",
      {
        effect: playFromHandUpToCost(
          "eb04-055-ko-play",
          "Revolutionary Army",
          4,
        ),
      },
    ],
  ],
};
