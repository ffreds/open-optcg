import { SOURCE_BINDING } from "../mechanics.js";
import { drawThenBottom } from "./op05-on-play.js";
import { type SetMechanics } from "./registry.js";
import { revealTopWhitebeard } from "./st22-shared.js";

export const st22BattleMechanics: SetMechanics = {
  onOpponentAttack: [
    [
      "ST22-002",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                drawThenBottom(1, "st22-izo-bottom"),
              ],
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "ST22-012",
      {
        effect: revealTopWhitebeard("st22-marco-top", {
          kind: "modify-power",
          binding: SOURCE_BINDING,
          amount: 1_000,
          expiresAfterTurns: 1,
        }),
      },
    ],
  ],
  counterEvent: [
    [
      "ST22-016",
      {
        cost: 1,
        power: 0,
        program: {
          effect: revealTopWhitebeard("st22-take-back-top", {
            kind: "battle-power",
            player: "self",
            amount: 4_000,
          }),
        },
      },
    ],
  ],
};
