import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  asOnPlayTrigger,
  lifeToHandCost,
  playThrillerBarkFromTrashRested,
  preventCostSixAttack,
  rayleighRemoval,
  thrillerBarkInTrash,
} from "./shared.js";

export const op16NamiMechanics: SetMechanics = {
  activateMain: [
    [
      "P-096",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            name: "Nami",
          },
        },
      },
    ],
    [
      "OP15-114",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            type: "Sky Island",
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "EB03-053",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "attach-don",
              player: "self",
              from: "rested",
              count: 1,
              target: "leader",
            },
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
                kind: "optional",
                effect: {
                  kind: "select",
                  selector: {
                    player: "opponent",
                    zone: "life",
                    position: "top",
                  },
                  bind: "opponent-life",
                  count: 1,
                  effect: {
                    kind: "move",
                    binding: "opponent-life",
                    to: { player: "opponent", zone: "hand" },
                  },
                },
              },
            },
          ],
        },
      },
    ],
    [
      "EB03-055",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "select",
            selector: { player: "self", zone: "life", position: "top" },
            bind: "trashed-life",
            count: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "trashed-life",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-type",
                    player: "self",
                    type: "Straw Hat Crew",
                  },
                  then: {
                    kind: "select",
                    selector: { player: "self", zone: "deck", limit: 2 },
                    bind: "replacement-life",
                    count: 2,
                    effect: {
                      kind: "move",
                      binding: "replacement-life",
                      to: { player: "self", zone: "life", position: "top" },
                      faceUp: false,
                    },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP16-119",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "look-at", player: "self", count: 3, bind: "teach-looked" },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "teach-looked",
              },
              bind: "teach-life",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "teach-life",
                to: { player: "self", zone: "life", position: "top" },
                faceUp: false,
              },
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "teach-looked",
              },
              bind: "teach-rest",
              count: 3,
              effect: {
                kind: "move",
                binding: "teach-rest",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP14-104",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "play",
              label: "Play a Thriller Bark Character from your trash",
              effect: {
                kind: "choose",
                selector: thrillerBarkInTrash,
                bind: "moria-target",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "moria-target" },
              },
            },
            {
              id: "life",
              label:
                "Add a Thriller Bark Character from your trash face-up to the top of your Life cards",
              effect: {
                kind: "choose",
                selector: thrillerBarkInTrash,
                bind: "moria-target",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "moria-target",
                  to: { player: "self", zone: "life", position: "top" },
                  faceUp: true,
                },
              },
            },
            { id: "skip", label: "Select no card" },
          ],
        },
      },
    ],
    [
      "OP15-114",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "life", position: "top", faceUp: false },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "select",
              selector: {
                player: "self",
                zone: "life",
                position: "top",
                faceUp: false,
              },
              bind: "face-up-life",
              count: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "update", binding: "face-up-life", faceUp: true },
                  {
                    kind: "select",
                    selector: { player: "opponent", zone: "board", limit: 5 },
                    bind: "opponent-board",
                    count: 5,
                    effect: {
                      kind: "sequence",
                      effects: [
                        {
                          kind: "modify-power",
                          binding: "opponent-board",
                          amount: -2000,
                          expiresAfterTurns: 0,
                        },
                        {
                          kind: "select",
                          selector: {
                            player: "opponent",
                            zone: "board",
                            maxCurrentPower: 0,
                            limit: 5,
                          },
                          bind: "zero-power",
                          count: 5,
                          effect: { kind: "knock-out", binding: "zero-power" },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "P-096",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "girl-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "girl-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP15-047",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", category: "character" },
          bind: "unblockable-target",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "unblockable-target",
            keyword: "Unblockable",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP09-112",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP13-054",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "optional",
                effect: {
                  kind: "attach-don",
                  player: "self",
                  from: "rested",
                  count: 1,
                  target: "leader",
                },
              },
            ],
          },
        },
      },
    ],
    ["OP14-108", rayleighRemoval],
    [
      "OP13-042",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "discard",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "discard",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "optional",
                    effect: {
                      kind: "attach-don",
                      player: "self",
                      from: "rested",
                      count: 2,
                      target: "leader",
                    },
                  },
                  {
                    kind: "choose",
                    selector: { player: "self", zone: "board" },
                    bind: "don-target",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "attach-don",
                      player: "self",
                      from: "rested",
                      count: 2,
                      target: { binding: "don-target" },
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
    [
      "EB04-058",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "select",
            selector: { player: "self", zone: "deck", position: "top" },
            bind: "new-life",
            count: 1,
            effect: {
              kind: "move",
              binding: "new-life",
              to: { player: "self", zone: "life", position: "top" },
              faceUp: false,
            },
          },
        },
      },
    ],
    [
      "OP15-113",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "discard",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "discard",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "select",
                  selector: { player: "self", zone: "deck", position: "top" },
                  bind: "new-life",
                  count: 1,
                  effect: {
                    kind: "move",
                    binding: "new-life",
                    to: { player: "self", zone: "life", position: "top" },
                    faceUp: false,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP14-111", preventCostSixAttack],
    [
      "OP06-106",
      lifeToHandCost({
        kind: "choose",
        selector: { player: "self", zone: "hand" },
        bind: "replacement-life",
        min: 0,
        max: 1,
        effect: {
          kind: "move",
          binding: "replacement-life",
          to: { player: "self", zone: "life", position: "top" },
        },
      }),
    ],
    [
      "OP11-106",
      lifeToHandCost({
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCost: 5,
        },
        bind: "ko-target",
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: "ko-target" },
      }),
    ],
  ],
  onKo: [
    ["PRB02-008", { effect: { kind: "draw", player: "self", count: 2 } }],
    [
      "OP06-104",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: {
            kind: "select",
            selector: { player: "self", zone: "deck", position: "top" },
            bind: "new-life",
            count: 1,
            effect: {
              kind: "move",
              binding: "new-life",
              to: { player: "self", zone: "life", position: "top" },
              faceUp: false,
            },
          },
        },
      },
    ],
    ["OP14-111", preventCostSixAttack],
    [
      "OP14-110",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            maxCost: 4,
            hasTrigger: true,
            excludeName: "Dr. Hogback",
            excludeSource: true,
          },
          bind: "free-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "free-play" },
        },
      },
    ],
    [
      "EB03-055",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "opponent" },
          then: {
            kind: "optional",
            effect: { kind: "deal-damage", player: "opponent" },
          },
        },
      },
    ],
    [
      // Use choose(min: 1), not select: select binds nothing on no valid target and would let the play resolve unpaid.
      "EB03-053",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "life",
              position: "top",
              faceUp: false,
            },
            bind: "nami-life-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "update", binding: "nami-life-cost", faceUp: true },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    maxPower: 6000,
                  },
                  bind: "nami-free-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "nami-free-play" },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  trigger: [
    ["OP14-102", playThrillerBarkFromTrashRested],
    ["OP14-110", playThrillerBarkFromTrashRested],
    ["OP14-111", playThrillerBarkFromTrashRested],
    [
      "OP06-104",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "OP14-104",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            maxCost: 4,
            excludeSource: true,
          },
          bind: "free-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "free-play" },
        },
      },
    ],
    [
      "OP09-112",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Revolutionary Army",
          },
          then: {
            kind: "if",
            condition: { kind: "combined-life", operator: "lte", value: 5 },
            then: { kind: "play", binding: SOURCE_BINDING },
          },
        },
      },
    ],
    ["OP14-108", asOnPlayTrigger(rayleighRemoval)],
    [
      "OP16-119",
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
              bind: "teach-negate",
              min: 0,
              max: 1,
              effect: {
                kind: "negate",
                binding: "teach-negate",
                expiresAfterTurns: 0,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 5,
              },
              bind: "teach-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "teach-ko" },
            },
          ],
        },
      },
    ],
  ],
};
