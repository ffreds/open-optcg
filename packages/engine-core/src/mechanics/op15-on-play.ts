import { SOURCE_BINDING, restableCards } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lifeToHandCost, lookAndAdd } from "./shared.js";

export const op15OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP15-032",
      {
        effect: {
          kind: "choose",
          selector: restableCards("opponent"),
          bind: "op15-brook-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op15-brook-rest" },
        },
      },
    ],
    [
      "OP15-004",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-power",
            player: "self",
            operator: "lte",
            value: 0,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op15-sea-cat-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op15-sea-cat-debuff",
              amount: -3000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP15-007",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "East Blue",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              maxCost: 5,
            },
            bind: "op15-gin-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op15-gin-play" },
          },
        },
      },
    ],
    [
      "OP15-028",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "East Blue",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op15-meowban-target",
            min: 0,
            max: 1,
            effect: {
              kind: "attach-don",
              player: "opponent",
              from: "cost-area",
              count: 1,
              target: { binding: "op15-meowban-target" },
            },
          },
        },
      },
    ],
    ["OP15-026", lookAndAdd(3, "op15-jango-look", { type: "East Blue" })],
    [
      "OP15-033",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Fish-Man",
              },
              then: {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "op15-hody-leader",
                count: "all",
                effect: {
                  kind: "update",
                  binding: "op15-hody-leader",
                  rested: false,
                },
              },
            },
            {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "op15-hody-life",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op15-hody-life",
                to: { player: "self", zone: "hand" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP15-029",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 5,
          },
          bind: "op15-kuma-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op15-kuma-lock",
            restriction: "cannot-rest",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    ["OP15-040", lookAndAdd(3, "op15-viola-look", { type: "Dressrosa" })],
    [
      "OP15-043",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            name: "Bobby Funk",
          },
          bind: "op15-kelly-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op15-kelly-play" },
        },
      },
    ],
    [
      "OP15-045",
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
                  zone: "hand",
                  category: "event",
                },
                bind: "op15-sai-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op15-sai-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    { kind: "draw", player: "self", count: 2 },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    ["OP15-053", lookAndAdd(3, "op15-rebecca-look", { type: "Dressrosa" })],
    [
      "OP15-087",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op15-robin-discard",
              min: 2,
              max: 2,
              effect: {
                kind: "move",
                binding: "op15-robin-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      // Keep the named binding: Krieg's [Activate: Main] in op15-main.ts reads it back as "that Character".
      "OP15-008",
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
              bind: "op15-krieg-mark",
              min: 0,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "attach-don",
                    player: "opponent",
                    from: "rested",
                    count: 3,
                    target: { binding: "op15-krieg-mark" },
                  },
                  {
                    kind: "remember-target",
                    binding: "op15-krieg-mark",
                  },
                ],
              },
            },
            {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush",
              expiresAfterTurns: 0,
            },
          ],
        },
      },
    ],
    [
      "OP15-014",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "event",
            type: "Dressrosa",
            maxCost: 3,
          },
          bind: "op15-bartolomeo-event",
          min: 0,
          max: 1,
          effect: {
            kind: "activate-event",
            binding: "op15-bartolomeo-event",
          },
        },
      },
    ],
    [
      "OP15-046",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Dressrosa",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "event",
              type: "Dressrosa",
            },
            bind: "op15-sabo-event",
            min: 0,
            max: 1,
            effect: { kind: "activate-event", binding: "op15-sabo-event" },
          },
        },
      },
    ],
    [
      "OP15-015",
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
              bind: "op15-higuma-give",
              min: 0,
              max: 1,
              effect: {
                kind: "attach-don",
                player: "opponent",
                from: "rested",
                count: 1,
                target: { binding: "op15-higuma-give" },
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                minGivenDon: 1,
              },
              bind: "op15-higuma-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op15-higuma-debuff",
                amount: -1000,
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
    [
      "OP15-065",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: { player: "self", zone: "deck", position: "top" },
              bind: "op15-goro-reveal",
              count: "all",
              effect: { kind: "reveal", binding: "op15-goro-reveal" },
            },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: "deck",
                  binding: "op15-goro-reveal",
                  maxCost: 2,
                },
                operator: "gte",
                value: 1,
              },
              then: {
                kind: "add-don",
                player: "self",
                count: 1,
                rested: true,
              },
            },
          ],
        },
      },
    ],
    [
      "OP15-025",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op15-kuro-give",
          min: 0,
          max: 1,
          effect: {
            kind: "attach-don",
            player: "opponent",
            from: "cost-area",
            count: 2,
            target: { binding: "op15-kuro-give" },
          },
        },
      },
    ],
    [
      "OP15-027",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            minGivenDon: 1,
            canRest: true,
          },
          bind: "op15-mihawk-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op15-mihawk-rest" },
        },
      },
    ],
    [
      "OP15-034",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              name: "Brook",
            },
            bind: "op15-yorki-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op15-yorki-buff",
              amount: 2000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP15-081",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Straw Hat Crew",
          },
          then: { kind: "trash-top", player: "self", count: 5 },
        },
      },
    ],
    ["OP15-082", { effect: { kind: "trash-top", player: "self", count: 3 } }],
    ["OP15-083", { effect: { kind: "trash-top", player: "self", count: 3 } }],
    [
      "OP15-084",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Thriller Bark Pirates",
          },
          then: { kind: "trash-top", player: "self", count: 5 },
        },
      },
    ],
    ["OP15-085", { effect: { kind: "trash-top", player: "self", count: 3 } }],
    [
      "OP15-088",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "trash-top", player: "self", count: 3 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  type: "Straw Hat Crew",
                  maxCost: 2,
                },
                bind: "op15-docking-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op15-docking-play" },
              },
            ],
          },
        },
      },
    ],
    [
      // Keep the Leader check inside the paying branch: costs before the colon can be paid even when the post-colon condition fails.
      "OP15-042",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op15-kyros-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op15-kyros-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    {
                      kind: "if",
                      condition: {
                        kind: "leader-has-name",
                        player: "self",
                        name: "Rebecca",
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
          },
        },
      },
    ],
    [
      "OP15-048",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand", category: "event" },
                bind: "op15-chinjao-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op15-chinjao-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    { kind: "draw", player: "self", count: 2 },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-057",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Dressrosa",
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP15-073",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            anyOf: [{ name: "Heavenly Warriors" }, { type: "Vassals" }],
            minCost: 1,
            maxCost: 1,
          },
          bind: "op15-yama-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op15-yama-play" },
        },
      },
    ],
    [
      "OP15-086",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Straw Hat Crew",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "character",
              type: "Straw Hat Crew",
              maxCost: 7,
            },
            bind: "op15-nami-revive",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "play", binding: "op15-nami-revive" },
                {
                  kind: "grant-keyword",
                  binding: "op15-nami-revive",
                  keyword: "Rush",
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP15-100",
      lifeToHandCost(
        {
          kind: "sequence",
          effects: [
            {
              kind: "move",
              binding: SOURCE_BINDING,
              to: { player: "self", zone: "trash" },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 6,
              },
              bind: "op15-kamakiri-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op15-kamakiri-ko" },
            },
          ],
        },
        "top",
      ),
    ],
    [
      "OP15-031",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            costEqualsGivenDon: true,
          },
          bind: "op15-purinpurin-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op15-purinpurin-ko" },
        },
      },
    ],
    [
      "OP15-099",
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
                  zone: "hand",
                  type: "Supernovas",
                },
                bind: "op15-urouge-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op15-urouge-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    {
                      kind: "grant-keyword",
                      binding: SOURCE_BINDING,
                      keyword: "Rush",
                      expiresAfterTurns: 0,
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
      "OP15-101",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op15-kalgara-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op15-kalgara-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    {
                      kind: "look-at",
                      player: "self",
                      count: 5,
                      bind: "op15-kalgara-look",
                    },
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "deck",
                        binding: "op15-kalgara-look",
                        anyOf: [
                          { name: "Mont Blanc Noland" },
                          { type: "Shandian Warrior" },
                        ],
                      },
                      bind: "op15-kalgara-add",
                      min: 0,
                      max: 2,
                      effect: {
                        kind: "move",
                        binding: "op15-kalgara-add",
                        to: { player: "self", zone: "hand" },
                      },
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "deck",
                        binding: "op15-kalgara-look",
                      },
                      bind: "op15-kalgara-rest",
                      count: "all",
                      effect: {
                        kind: "order-to-bottom",
                        binding: "op15-kalgara-rest",
                        to: {
                          player: "self",
                          zone: "deck",
                          position: "bottom",
                        },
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
      "OP15-102",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCostFromZoneCount: { player: "opponent", zone: "life" },
            canRest: true,
          },
          bind: "op15-ganfall-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op15-ganfall-rest" },
        },
      },
    ],
    [
      "OP15-109",
      lifeToHandCost(
        {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Straw Hat Crew",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "deck", position: "top" },
                bind: "op15-robin109-bank",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op15-robin109-bank",
                  to: { player: "self", zone: "life", position: "top" },
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  type: "Sky Island",
                  maxCost: 5,
                },
                bind: "op15-robin109-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op15-robin109-play" },
              },
            ],
          },
        },
        "top",
      ),
    ],
    [
      "OP15-104",
      {
        effect: {
          kind: "if",
          condition: { kind: "life-versus", player: "self", operator: "lt" },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op15-conis-discard",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op15-conis-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-112",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Shandian Warrior",
            maxCost: 3,
          },
          bind: "op15-raki-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op15-raki-play" },
        },
      },
    ],
    [
      "OP15-091",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "trash" },
          bind: "op15-margarita-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op15-margarita-bury",
            to: { player: "opponent", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    ["OP15-108", lookAndAdd(3, "op15-nami-look", { type: "Sky Island" })],
  ],
};
