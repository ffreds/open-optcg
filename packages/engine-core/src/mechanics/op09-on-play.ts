import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  donMinus,
  donMinusOrMore,
  drawAndDiscard,
  lifeToHandCost,
  lookAndAdd,
  paidToHand,
} from "./shared.js";
import { twoRestedCharacters } from "./op09-shared.js";

export const op09OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP09-002",
      lookAndAdd(5, "op09-uta-looked", { type: "Red-Haired Pirates" }),
    ],
    [
      "OP09-005",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "opponent",
            selector: { zone: "board", category: "character", minPower: 5000 },
            operator: "gte",
            value: 2,
          },
          then: drawAndDiscard(2, 1, "op09-refill-discard"),
        },
      },
    ],
    [
      "OP09-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: [],
            includeLeader: true,
            maxCurrentPower: 4000,
          },
          bind: "op09-heat-leader",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op09-heat-leader",
            amount: 1000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      // Bandai OP09-009 ruling: trashes via move rather than knock-out so On K.O. effects do not fire.
      "OP09-009",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 6000,
          },
          bind: "op09-beckman-trash",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op09-beckman-trash",
            to: { player: "owner", zone: "trash" },
          },
        },
      },
    ],
    [
      "OP09-010",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand", name: "Monster" },
          bind: "op09-bonk-monster",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op09-bonk-monster" },
        },
      },
    ],
    [
      "OP09-013",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: [], includeLeader: true },
          bind: "op09-yasopp-leader",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op09-yasopp-leader",
            amount: 1000,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP09-014",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            keyword: "Blocker",
            maxCurrentPower: 4000,
          },
          bind: "op09-limejuice-blocker",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op09-limejuice-blocker",
            restriction: "cannot-block",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP09-023",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "ODYSSEY",
          },
          then: { kind: "activate-don", player: "self", count: 3 },
        },
      },
    ],
    [
      "OP09-024",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: drawAndDiscard(2, 2, "op09-refill-discard"),
        },
      },
    ],
    [
      "OP09-026",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
            },
            bind: "op09-sakazuki-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op09-sakazuki-ko" },
          },
        },
      },
    ],
    [
      "OP09-030",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "board", category: "character" },
            bind: "op09-law-bounce",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op09-law-bounce",
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    type: "ODYSSEY",
                    category: "character",
                    maxCost: 3,
                    excludeName: "Trafalgar Law",
                  },
                  bind: "op09-law-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op09-law-play" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-033",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              anyOf: [{ type: "ODYSSEY" }, { type: "Straw Hat Crew" }],
            },
            bind: "op09-robin-immune",
            count: "all",
            effect: {
              kind: "restrict",
              binding: "op09-robin-immune",
              restriction: "ko-immune",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "OP09-034",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op09-perona-looked", {
              anyOf: [
                { name: "Dracule Mihawk" },
                { type: "Thriller Bark Pirates" },
              ],
            }).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op09-perona-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op09-perona-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP09-035",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
              canRest: true,
              rested: false,
            },
            bind: "op09-ace-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op09-ace-rest" },
          },
        },
      },
    ],
    [
      "OP09-036",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "rest-opponent-cards",
            player: "opponent",
            count: 1,
            maxCost: 6,
          },
        },
      },
    ],
    [
      "OP09-037",
      lookAndAdd(5, "op09-lim-looked", {
        type: "ODYSSEY",
        excludeName: "Lim",
      }),
    ],
    [
      "OP09-046",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            maxCost: 5,
            anyOf: [
              { type: "Cross Guild" },
              { typeIncluding: "Baroque Works" },
            ],
          },
          bind: "op09-crocodile-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op09-crocodile-play" },
        },
      },
    ],
    ["OP09-048", { effect: drawAndDiscard(2, 1, "op09-refill-discard") }],
    [
      "OP09-051",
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
              bind: "op09-buggy-bury",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op09-buggy-bury",
                to: { player: "owner", zone: "deck", position: "bottom" },
              },
            },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: "board",
                  category: "character",
                  minCost: 5,
                },
                operator: "gte",
                value: 5,
              },
              then: { kind: "sequence", effects: [] },
              else: {
                kind: "move",
                binding: SOURCE_BINDING,
                to: { player: "owner", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP09-053",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op09-mohji-looked", { name: "Richie" }).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand", name: "Richie" },
              bind: "op09-mohji-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op09-mohji-play" },
            },
          ],
        },
      },
    ],
    [
      "OP09-056",
      lookAndAdd(4, "op09-galdino-looked", {
        excludeName: "Mr.3(Galdino)",
        anyOf: [{ type: "Cross Guild" }, { typeIncluding: "Baroque Works" }],
      }),
    ],
    [
      "OP09-064",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "self",
            zone: [],
            includeLeader: true,
            type: "Kid Pirates",
            rested: true,
          },
          bind: "op09-killer-leader",
          min: 0,
          max: 1,
          effect: {
            kind: "update",
            binding: "op09-killer-leader",
            rested: false,
          },
        }),
      },
    ],
    [
      "OP09-065",
      {
        effect: donMinusOrMore(1, {
          kind: "sequence",
          effects: [
            {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush",
              expiresAfterTurns: 0,
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 6,
                canRest: true,
                rested: false,
              },
              bind: "op09-sanji-rest",
              min: 0,
              max: 1,
              effect: { kind: "rest", binding: "op09-sanji-rest" },
            },
          ],
        }),
      },
    ],
    [
      "OP09-066",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don-versus",
            player: "self",
            operator: "lt",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 3,
            },
            bind: "op09-jean-bart-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op09-jean-bart-ko" },
          },
        },
      },
    ],
    [
      "OP09-070",
      {
        effect: donMinusOrMore(1, {
          kind: "give-rested-don",
          player: "self",
          count: 2,
        }),
      },
    ],
    [
      "OP09-075",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "top" },
            bind: "op09-kid-life",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op09-kid-life",
                  to: { player: "self", zone: "hand" },
                },
                paidToHand("op09-kid-life", [
                  {
                    kind: "if",
                    condition: {
                      kind: "leader-has-type",
                      player: "self",
                      type: "Kid Pirates",
                    },
                    then: {
                      kind: "add-don",
                      player: "self",
                      count: 1,
                      rested: false,
                    },
                  },
                ]),
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-076",
      {
        effect: donMinusOrMore(1, {
          kind: "add-don",
          player: "self",
          count: 1,
          rested: false,
        }),
      },
    ],
    [
      "OP09-085",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "Thriller Bark Pirates",
            maxCost: 2,
          },
          bind: "op09-moria-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op09-moria-play", rested: true },
        },
      },
    ],
    [
      "OP09-087",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "hand",
            operator: "gte",
            value: 5,
          },
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            bind: "op09-pudding-discard",
            min: 1,
            max: 1,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op09-pudding-discard",
              to: { player: "opponent", zone: "trash" },
            },
          },
        },
      },
    ],
    [
      "OP09-101",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 3,
          },
          bind: "op09-kuzan-life",
          min: 1,
          max: 1,
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choice",
                branches: [
                  {
                    id: "top",
                    label: "Place it on top of their Life cards",
                    effect: {
                      kind: "move",
                      binding: "op09-kuzan-life",
                      faceUp: true,
                      to: {
                        player: "opponent",
                        zone: "life",
                        position: "top",
                      },
                    },
                  },
                  {
                    id: "bottom",
                    label: "Place it at the bottom of their Life cards",
                    effect: {
                      kind: "move",
                      binding: "op09-kuzan-life",
                      faceUp: true,
                      to: {
                        player: "opponent",
                        zone: "life",
                        position: "bottom",
                      },
                    },
                  },
                ],
              },
              {
                kind: "choose",
                selector: { player: "opponent", zone: "hand" },
                bind: "op09-kuzan-discard",
                min: 1,
                max: 1,
                chooser: "opponent",
                effect: {
                  kind: "move",
                  binding: "op09-kuzan-discard",
                  to: { player: "opponent", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP09-102",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Nico Robin",
          },
          then: lookAndAdd(3, "op09-clover-looked", { hasTrigger: true })
            .effect,
        },
      },
    ],
    [
      // Bandai OP09-103 ruling: choosing no Character draws nothing; guard is needed because an empty choose still runs its continuation.
      "OP09-103",
      lifeToHandCost({
        kind: "choose",
        selector: {
          player: "self",
          zone: "hand",
          category: "character",
          type: "Revolutionary Army",
          maxCost: 4,
        },
        bind: "op09-koala-play",
        min: 0,
        max: 1,
        effect: {
          kind: "sequence",
          effects: [
            { kind: "play", binding: "op09-koala-play" },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: { zone: "board", binding: "op09-koala-play" },
                operator: "gte",
                value: 1,
              },
              then: { kind: "draw", player: "self", count: 1 },
            },
          ],
        },
      }),
    ],
    [
      "OP09-104",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                type: "Revolutionary Army",
              },
              bind: "op09-sabo-life",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op09-sabo-life",
                faceUp: true,
                to: { player: "self", zone: "life", position: "top" },
              },
            },
            {
              kind: "if",
              condition: {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "gte",
                value: 2,
              },
              then: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "life",
                  position: "edge",
                },
                bind: "op09-sabo-take",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op09-sabo-take",
                  to: { player: "self", zone: "hand" },
                },
              },
            },
          ],
        },
      },
    ],
    [
      "OP09-106",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: [],
            includeLeader: true,
            name: "Nico Robin",
          },
          bind: "op09-olvia-leader",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op09-olvia-leader",
            amount: 3000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP09-107",
      {
        effect: {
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
              player: "opponent",
              zone: "life",
              position: "top",
            },
            bind: "op09-robin-life",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op09-robin-life",
              to: { player: "owner", zone: "trash" },
            },
          },
        },
      },
    ],
    ["OP09-110", { effect: drawAndDiscard(2, 2, "op09-refill-discard") }],
    [
      "OP09-114",
      {
        effect: {
          kind: "if",
          condition: { kind: "combined-life", operator: "lte", value: 5 },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 2000,
            },
            bind: "op09-lindbergh-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op09-lindbergh-ko" },
          },
        },
      },
    ],
    [
      "OP09-119",
      {
        effect: donMinusOrMore(1, {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush",
              expiresAfterTurns: 0,
            },
          ],
        }),
      },
    ],
  ],
};
