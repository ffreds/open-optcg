import { type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

export const op17MetaMechanics: SetMechanics = {
  onPlay: [
    [
      "ST16-004",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
          },
          bind: "st16-shanks-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st16-shanks-ko" },
        },
      },
    ],
    [
      // excludeSource is deliberately omitted: Law is on board when [On Play] resolves and can bounce itself as cost.
      "OP13-031",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                },
                bind: "op13-law-bounce",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op13-law-bounce",
                  to: { player: "self", zone: "hand" },
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  maxCost: 5,
                },
                bind: "op13-law-play",
                min: 0,
                max: 1,
                effect: {
                  kind: "play",
                  binding: "op13-law-play",
                  rested: true,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP08-051",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            name: "Edward Weevil",
          },
          bind: "op08-buckin-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op08-buckin-buff",
            amount: 2000,
            expiresAfterTurns: 0,
          },
        },
      },
    ] satisfies [string, MechanicProgram],
  ],
};
