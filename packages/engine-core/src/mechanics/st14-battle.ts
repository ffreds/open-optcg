import { type SetMechanics } from "./registry.js";
import { koCostAtMost } from "./op08-shared.js";
import { ownBodyAtCost, robinCostDrop } from "./st14-shared.js";

export const st14BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST14-002",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 1 },
                ownBodyAtCost(8),
              ],
            },
            then: koCostAtMost(4, "st14-usopp-ko"),
          },
        },
      },
    ],
    ["ST14-007", robinCostDrop],
  ],
  counterEvent: [
    [
      "ST14-014",
      {
        cost: 1,
        power: 3_000,
        powerWhen: ownBodyAtCost(8),
      },
    ],
  ],
};
