import { type SetMechanics } from "./registry.js";
import { buffOwnCardForTurn } from "./op07-shared.js";

export const st21MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST21-009",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 2,
            type: "Straw Hat Crew",
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST21-016",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(1_000, "st21-whip-buff"),
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCurrentPower: 4_000,
                },
                bind: "st21-whip-silence",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "st21-whip-silence",
                  restriction: "cannot-block",
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
  ],
};
