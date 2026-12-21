import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { costDebuff } from "./op08-shared.js";
import { type SetMechanics } from "./registry.js";

const ifBlackbeardLeader = (effect: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "leader-has-type",
    player: "self",
    type: "Blackbeard Pirates",
  },
  then: effect,
});

export const st27Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST27-004",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand" },
          bind: "st27-wolf-cost",
          min: 1,
          max: 1,
          effect: {
            kind: "move",
            binding: "st27-wolf-cost",
            to: { player: "self", zone: "trash" },
          },
        },
      },
    ],
  ],
  activateMain: [
    [
      // Leader check sits inside the cost because the printed gate is post-colon; non-Blackbeard Leaders still pay.
      "ST27-001",
      {
        oncePerTurn: true,
        program: {
          // Top-level if gates legalActions when no active Fullalead exists so oncePerTurn is not burned on an unpayable cost.
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "stage", name: "Fullalead", rested: false },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "stage",
                  name: "Fullalead",
                  rested: false,
                },
                bind: "st27-pizarro-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest", binding: "st27-pizarro-cost" },
                    ifBlackbeardLeader({
                      kind: "modify-power",
                      binding: SOURCE_BINDING,
                      amount: 4_000,
                      expiresAfterTurns: 0,
                    }),
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "ST27-002",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                ifBlackbeardLeader(costDebuff(1, "st27-devon-cost")),
              ],
            },
          },
        },
      },
    ],
    [
      "EB01-048",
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
                costDebuff(4, "eb01-laboon-cost"),
              ],
            },
          },
        },
      },
    ],
    [
      "ST27-005",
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
                    player: "either",
                    zone: "board",
                    category: "character",
                    maxCost: 3,
                  },
                  bind: "st27-teach-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "st27-teach-ko" },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  onKo: [
    ["ST27-001", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["ST27-002", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "ST27-003",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "Blackbeard Pirates",
            maxCost: 5,
          },
          bind: "st27-kuzan-revive",
          min: 0,
          max: 1,
          effect: {
            kind: "play",
            binding: "st27-kuzan-revive",
            rested: true,
          },
        },
      },
    ],
    [
      "ST27-005",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "trash", color: "Black" },
          bind: "st27-teach-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "st27-teach-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "PRB02-015",
      {
        effect: ifBlackbeardLeader({
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxBaseCost: 4,
          },
          bind: "prb02-shiryu-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "prb02-shiryu-ko" },
        }),
      },
    ],
  ],
};
