import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  lifeEndToHand,
  restDressrosaLeaderOrStage,
  restOwnLeaderOrStage,
  trashOpponentLifeTop,
} from "./op10-shared.js";
import { donMinus, lookAndAdd, payFromHand } from "./shared.js";

const twoRestedCharacters = {
  kind: "selector-count",
  player: "self",
  selector: { zone: "board", category: "character", rested: true },
  operator: "gte",
  value: 2,
} as const;

export const op10OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP10-004",
      lookAndAdd(5, "op10-vergo-look", {
        type: "Punk Hazard",
        excludeName: "Vergo",
      }),
    ],
    [
      "OP10-006",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op10-caesar-look", { name: "Smiley" }).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand", name: "Smiley" },
              bind: "op10-caesar-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op10-caesar-play" },
            },
          ],
        },
      },
    ],
    [
      "OP10-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Punk Hazard",
            maxCost: 2,
          },
          bind: "op10-soldier-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op10-soldier-play" },
        },
      },
    ],
    [
      "OP10-008",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "board", name: "Rock" },
            operator: "eq",
            value: 0,
          },
          then: {
            kind: "choose",
            selector: { player: "self", zone: "hand", name: "Rock" },
            bind: "op10-scotch-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op10-scotch-play" },
          },
        },
      },
    ],
    [
      "OP10-017",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "board", name: "Scotch" },
            operator: "eq",
            value: 0,
          },
          then: {
            kind: "choose",
            selector: { player: "self", zone: "hand", name: "Scotch" },
            bind: "op10-rock-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op10-rock-play" },
          },
        },
      },
    ],
    [
      "OP10-009",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Punk Hazard",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op10-smiley-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op10-smiley-debuff",
              amount: -3_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP10-015",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op10-mocha-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op10-mocha-debuff",
            amount: -1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP10-023",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-type", player: "self", type: "Navy" },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
              canRest: true,
            },
            bind: "op10-issho-rest",
            min: 0,
            max: 2,
            effect: { kind: "rest", binding: "op10-issho-rest" },
          },
        },
      },
    ],
    [
      "OP10-024",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                  canRest: true,
                },
                bind: "op10-newgate-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op10-newgate-rest" },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  rested: true,
                  maxCost: 3,
                },
                bind: "op10-newgate-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op10-newgate-ko" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-025",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 3 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op10-enel-discard",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op10-enel-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-029",
      {
        effect: {
          kind: "if",
          condition: twoRestedCharacters,
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "ODYSSEY",
              rested: true,
              maxCost: 5,
            },
            bind: "op10-mihawk-active",
            min: 0,
            max: 1,
            effect: {
              kind: "update",
              binding: "op10-mihawk-active",
              rested: false,
            },
          },
        },
      },
    ],
    [
      "OP10-033",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              type: "ODYSSEY",
              rested: true,
            },
            operator: "gte",
            value: 2,
          },
          then: { kind: "hold-don-from-refresh", player: "opponent", count: 1 },
        },
      },
    ],
    [
      "OP10-043",
      restDressrosaLeaderOrStage("op10-moocy-cost", {
        kind: "choose",
        selector: {
          player: "self",
          zone: "board",
          category: "character",
          name: "Monkey.D.Luffy",
        },
        bind: "op10-moocy-banish",
        min: 0,
        max: 1,
        effect: {
          kind: "grant-keyword",
          binding: "op10-moocy-banish",
          keyword: "Banish",
          expiresAfterTurns: 0,
        },
      }),
    ],
    [
      "OP10-070",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            maxPower: 1_000,
          },
          bind: "op10-trebol-protected",
          count: "all",
          effect: {
            kind: "restrict",
            binding: "op10-trebol-protected",
            restriction: "ko-immune",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP10-044",
      restDressrosaLeaderOrStage("op10-cub-cost", {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCost: 1,
        },
        bind: "op10-cub-bounce",
        min: 0,
        max: 1,
        effect: {
          kind: "move",
          binding: "op10-cub-bounce",
          to: { player: "owner", zone: "hand" },
        },
      }),
    ],
    [
      "OP10-048",
      restDressrosaLeaderOrStage("op10-sai-cost", {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCost: 1,
        },
        bind: "op10-sai-bounce",
        min: 0,
        max: 1,
        effect: {
          kind: "move",
          binding: "op10-sai-bounce",
          to: { player: "owner", zone: "hand" },
        },
      }),
    ],
    [
      "OP10-046",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 5,
          },
          bind: "op10-kyros-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op10-kyros-bounce",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP10-052",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 1,
          },
          bind: "op10-bartolomeo-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op10-bartolomeo-bury",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      // Return cost is outermost despite printed order so the rest is never offered when you have no valid Dressrosa Character to return.
      "OP10-056",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              type: "Dressrosa",
              minCost: 4,
            },
            operator: "gte",
            value: 1,
          },
          then: restDressrosaLeaderOrStage("op10-mansherry-rest", {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Dressrosa",
              minCost: 4,
            },
            bind: "op10-mansherry-return",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op10-mansherry-return",
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 4,
                  },
                  bind: "op10-mansherry-bounce",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op10-mansherry-bounce",
                    to: { player: "owner", zone: "hand" },
                  },
                },
              ],
            },
          }).effect,
        },
      },
    ],
    [
      "OP10-057",
      restOwnLeaderOrStage("op10-leo-cost", {
        kind: "if",
        condition: { kind: "leader-has-name", player: "self", name: "Usopp" },
        then: {
          kind: "sequence",
          effects: [
            lookAndAdd(
              5,
              "op10-leo-look",
              { type: "Dressrosa", excludeName: "Leo" },
              2,
            ).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op10-leo-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op10-leo-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      }),
    ],
    [
      "OP10-058",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "either",
            selector: { zone: "board", category: "character", minCost: 8 },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  type: "Dressrosa",
                  maxCost: 7,
                  excludeName: "Rebecca",
                },
                bind: "op10-rebecca-revealed",
                min: 0,
                max: 2,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "reveal", binding: "op10-rebecca-revealed" },
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "hand",
                        binding: "op10-rebecca-revealed",
                      },
                      bind: "op10-rebecca-play",
                      min: 1,
                      max: 1,
                      effect: { kind: "play", binding: "op10-rebecca-play" },
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "hand",
                        binding: "op10-rebecca-revealed",
                        maxCost: 4,
                      },
                      bind: "op10-rebecca-other",
                      count: 1,
                      effect: {
                        kind: "play",
                        binding: "op10-rebecca-other",
                        rested: true,
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-063",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-type-including",
            player: "self",
            text: "GERMA",
          },
          then: lookAndAdd(5, "op10-sanji-look", { typeIncluding: "GERMA" })
            .effect,
        },
      },
    ],
    [
      "OP10-071",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Donquixote Pirates",
            maxCost: 5,
          },
          bind: "op10-doflamingo-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op10-doflamingo-play" },
        }),
      },
    ],
    [
      "OP10-072",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", category: "event" },
            "op10-rosinante-cost",
            1,
            { kind: "draw", player: "self", count: 2 },
          ),
        },
      },
    ],
    [
      "OP10-076",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op10-baby5-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Donquixote Pirates",
              },
              then: {
                kind: "add-don",
                player: "self",
                count: 1,
                rested: false,
              },
            },
          ),
        },
      },
    ],
    [
      "OP10-081",
      restDressrosaLeaderOrStage("op10-usopp-cost", {
        kind: "sequence",
        effects: [
          {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 2,
            },
            bind: "op10-usopp-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op10-usopp-ko" },
          },
          { kind: "trash-top", player: "self", count: 2 },
        ],
      }),
    ],
    [
      "OP10-095",
      restDressrosaLeaderOrStage("op10-zoro-cost", {
        kind: "sequence",
        effects: [
          {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 4,
            },
            bind: "op10-zoro-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op10-zoro-ko" },
          },
          { kind: "trash-top", player: "self", count: 2 },
        ],
      }),
    ],
    [
      "OP10-107",
      lifeEndToHand("op10-bonney-cost", {
        kind: "choose",
        selector: {
          player: "self",
          zone: "hand",
          category: "character",
          type: "Supernovas",
          minBaseCost: 5,
          maxBaseCost: 5,
        },
        bind: "op10-bonney-bank",
        min: 0,
        max: 1,
        effect: {
          kind: "move",
          binding: "op10-bonney-bank",
          to: { player: "self", zone: "life", position: "top" },
          faceUp: true,
        },
      }),
    ],
    [
      "OP10-110",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            canRest: true,
            maxCostFromZoneCount: { player: "opponent", zone: "life" },
          },
          bind: "op10-heat-wire-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op10-heat-wire-rest" },
        },
      },
    ],
    [
      "OP10-112",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              trashOpponentLifeTop("op10-kid-life"),
            ],
          },
        },
      },
    ],
    [
      "OP10-119",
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
                type: "Supernovas",
              },
              bind: "op10-law-bank",
              min: 0,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "reveal", binding: "op10-law-bank" },
                  {
                    kind: "move",
                    binding: "op10-law-bank",
                    to: { player: "self", zone: "life", position: "top" },
                  },
                ],
              },
            },
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Supernovas",
              },
              then: {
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
    ],
  ],
};
