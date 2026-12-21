import { SOURCE_BINDING, type MechanicProgram } from "../mechanics.js";
import { lookAndAdd } from "./shared.js";
import { type SetMechanics } from "./registry.js";

export const op16AceMechanics: SetMechanics = {
  onPlay: [
    [
      "OP13-016",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-name", player: "self", name: "Sabo" },
              {
                kind: "leader-has-name",
                player: "self",
                name: "Portgas.D.Ace",
              },
              {
                kind: "leader-has-name",
                player: "self",
                name: "Monkey.D.Luffy",
              },
            ],
          },
          then: lookAndAdd(4, "op13-garp-look", { minCost: 3 }).effect,
        },
      } satisfies MechanicProgram,
    ],
  ],
  activateMain: [
    [
      // requires.activeDon guards against an infinite no-op activation loop at 0 active DON!! since oncePerTurn is false.
      "OP13-007",
      {
        oncePerTurn: false,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "give-rested-don",
                  player: "self",
                  count: 1,
                  from: "active",
                },
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op13-asl-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op13-asl-debuff",
                    amount: -3000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
};
