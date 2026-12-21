import { lookAndAdd, trashForBattlePower } from "./shared.js";
import { type SetMechanics } from "./registry.js";

export const op03Mechanics: SetMechanics = {
  onPlay: [
    [
      "OP03-008",
      lookAndAdd(5, "op03-buggy-look", { color: "Red", category: "event" }),
    ],
    [
      "OP03-048",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-name", player: "self", name: "Nami" },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
            },
            bind: "op03-nojiko-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op03-nojiko-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      // Bandai OP03-072 Q&A 1: power boost is inside the paid branch so declining the hand trash grants no power.
      "OP03-072",
      {
        cost: 0,
        trashFromHand: 1,
        power: 0,
        program: trashForBattlePower(3000, "op03-jet-gatling-cost"),
      },
    ],
    [
      "OP03-097",
      {
        cost: 0,
        trashFromHand: 1,
        power: 0,
        program: trashForBattlePower(3000, "op03-six-king-pistol-cost"),
      },
    ],
  ],
  trigger: [
    [
      "OP03-072",
      { effect: { kind: "add-don", player: "self", count: 1, rested: false } },
    ],
    [
      "OP03-097",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 1,
              },
              bind: "op03-six-king-pistol-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op03-six-king-pistol-ko" },
            },
          ],
        },
      },
    ],
  ],
};
