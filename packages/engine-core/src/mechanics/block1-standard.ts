import { type SetMechanics } from "./registry.js";
import { drawAndDiscard, lookAndAdd } from "./shared.js";
import { bounceEitherCostAtMost } from "./op05-shared.js";

// Block 1 card numbers that stay legal in Standard: Super Parallel Rare numbers
// and the Block 4 re-designations (Bandai block-number news, 2026-11-20).
export const block1StandardMechanics: SetMechanics = {
  onBlock: [
    [
      "OP01-039",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 1 },
                {
                  kind: "zone-count",
                  player: "self",
                  zone: "board",
                  operator: "gte",
                  value: 3,
                },
              ],
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    ["OP01-120", { effect: { kind: "disable-blockers", maxPower: 2_000 } }],
  ],
  onPlay: [
    [
      "OP02-005",
      lookAndAdd(5, "op02-dadan-look", {
        category: "character",
        color: "Red",
        minCost: 1,
        maxCost: 1,
      }),
    ],
    ["OP03-044", { effect: drawAndDiscard(2, 2, "op03-kaya-discard") }],
    [
      "OP03-122",
      {
        effect: {
          kind: "sequence",
          effects: [
            bounceEitherCostAtMost(6, "op03-sogeking-bounce"),
            drawAndDiscard(2, 2, "op03-sogeking-discard"),
          ],
        },
      },
    ],
  ],
};
