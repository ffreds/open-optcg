import {
  SOURCE_BINDING,
  type MechanicCondition,
  type MechanicEffect,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, payFromHand } from "./shared.js";
import {
  costDebuff,
  koCostAtMost,
  playFromHand,
  powerDebuff,
} from "./op08-shared.js";
import {
  bounceCostAtMost,
  buryCostAtMost,
  donBehind,
  payFromTrash,
} from "./op07-shared.js";
import {
  filmLeader,
  filmSearch,
  koPowerAtMost,
  koRestedCostAtMost,
  lifeTopToHand,
  lookAndPlay,
  newFishManLeader,
  payWithStage,
  thrillerBarkLeader,
  trashFromHand,
} from "./op06-shared.js";

const drawTwoTrashTwo: MechanicEffect = {
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 2 },
    trashFromHand(2, "op06-draw-trash"),
  ],
};

const pickedFromTrash = (binding: string): MechanicCondition => ({
  kind: "selector-count",
  player: "self",
  selector: { zone: "trash", binding },
  operator: "gte",
  value: 1,
});

export const op06OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP06-003",
      lookAndPlay(3, "op06-ivankov", {
        category: "character",
        type: "Revolutionary Army",
        maxPower: 5_000,
      }),
    ],
    [
      "OP06-004",
      {
        effect: playFromHand({ name: "Lily Carnation" }, "op06-omatsuri"),
      },
    ],
    ["OP06-007", { effect: koPowerAtMost(10_000, "op06-shanks") }],
    ["OP06-013", filmSearch],
    [
      "OP06-023",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op06-arlong-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: [],
                includeLeader: true,
                rested: true,
              },
              bind: "op06-arlong-lock",
              min: 0,
              max: 1,
              effect: {
                kind: "restrict",
                binding: "op06-arlong-lock",
                restriction: "cannot-attack",
                expiresAfterTurns: 1,
              },
            },
          ),
        },
      },
    ],
    [
      "OP06-024",
      {
        effect: {
          kind: "if",
          condition: newFishManLeader,
          then: {
            kind: "sequence",
            effects: [
              playFromHand(
                { category: "character", type: "Fish-Man", maxCost: 4 },
                "op06-ikaros",
              ),
              lifeTopToHand,
            ],
          },
        },
      },
    ],
    [
      "OP06-025",
      lookAndAdd(4, "op06-camie", {
        anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
        excludeName: "Camie",
      }),
    ],
    [
      // Card text omits the <Slash> icon (dropped by HTML parse as "your attribute Characters"); keep attribute: "Slash".
      "OP06-026",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                attribute: "Slash",
                maxCost: 4,
                rested: true,
              },
              bind: "op06-koushirou",
              min: 0,
              max: 1,
              effect: {
                kind: "update",
                binding: "op06-koushirou",
                rested: false,
              },
            },
            {
              kind: "restrict-player",
              player: "self",
              restriction: "cannot-attack-leaders",
              expiresAfterTurns: 0,
            },
          ],
        },
      },
    ],
    ["OP06-036", { effect: koRestedCostAtMost(4, "op06-ryuma") }],
    [
      "OP06-041",
      {
        effect: {
          kind: "select",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: false,
            canRest: true,
          },
          bind: "op06-ark-noah",
          count: "all",
          effect: { kind: "rest", binding: "op06-ark-noah" },
        },
      },
    ],
    [
      "OP06-045",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op06-kuzan",
              min: 2,
              max: 2,
              effect: {
                kind: "order-to-bottom",
                binding: "op06-kuzan",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    ["OP06-046", { effect: buryCostAtMost(2, "op06-sakazuki") }],
    [
      "OP06-047",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: { player: "opponent", zone: "hand" },
              bind: "op06-pudding",
              count: "all",
              effect: {
                kind: "move",
                binding: "op06-pudding",
                to: { player: "owner", zone: "deck", position: "bottom" },
              },
            },
            { kind: "shuffle-deck", player: "opponent" },
            { kind: "draw", player: "opponent", count: 5 },
          ],
        },
      },
    ],
    [
      "OP06-050",
      lookAndAdd(5, "op06-tashigi", {
        type: "Navy",
        excludeName: "Tashigi",
      }),
    ],
    [
      "OP06-051",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op06-tsuru-cost",
            2,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op06-tsuru",
              chooser: "opponent",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op06-tsuru",
                to: { player: "owner", zone: "hand" },
              },
            },
          ),
        },
      },
    ],
    [
      "OP06-061",
      {
        effect: {
          kind: "if",
          condition: donBehind,
          then: {
            kind: "sequence",
            effects: [
              powerDebuff(2_000, "op06-ichiji"),
              {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Rush",
                expiresAfterTurns: 0,
              },
            ],
          },
        },
      },
    ],
    [
      "OP06-062",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "optional",
                  effect: payFromHand(
                    { player: "self", zone: "hand" },
                    "op06-judge-cost",
                    2,
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "trash",
                        category: "character",
                        type: "GERMA 66",
                        maxPower: 4_000,
                      },
                      bind: "op06-judge",
                      min: 0,
                      max: 4,
                      distinctNames: true,
                      effect: { kind: "play", binding: "op06-judge" },
                    },
                  ),
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-063",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op06-sora-cost",
            1,
            {
              kind: "if",
              condition: donBehind,
              then: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  type: "The Vinsmoke Family",
                  maxPower: 4_000,
                },
                bind: "op06-sora",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op06-sora",
                  to: { player: "self", zone: "hand" },
                },
              },
            },
          ),
        },
      },
    ],
    [
      "OP06-065",
      {
        effect: {
          kind: "if",
          condition: donBehind,
          then: {
            kind: "choice",
            branches: [
              {
                id: "ko",
                label: "K.O. a Character with a cost of 2 or less",
                effect: koCostAtMost(2, "op06-niji-ko"),
              },
              {
                id: "bounce",
                label: "Return a Character with a cost of 4 or less",
                effect: bounceCostAtMost(4, "op06-niji-bounce"),
              },
            ],
          },
        },
      },
    ],
    [
      "OP06-069",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              donBehind,
              {
                kind: "zone-count",
                player: "self",
                zone: "hand",
                operator: "lte",
                value: 5,
              },
            ],
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP06-071",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "if",
                  condition: filmLeader,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "trash",
                      category: "character",
                      type: "FILM",
                      maxCost: 4,
                    },
                    bind: "op06-tesoro",
                    min: 0,
                    max: 2,
                    effect: {
                      kind: "move",
                      binding: "op06-tesoro",
                      to: { player: "self", zone: "hand" },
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
      "OP06-073",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 8,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              trashFromHand(1, "op06-shiki"),
            ],
          },
        },
      },
    ],
    [
      "OP06-074",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op06-zephyr",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "negate",
                        binding: "op06-zephyr",
                        expiresAfterTurns: 0,
                      },
                      {
                        kind: "select",
                        selector: {
                          player: "opponent",
                          zone: "board",
                          binding: "op06-zephyr",
                          maxCurrentPower: 5_000,
                        },
                        bind: "op06-zephyr-ko",
                        count: "all",
                        effect: {
                          kind: "knock-out",
                          binding: "op06-zephyr-ko",
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-075",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 2,
                    rested: false,
                    canRest: true,
                  },
                  bind: "op06-battler",
                  min: 0,
                  max: 2,
                  effect: { kind: "rest", binding: "op06-battler" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-081",
      {
        effect: payFromTrash(2, "op06-absalom-cost", {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op06-absalom",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op06-absalom" },
        }),
      },
    ],
    [
      "OP06-082",
      {
        effect: {
          kind: "if",
          condition: thrillerBarkLeader,
          then: drawTwoTrashTwo,
        },
      },
    ],
    [
      "OP06-086",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                maxCost: 4,
              },
              bind: "op06-moria-big",
              min: 0,
              max: 1,
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  maxCost: 2,
                  excludeBinding: "op06-moria-big",
                },
                bind: "op06-moria-small",
                min: 0,
                max: 1,
                effect: {
                  kind: "if",
                  condition: {
                    kind: "all-of",
                    conditions: [
                      pickedFromTrash("op06-moria-big"),
                      pickedFromTrash("op06-moria-small"),
                    ],
                  },
                  then: {
                    kind: "choice",
                    branches: [
                      {
                        id: "rest-small",
                        label: "Play the cheaper card rested",
                        effect: {
                          kind: "sequence",
                          effects: [
                            { kind: "play", binding: "op06-moria-big" },
                            {
                              kind: "play",
                              binding: "op06-moria-small",
                              rested: true,
                            },
                          ],
                        },
                      },
                      {
                        id: "rest-big",
                        label: "Play the costlier card rested",
                        effect: {
                          kind: "sequence",
                          effects: [
                            {
                              kind: "play",
                              binding: "op06-moria-big",
                              rested: true,
                            },
                            { kind: "play", binding: "op06-moria-small" },
                          ],
                        },
                      },
                    ],
                  },
                  // Q&A OP06-086#1: if only 1 card is chosen, play it active since "play the other card rested" requires a second card.
                  else: {
                    kind: "sequence",
                    effects: [
                      { kind: "play", binding: "op06-moria-big" },
                      { kind: "play", binding: "op06-moria-small" },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ],
    ["OP06-089", { effect: { kind: "trash-top", player: "self", count: 3 } }],
    [
      "OP06-090",
      {
        effect: payFromTrash(2, "op06-hogback-cost", {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            type: "Thriller Bark Pirates",
            excludeName: "Dr. Hogback",
          },
          bind: "op06-hogback",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op06-hogback",
            to: { player: "self", zone: "hand" },
          },
        }),
      },
    ],
    [
      "OP06-091",
      {
        effect: {
          kind: "if",
          condition: thrillerBarkLeader,
          then: { kind: "trash-top", player: "self", count: 5 },
        },
      },
    ],
    [
      // Omits order-to-bottom because it asks the controller, whereas OP06-092 lets the opponent order; needs chooser support on order-to-bottom.
      "OP06-092",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "trash",
              label: "Trash a Character with a cost of 4 or less",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 4,
                },
                bind: "op06-brook",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op06-brook",
                  to: { player: "owner", zone: "trash" },
                },
              },
            },
            {
              id: "bury-trash",
              label: "Your opponent buries 3 cards from their trash",
              effect: {
                kind: "select",
                selector: { player: "opponent", zone: "trash" },
                bind: "op06-brook-bury",
                count: 3,
                effect: {
                  kind: "move",
                  binding: "op06-brook-bury",
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
              },
            },
          ],
        },
      },
    ],
    [
      "OP06-093",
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
            kind: "choice",
            branches: [
              {
                id: "discard",
                label: "Opponent trashes 1 from hand",
                effect: {
                  kind: "choose",
                  selector: { player: "opponent", zone: "hand" },
                  bind: "op06-perona-discard",
                  chooser: "opponent",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op06-perona-discard",
                    to: { player: "owner", zone: "trash" },
                  },
                },
              },
              {
                id: "cost",
                label: "Give a Character −3 cost",
                effect: costDebuff(3, "op06-perona-cost"),
              },
            ],
          },
        },
      },
    ],
    [
      "OP06-099",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choice",
            branches: [
              {
                id: "own-life",
                label: "Look at the top of your Life cards",
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "look-at",
                      player: "self",
                      count: 1,
                      bind: "op06-aisa",
                      zone: "life",
                    },
                    {
                      kind: "order-to-bottom",
                      binding: "op06-aisa",
                      to: { player: "owner", zone: "life", position: "bottom" },
                      alternate: {
                        player: "owner",
                        zone: "life",
                        position: "top",
                      },
                    },
                  ],
                },
              },
              {
                id: "opponent-life",
                label: "Look at the top of your opponent's Life cards",
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "look-at",
                      player: "opponent",
                      count: 1,
                      bind: "op06-aisa",
                      zone: "life",
                    },
                    {
                      kind: "order-to-bottom",
                      binding: "op06-aisa",
                      to: { player: "owner", zone: "life", position: "bottom" },
                      alternate: {
                        player: "owner",
                        zone: "life",
                        position: "top",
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
      "OP06-101",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", includeLeader: true },
          bind: "op06-onami",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "op06-onami",
            keyword: "Banish",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP06-114",
      {
        effect: payWithStage(
          "op06-wyper-cost",
          lookAndAdd(5, "op06-wyper", {
            anyOf: [{ name: "Upper Yard" }, { type: "Shandian Warrior" }],
          }).effect,
        ),
      },
    ],
    [
      "OP06-119",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "look-at", player: "self", count: 1, bind: "op06-sanji" },
            { kind: "reveal", binding: "op06-sanji" },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op06-sanji",
                category: "character",
                maxCost: 9,
                excludeName: "Sanji",
              },
              bind: "op06-sanji-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op06-sanji-play" },
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op06-sanji",
              },
              bind: "op06-sanji-rest",
              count: "all",
              effect: {
                kind: "move",
                binding: "op06-sanji-rest",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
  ],
};
