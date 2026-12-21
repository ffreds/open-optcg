import { type SetMechanics } from "./registry.js";
import { digForSixThousand } from "./st30-shared.js";

export const st30TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "ST30-015",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 6_000,
          },
          bind: "st30-whitebeard-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st30-whitebeard-ko" },
        },
      },
    ],
    ["ST30-017", digForSixThousand("st30-trouble-trigger")],
  ],
};
