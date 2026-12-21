import { type MechanicCondition } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { powerDebuff } from "./op08-shared.js";
import { sixThousandBody } from "./st30-shared.js";

const sixThousandBodies = (count: number): MechanicCondition => ({
  kind: "selector-count",
  player: "self",
  selector: { zone: "board", ...sixThousandBody },
  operator: "gte",
  value: count,
});

export const st30BattleMechanics: SetMechanics = {
  whenAttacking: [
    ["ST30-007", { effect: powerDebuff(1_000, "st30-ace-debuff") }],
  ],
  counterEvent: [
    ["ST30-015", { cost: 1, power: 4_000, powerWhen: sixThousandBodies(2) }],
    [
      "ST30-016",
      {
        cost: 1,
        power: 3_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    ...sixThousandBody,
                    name: "Portgas.D.Ace",
                  },
                  operator: "gte",
                  value: 1,
                },
                {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    ...sixThousandBody,
                    name: "Monkey.D.Luffy",
                  },
                  operator: "gte",
                  value: 1,
                },
              ],
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
};
