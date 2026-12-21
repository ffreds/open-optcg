import { type SetMechanics } from "./registry.js";

export const op04Mechanics: SetMechanics = {
  onPlay: [
    [
      "OP04-083",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
              },
              bind: "op04-sabo-protected",
              count: "all",
              effect: {
                kind: "restrict",
                binding: "op04-sabo-protected",
                restriction: "effect-ko-immune",
                expiresAfterTurns: 1,
              },
            },
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op04-sabo-discard",
              min: 2,
              max: 2,
              effect: {
                kind: "move",
                binding: "op04-sabo-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
};
