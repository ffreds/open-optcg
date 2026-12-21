import { type SetMechanics } from "./registry.js";
import { revealTwoWhitebeard } from "./op08-shared.js";
import { lookAndAdd } from "./shared.js";
import { revealTopWhitebeard } from "./st22-shared.js";

export const st22OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST22-002",
      lookAndAdd(5, "st22-izo", {
        typeIncluding: "Whitebeard Pirates",
        excludeName: "Izo",
      }),
    ],
    [
      "ST22-003",
      {
        effect: revealTopWhitebeard("st22-newgate-top", {
          kind: "draw",
          player: "self",
          count: 2,
        }),
      },
    ],
    [
      "ST22-006",
      {
        effect: revealTopWhitebeard("st22-jozu-top", {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "st22-jozu-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "st22-jozu-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        }),
      },
    ],
    [
      "ST22-011",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: revealTwoWhitebeard("st22-whitey-reveal", {
            kind: "select",
            selector: {
              player: "self",
              zone: [],
              includeLeader: true,
              typeIncluding: "Whitebeard Pirates",
            },
            bind: "st22-whitey-buff",
            count: 1,
            effect: {
              kind: "modify-power",
              binding: "st22-whitey-buff",
              amount: 2_000,
              expiresAfterTurns: 0,
            },
          }),
        },
      },
    ],
  ],
};
