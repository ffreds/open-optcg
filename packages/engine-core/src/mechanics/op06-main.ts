import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  lookAndAdd,
  paidToHand,
  payFromHand,
  trashFromOpponentHandBlind,
} from "./shared.js";
import { costDebuff, koCostAtMost, powerDebuff } from "./op08-shared.js";
import {
  buffOwnCardForTurn,
  donBehind,
  restCostAtMost,
} from "./op07-shared.js";
import {
  buryOpponentCostAtMost,
  germaSwapUp,
  koPowerAtMost,
  koRestedCostAtMost,
  lifeTopToHand,
  payWithStage,
  thrillerBarkLeader,
} from "./op06-shared.js";

const buffOwnLeader = (
  amount: number,
  bind: string,
  perCards?: { binding: string; each: number },
): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: [], includeLeader: true },
  bind,
  count: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount,
    expiresAfterTurns: 0,
    ...(perCards ? { perCards } : {}),
  },
});

const shadowsAsgard: MechanicEffect = {
  kind: "sequence",
  effects: [
    buffOwnLeader(1_000, "op06-asgard-base"),
    {
      kind: "choose",
      selector: {
        player: "self",
        zone: "board",
        category: "character",
        type: "Thriller Bark Pirates",
        maxCost: 2,
      },
      bind: "op06-asgard-fodder",
      min: 0,
      max: 5,
      effect: {
        kind: "sequence",
        effects: [
          { kind: "knock-out", binding: "op06-asgard-fodder" },
          buffOwnLeader(1_000, "op06-asgard-bonus", {
            binding: "op06-asgard-fodder",
            each: 1,
          }),
        ],
      },
    },
  ],
};

export const battleShield: MechanicEffect = {
  kind: "select",
  selector: {
    player: "self",
    zone: "board",
    category: "character",
    maxCost: 7,
  },
  bind: "op06-nothing-at-all",
  count: "all",
  effect: {
    kind: "restrict",
    binding: "op06-nothing-at-all",
    restriction: "battle-ko-immune",
    expiresAfterTurns: 0,
  },
};

export const sharkArrows: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    rested: true,
    maxCost: 3,
  },
  bind: "op06-shark-arrows",
  min: 0,
  max: 2,
  effect: { kind: "knock-out", binding: "op06-shark-arrows" },
};

// Bandai OP06-056 Q&A 1: pick both targets before placing them under the deck together in the owner's chosen order.
export const murakumoSword: MechanicEffect = {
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
      bind: "op06-murakumo-first",
      min: 0,
      max: 1,
      effect: { kind: "sequence", effects: [] },
    },
    {
      kind: "choose",
      selector: {
        player: "opponent",
        zone: "board",
        category: "character",
        maxCost: 1,
        excludeBinding: "op06-murakumo-first",
      },
      bind: "op06-murakumo-second",
      min: 0,
      max: 1,
      effect: { kind: "sequence", effects: [] },
    },
    {
      kind: "order-to-bottom",
      binding: "op06-murakumo-first",
      also: ["op06-murakumo-second"],
      byOwner: true,
      to: { player: "owner", zone: "deck", position: "bottom" },
    },
  ],
};

export const killingTime: MechanicEffect = {
  kind: "choice",
  branches: [
    {
      id: "rest",
      label: "Rest a Character with a cost of 6 or less",
      effect: restCostAtMost(6, "op06-killing-time-rest"),
    },
    {
      id: "ko",
      label: "K.O. a rested Character with a cost of 6 or less",
      effect: koRestedCostAtMost(6, "op06-killing-time-ko"),
    },
  ],
};

export const negativeHollow: MechanicEffect = trashFromOpponentHandBlind(
  1,
  "op06-negative-hollow",
);

export const op06MainMechanics: SetMechanics = {
  eventMain: [
    [
      "OP06-017",
      {
        cost: 2,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "top" },
              bind: "op06-meteor-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op06-meteor-cost",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("op06-meteor-cost", [
                    buffOwnCardForTurn(3_000, "op06-meteor"),
                  ]),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP06-018",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(3_000, "op06-gatling"),
              {
                kind: "if",
                condition: {
                  kind: "selector-count",
                  player: "opponent",
                  selector: {
                    zone: "board",
                    category: "character",
                    minCurrentPower: 7_000,
                  },
                  operator: "gte",
                  value: 1,
                },
                then: buffOwnCardForTurn(1_000, "op06-gatling-bonus"),
              },
            ],
          },
        },
      },
    ],
    [
      "OP06-019",
      {
        cost: 3,
        program: { effect: koPowerAtMost(5_000, "op06-water-stream") },
      },
    ],
    ["OP06-039", { cost: 4, program: { effect: killingTime } }],
    ["OP06-040", { cost: 2, program: { effect: sharkArrows } }],
    ["OP06-056", { cost: 2, program: { effect: murakumoSword } }],
    [
      "OP06-057",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(1_000, "op06-tears"),
              {
                kind: "look-at",
                player: "self",
                count: 1,
                bind: "op06-tears-look",
              },
              { kind: "reveal", binding: "op06-tears-look" },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op06-tears-look",
                  category: "character",
                  minCost: 2,
                  maxCost: 2,
                },
                bind: "op06-tears-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op06-tears-play" },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op06-tears-look",
                },
                bind: "op06-tears-rest",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "op06-tears-rest",
                  to: { player: "self", zone: "deck", position: "bottom" },
                  alternate: {
                    player: "self",
                    zone: "deck",
                    position: "top",
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP06-058",
      {
        cost: 7,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "either",
              zone: "board",
              category: "character",
              maxCost: 6,
            },
            bind: "op06-gravity",
            min: 0,
            max: 2,
            effect: {
              kind: "order-to-bottom",
              binding: "op06-gravity",
              byOwner: true,
              to: { player: "owner", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "OP06-077",
      {
        cost: 4,
        program: {
          effect: {
            kind: "if",
            condition: donBehind,
            then: buryOpponentCostAtMost(5, "op06-black-bug"),
          },
        },
      },
    ],
    [
      "OP06-078",
      {
        cost: 1,
        program: lookAndAdd(5, "op06-germa-search", {
          typeIncluding: "GERMA",
          excludeName: "GERMA 66",
        }),
      },
    ],
    ["OP06-095", { cost: 2, program: { effect: shadowsAsgard } }],
    ["OP06-097", { cost: 2, program: { effect: negativeHollow } }],
    [
      // Bandai OP06-116 Q&A 1: adding your own Life card to hand is gated on opponent having 1 Life; otherwise the branch does nothing.
      "OP06-116",
      {
        cost: 4,
        program: {
          effect: {
            kind: "choice",
            branches: [
              {
                id: "ko",
                label: "K.O. a Character with a cost of 5 or less",
                effect: koCostAtMost(5, "op06-reject-ko"),
              },
              {
                id: "damage",
                label: "Deal 1 damage while your opponent is on 1 Life",
                effect: {
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "opponent",
                    zone: "life",
                    operator: "eq",
                    value: 1,
                  },
                  then: {
                    kind: "sequence",
                    effects: [
                      { kind: "deal-damage", player: "opponent" },
                      lifeTopToHand,
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "OP06-017",
      {
        cost: 2,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "top" },
              bind: "op06-meteor-counter-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op06-meteor-counter-cost",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("op06-meteor-counter-cost", [
                    buffOwnCardForTurn(3_000, "op06-meteor-counter"),
                  ]),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP06-059",
      {
        cost: 2,
        power: 0,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(1_000, "op06-white-snake"),
              { kind: "draw", player: "self", count: 1 },
            ],
          },
        },
      },
    ],
    ["OP06-095", { cost: 2, power: 0, program: { effect: shadowsAsgard } }],
    [
      "OP06-096",
      {
        cost: 3,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "top" },
              bind: "op06-nothing-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op06-nothing-cost",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("op06-nothing-cost", [battleShield]),
                ],
              },
            },
          },
        },
      },
    ],
  ],
  activateMain: [
    [
      "OP06-011",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                includeLeader: true,
                name: "Uta",
                rested: false,
              },
              bind: "op06-tot-musica-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: "op06-tot-musica-cost" },
                  {
                    kind: "modify-power",
                    binding: SOURCE_BINDING,
                    amount: 5_000,
                    expiresAfterTurns: 0,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP06-015",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                minCurrentPower: 6_000,
              },
              bind: "op06-lily-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "knock-out", binding: "op06-lily-cost" },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "trash",
                      category: "character",
                      type: "FILM",
                      minPower: 2_000,
                      maxPower: 5_000,
                    },
                    bind: "op06-lily",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "play",
                      binding: "op06-lily",
                      rested: true,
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
      "OP06-016",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                powerDebuff(3_000, "op06-raise-max"),
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-020",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "rest-opponent-cards",
                  player: "opponent",
                  count: 1,
                  maxCost: 3,
                  match: { category: "character" },
                },
                {
                  kind: "restrict-player",
                  player: "self",
                  restriction: "cannot-life-to-hand",
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-021",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choice",
            branches: [
              {
                id: "rest",
                label: "Rest a Character with a cost of 4 or less",
                effect: restCostAtMost(4, "op06-perona-leader-rest"),
              },
              {
                id: "cost",
                label: "Give a Character −1 cost",
                effect: costDebuff(1, "op06-perona-leader-cost"),
              },
            ],
          },
        },
      },
    ],
    [
      "OP06-034",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              restCostAtMost(4, "op06-hyouzou"),
              {
                kind: "modify-power",
                binding: SOURCE_BINDING,
                amount: 1_000,
                expiresAfterTurns: 0,
              },
              lifeTopToHand,
            ],
          },
        },
      },
    ],
    [
      // Bandai OP06-043 Q&A 1: outer guard withholds activation unless a cost 2 or less Character exists to place under deck as cost.
      "OP06-043",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "either",
              selector: { zone: "board", category: "character", maxCost: 2 },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: payFromHand(
                { player: "self", zone: "hand" },
                "op06-aramaki-cost",
                1,
                {
                  kind: "choose",
                  selector: {
                    player: "either",
                    zone: "board",
                    category: "character",
                    maxCost: 2,
                  },
                  bind: "op06-aramaki-bury",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "op06-aramaki-bury",
                        to: {
                          player: "owner",
                          zone: "deck",
                          position: "bottom",
                        },
                      },
                      {
                        kind: "modify-power",
                        binding: SOURCE_BINDING,
                        amount: 3_000,
                        expiresAfterTurns: 0,
                      },
                    ],
                  },
                },
              ),
            },
          },
        },
      },
    ],
    ["OP06-060", germaSwapUp("Vinsmoke Ichiji", 7, "op06-ichiji-swap")],
    ["OP06-064", germaSwapUp("Vinsmoke Niji", 5, "op06-niji-swap")],
    ["OP06-066", germaSwapUp("Vinsmoke Yonji", 4, "op06-yonji-swap")],
    ["OP06-068", germaSwapUp("Vinsmoke Reiju", 4, "op06-reiju-swap")],
    [
      "OP06-062",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                { kind: "rest-don", player: "opponent", count: 1 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP06-079",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op06-germa-stage-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  lookAndAdd(3, "op06-germa-stage", {
                    typeIncluding: "GERMA",
                  }).effect,
                ],
              },
            ),
          },
        },
      },
    ],
    [
      // OP06-083 can intentionally K.O. itself as cost because the printed clause does not specify other Thriller Bark Pirates.
      "OP06-083",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                type: "Thriller Bark Pirates",
              },
              bind: "op06-oars-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "knock-out", binding: "op06-oars-cost" },
                  {
                    kind: "negate",
                    binding: SOURCE_BINDING,
                    expiresAfterTurns: 0,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP06-098",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "if",
                  condition: thrillerBarkLeader,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "trash",
                      category: "character",
                      type: "Thriller Bark Pirates",
                      maxCost: 2,
                    },
                    bind: "op06-thriller-bark",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "play",
                      binding: "op06-thriller-bark",
                      rested: true,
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
      "OP06-102",
      {
        oncePerTurn: true,
        program: {
          effect: payWithStage(
            "op06-kamakiri-cost",
            koCostAtMost(2, "op06-kamakiri"),
          ),
        },
      },
    ],
    [
      "OP06-111",
      {
        oncePerTurn: true,
        program: {
          effect: payWithStage(
            "op06-braham-cost",
            restCostAtMost(4, "op06-braham"),
          ),
        },
      },
    ],
    [
      "OP06-117",
      {
        oncePerTurn: true,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                includeLeader: true,
                name: "Enel",
                rested: false,
              },
              bind: "op06-ark-maxim-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  { kind: "rest", binding: "op06-ark-maxim-cost" },
                  {
                    kind: "select",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 2,
                    },
                    bind: "op06-ark-maxim",
                    count: "all",
                    effect: { kind: "knock-out", binding: "op06-ark-maxim" },
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
};
