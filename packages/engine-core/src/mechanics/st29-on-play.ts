import { type SetMechanics } from "./registry.js";
import { lookAndAdd, paidToHand } from "./shared.js";
import { restByOpponentLife } from "./st29-battle.js";

export const st29OnPlayMechanics: SetMechanics = {
  onPlay: [
    ["ST29-002", restByOpponentLife],
    ["ST29-004", lookAndAdd(4, "st29-sanji", { type: "Straw Hat Crew" })],
  ],
  onKo: [
    [
      "ST29-007",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "edge" },
            bind: "st29-chopper-life",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "st29-chopper-life",
                  to: { player: "self", zone: "hand" },
                },
                paidToHand("st29-chopper-life", [
                  {
                    kind: "choose",
                    selector: { player: "self", zone: "hand" },
                    bind: "st29-chopper-bank",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "st29-chopper-bank",
                      to: { player: "self", zone: "life", position: "top" },
                    },
                  },
                ]),
              ],
            },
          },
        },
      },
    ],
  ],
};
