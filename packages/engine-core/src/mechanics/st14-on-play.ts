import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { ownBodyAtCost, robinCostDrop } from "./st14-shared.js";

export const st14OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST14-003",
      {
        effect: {
          kind: "if",
          condition: ownBodyAtCost(6),
          then: koCostAtMost(5, "st14-sanji-ko"),
        },
      },
    ],
    [
      "ST14-006",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "zone-count",
                player: "self",
                zone: "hand",
                operator: "lte",
                value: 6,
              },
              ownBodyAtCost(8),
            ],
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    ["ST14-007", robinCostDrop],
    [
      "ST14-017",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Straw Hat Crew",
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
  ],
};
