import { lookAndReplace } from "./shared.js";
import { revealAndPlayCostTwo } from "./st12-shared.js";
import { type SetMechanics } from "./registry.js";

export const st12OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST12-003",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "board", category: "character" },
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              maxCost: 4,
              excludeName: "Dracule Mihawk",
              anyOf: [{ type: "Muggy Kingdom" }, { attribute: "Slash" }],
            },
            bind: "st12-mihawk-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "st12-mihawk-play", rested: true },
          },
        },
      },
    ],
    [
      "ST12-007",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 2,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 2 },
                {
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "opponent",
                    zone: "life",
                    operator: "gte",
                    value: 3,
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      attribute: "Slash",
                      maxCost: 4,
                      rested: true,
                    },
                    bind: "st12-rika-refresh",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "update",
                      binding: "st12-rika-refresh",
                      rested: false,
                    },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    ["ST12-010", { effect: revealAndPlayCostTwo("st12-ivankov-play") }],
    ["ST12-013", { effect: lookAndReplace(3, "st12-zeff-look", true) }],
    ["ST12-014", { effect: lookAndReplace(3, "st12-duval-look", true) }],
  ],
};
