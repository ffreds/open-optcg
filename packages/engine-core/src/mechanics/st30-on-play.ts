import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";
import {
  digForSixThousand,
  restDonForRush,
  sixThousandBody,
} from "./st30-shared.js";

export const st30OnPlayMechanics: SetMechanics = {
  onPlay: [
    ["ST30-002", digForSixThousand("st30-inazuma")],
    [
      // Keep payout nested in choose: if min isn't met, choose is skipped and a flat sequence would still draw.
      "ST30-004",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { ...sixThousandBody, player: "self", zone: "hand" },
            bind: "st30-ivankov-reveal",
            min: 2,
            max: 2,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "reveal", binding: "st30-ivankov-reveal" },
                { kind: "draw", player: "self", count: 3 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "st30-ivankov-trash",
                  min: 2,
                  max: 2,
                  effect: {
                    kind: "move",
                    binding: "st30-ivankov-trash",
                    to: { player: "self", zone: "trash" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "ST30-006",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { ...sixThousandBody, player: "self", zone: "hand" },
            "st30-jinbe-cost",
            1,
            { kind: "draw", player: "self", count: 2 },
          ),
        },
      },
    ],
    ["ST30-007", { effect: restDonForRush }],
    [
      "ST30-010",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
          },
          bind: "st30-crocodile-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "st30-crocodile-lock",
            restriction: "cannot-refresh",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "ST30-008",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { ...sixThousandBody, player: "self", zone: "hand" },
            "st30-marco-cost",
            1,
            { kind: "play", binding: SOURCE_BINDING, rested: true },
          ),
        },
      },
    ],
  ],
};
