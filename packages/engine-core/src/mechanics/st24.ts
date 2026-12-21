import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd } from "./shared.js";

export const st24Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST24-001",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "rested-cards",
            player: "self",
            operator: "gte",
            value: 6,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "st24-bege-trash",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "st24-bege-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    ["ST24-002", lookAndAdd(5, "st24-kid-killer", { type: "Supernovas" })],
  ],
  onOpponentAttack: [
    [
      "ST24-002",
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
                { kind: "activate-don", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "ST24-003",
      { effect: { kind: "activate-don", player: "self", count: 1 } },
    ],
  ],
};
