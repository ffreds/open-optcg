import { type SetMechanics } from "./registry.js";
import { koPowerAtMost } from "./st21-shared.js";

export const st21TriggerMechanics: SetMechanics = {
  onKo: [
    [
      "ST21-004",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 2,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
  ],
  trigger: [
    ["ST21-016", { effect: koPowerAtMost(4_000, "st21-whip-trigger-ko") }],
  ],
};
