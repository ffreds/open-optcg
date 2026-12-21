import { type CardSelector } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";

const musicCard: Omit<CardSelector, "player" | "zone"> = { type: "Music" };

export const st16Mechanics: SetMechanics = {
  activateMain: [
    [
      "ST16-001",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: { match: { type: "FILM" }, count: 1 },
          restedDon: 1,
        },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand", type: "FILM" },
              "st16-uta-cost",
              1,
              { kind: "give-rested-don", player: "self", count: 1 },
            ),
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "ST16-002",
      {
        oncePerTurn: false,
        requires: { handCardsMatching: { match: musicCard, count: 1 } },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { ...musicCard, player: "self", zone: "hand" },
              bind: "st16-gordon",
              min: 1,
              max: 10,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st16-gordon",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "battle-power",
                    player: "self",
                    amount: 1_000,
                    perCard: "st16-gordon",
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
};
