import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";

export const st38BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST38-001",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "st38-001-attack-trash",
            1,
            { kind: "draw", player: "self", count: 1 },
          ),
        },
      },
    ],
  ],
  counterEvent: [
    [
      "ST38-015",
      {
        cost: 1,
        power: 3_000,
        target: { isLeader: true },
      },
    ],
    [
      "ST38-016",
      {
        cost: 1,
        power: 4_000,
        powerWhen: {
          kind: "zone-count",
          player: "self",
          zone: "trash",
          operator: "gte",
          value: 10,
        },
      },
    ],
  ],
};
