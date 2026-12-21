import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndReplace, skypieaDrawOnPlay } from "./shared.js";

export const op16EnelMechanics: SetMechanics = {
  eventMain: [
    [
      "OP15-075",
      {
        cost: 0,
        donMinus: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Enel",
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    includeLeader: true,
                  },
                  bind: "thor-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "thor-buff",
                    amount: 1_000,
                    expiresAfterTurns: 0,
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCurrentPower: 3_000,
                  },
                  bind: "thor-target",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "thor-target" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP15-076",
      {
        cost: 0,
        donMinus: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Enel",
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "kiten-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "kiten-target",
                    amount: -1_000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP15-077",
      {
        cost: 0,
        donMinus: 1,
        program: {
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
                  rested: true,
                  maxCurrentPower: 6_000,
                },
                bind: "dragon-target",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "dragon-target",
                  restriction: "cannot-refresh",
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-078",
      {
        cost: 0,
        donMinus: 2,
        program: {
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
                  rested: false,
                  maxCurrentPower: 5_000,
                },
                bind: "mamaragan-target",
                min: 0,
                max: 1,
                effect: {
                  kind: "update",
                  binding: "mamaragan-target",
                  rested: true,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-074",
      {
        cost: 0,
        donMinus: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Enel",
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                  },
                  bind: "varie-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-cost",
                    binding: "varie-target",
                    amount: 2,
                    expiresAfterTurns: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP13-076",
      {
        cost: 0,
        restDon: 5,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "given-don",
              player: "self",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "departure-target",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "departure-target",
                amount: -8_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP05-077",
      {
        cost: 2,
        donMinus: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "gamma-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "gamma-target",
              amount: -5_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "OP15-061",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "lte",
            value: 6,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "ohm-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "ohm-target",
              amount: -1_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      // Bandai ruling (OP15-066): both looked-at cards go to the same end (top or bottom), in any order.
      "OP15-066",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "lte",
            value: 6,
          },
          then: lookAndReplace(2, "satori-look", true),
        },
      },
    ],
  ],
  activateMain: [
    [
      // Hand trash follows "Then," (effect, not cost): an empty hand still activates for [Blocker] and skips the discard.
      "OP15-060",
      {
        oncePerTurn: false,
        requires: { fieldDon: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "return-don", player: "self", count: 1 },
              {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Blocker",
                expiresAfterTurns: 1,
              },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "enel-blocker-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "enel-blocker-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
  ],
  onPlay: [
    ["OP15-061", skypieaDrawOnPlay],
    ["OP15-066", skypieaDrawOnPlay],
    ["OP15-067", skypieaDrawOnPlay],
    ["OP15-063", skypieaDrawOnPlay],
    [
      // Keep draw inside choose's continuation: a skipped choose still executes subsequent sequence steps, which would draw without paying.
      "OP09-072",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "gte",
            value: 1,
          },
          then: donMinus(2, {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "franky-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "franky-cost",
                  to: { player: "self", zone: "trash" },
                },
                { kind: "draw", player: "self", count: 2 },
              ],
            },
          }),
        },
      },
    ],
    [
      "OP16-073",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "add-don", player: "self", count: 1, rested: false },
            { kind: "add-don", player: "self", count: 1, rested: true },
          ],
        },
      },
    ],
    [
      "OP10-067",
      {
        effect: donMinus(1, {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "event",
                color: "Purple",
                maxCost: 5,
              },
              bind: "pink-recover",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "pink-recover",
                to: { player: "self", zone: "hand" },
              },
            },
            { kind: "activate-don", player: "self", count: 1 },
          ],
        }),
      },
    ],
  ],
  onKo: [
    [
      "OP15-063",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "lte",
            value: 6,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 2_000,
            },
            bind: "gedatsu-target",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "gedatsu-target" },
          },
        },
      },
    ],
  ],
  trigger: [
    [
      "OP05-077",
      {
        effect: {
          kind: "optional",
          effect: { kind: "add-don", player: "self", count: 1, rested: false },
        },
      },
    ],
  ],
};
