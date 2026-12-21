import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

export const op02Mechanics: SetMechanics = {
  onPlay: [
    [
      "OP02-013",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op02-ace-debuff",
              min: 0,
              max: 2,
              effect: {
                kind: "modify-power",
                binding: "op02-ace-debuff",
                amount: -3_000,
                expiresAfterTurns: 0,
              },
            },
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Whitebeard Pirates",
              },
              then: {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Rush",
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
  ],
};
