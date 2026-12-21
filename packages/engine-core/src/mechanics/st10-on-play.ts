import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { bepoRamp, kidLeaderBuff, rampActive } from "./st10-shared.js";

export const st10OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST10-004",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "opponent",
            selector: {
              zone: "board",
              category: "character",
              minCurrentPower: 5_000,
            },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "ST10-008",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "lte",
            value: 3,
          },
          then: { kind: "add-don", player: "self", count: 2, rested: true },
        },
      },
    ],
    [
      "ST10-009",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                rampActive,
              ],
            },
          },
        },
      },
    ],
    ["ST10-012", bepoRamp],
    ["ST10-013", kidLeaderBuff],
  ],
};
