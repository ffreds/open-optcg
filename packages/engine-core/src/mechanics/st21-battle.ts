import { type SetMechanics } from "./registry.js";
import { koPowerAtMost } from "./st21-shared.js";

export const st21BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST21-010",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 2,
          },
          then: koPowerAtMost(4_000, "st21-robin-ko"),
        },
      },
    ],
    [
      "ST21-012",
      { effect: { kind: "give-rested-don", player: "self", count: 2 } },
    ],
  ],
};
