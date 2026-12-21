import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus } from "./shared.js";
import { addActiveDon, impelDownLeader } from "./eb01-shared.js";
import { chambresSwap, fingerPistolKo } from "./eb01-main.js";

const bounceToOwner = (
  maxCost: number,
  zone: "hand" | "deck",
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "either",
    zone: "board",
    category: "character",
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "move",
    binding: bind,
    to:
      zone === "deck"
        ? { player: "owner", zone: "deck", position: "bottom" }
        : { player: "owner", zone: "hand" },
  },
});

export const eb01TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "EB01-010",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxPower: 5_000,
          },
          bind: "eb01-010-trigger",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "eb01-010-trigger" },
        },
      },
    ],
    ["EB01-020", { effect: chambresSwap }],
    ["EB01-028", { effect: bounceToOwner(3, "deck", "eb01-028-trigger") }],
    ["EB01-029", { effect: bounceToOwner(8, "hand", "eb01-029-trigger") }],
    ["EB01-030", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "EB01-035",
      { effect: donMinus(1, { kind: "play", binding: SOURCE_BINDING }) },
    ],
    [
      "EB01-038",
      { effect: donMinus(1, { kind: "draw", player: "self", count: 2 }) },
    ],
    ["EB01-039", { effect: addActiveDon(1) }],
    ["EB01-051", { effect: fingerPistolKo }],
    [
      "EB01-053",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
          },
          bind: "eb01-053-trigger",
          min: 0,
          max: 2,
          effect: {
            kind: "modify-power",
            binding: "eb01-053-trigger",
            amount: -3_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "EB01-059",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCostFromZoneCount: { player: "either", zone: "life" },
          },
          bind: "eb01-059-trigger",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "eb01-059-trigger" },
        },
      },
    ],
    [
      "EB01-060",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb01-060-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb01-060-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
  onKo: [
    [
      "EB01-036",
      {
        effect: {
          kind: "if",
          condition: impelDownLeader,
          then: { kind: "add-don", player: "self", count: 1, rested: true },
        },
      },
    ],
    [
      "EB01-057",
      {
        opponentEffectOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "deck", position: "top" },
            bind: "eb01-shirahoshi-life",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "eb01-shirahoshi-life",
              to: { player: "self", zone: "life", position: "top" },
            },
          },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "EB01-021",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Impel Down",
              minCost: 2,
            },
            bind: "eb01-hannyabal",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb01-hannyabal",
                  to: { player: "owner", zone: "hand" },
                },
                addActiveDon(1),
              ],
            },
          },
        },
      },
    ],
    [
      "EB01-022",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 2,
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
  ],
};
