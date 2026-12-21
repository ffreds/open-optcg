import { type SetMechanics } from "./registry.js";
import { swordAttacksActive } from "./eb03-on-play.js";

export const eb03BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "EB03-011",
      {
        cost: 1,
        power: 4_000,
        powerWhen: {
          kind: "leader-has-name",
          player: "self",
          name: "Nefeltari Vivi",
        },
      },
    ],
    [
      "EB03-020",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "board", category: "character", type: "FILM" },
              operator: "gte",
              value: 2,
            },
            then: { kind: "battle-power", player: "self", amount: 2_000 },
          },
        },
      },
    ],
    ["EB03-029", { cost: 1, power: 3_000, target: { name: "Boa Hancock" } }],
    ["EB03-038", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["EB03-049", { cost: 1, power: 3_000, target: { isLeader: true } }],
  ],
  whenAttacking: [["EB03-008", swordAttacksActive]],
};
