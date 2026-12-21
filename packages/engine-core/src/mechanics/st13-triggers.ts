import { type SetMechanics } from "./registry.js";
import {
  digForABrother,
  restBackIntoLife,
  swapTopOfLife,
} from "./st13-shared.js";

export const st13TriggerMechanics: SetMechanics = {
  onEndOfYourTurn: [
    [
      "ST13-002",
      {
        effect: {
          kind: "select",
          selector: { player: "self", zone: "life", faceUp: true },
          bind: "st13-ace-sweep",
          count: "all",
          effect: {
            kind: "move",
            binding: "st13-ace-sweep",
            to: { player: "self", zone: "trash" },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "ST13-017",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "look-at",
                player: "self",
                count: "all",
                bind: "st13-flame-read",
                zone: "life",
              },
              restBackIntoLife("st13-flame-read"),
            ],
          },
        },
      },
    ],
    [
      "ST13-018",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 0,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
  trigger: [
    ["ST13-017", { effect: swapTopOfLife("st13-flame-swap") }],
    ["ST13-018", { effect: swapTopOfLife("st13-spear-swap") }],
    ["ST13-019", { effect: digForABrother("st13-bond-trigger") }],
  ],
};
