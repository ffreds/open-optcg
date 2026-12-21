import { type SetMechanics } from "./registry.js";
import { rampActive } from "./st10-shared.js";

export const st10TriggerMechanics: SetMechanics = {
  trigger: [
    [
      // expiresAfterTurns: 2 counts from controller's turn so Trigger on opponent's turn lasts through controller's next turn (Bandai ST10-016#1)
      "ST10-016",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: [], includeLeader: true },
          bind: "st10-gatling-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "st10-gatling-buff",
            amount: 1_000,
            expiresAfterTurns: 2,
          },
        },
      },
    ],
    ["ST10-017", { effect: rampActive }],
  ],
};
