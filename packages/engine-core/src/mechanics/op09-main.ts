import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd, payFromHand } from "./shared.js";
import { twoRestedCharacters } from "./op09-shared.js";

const redHairedDebuff = (amount: number, bind: string): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "leader-has-type",
    player: "self",
    type: "Red-Haired Pirates",
  },
  then: {
    kind: "choose",
    selector: { player: "opponent", zone: "board", category: "character" },
    bind,
    min: 0,
    max: 1,
    effect: {
      kind: "modify-power",
      binding: bind,
      amount: -amount,
      expiresAfterTurns: 0,
    },
  },
});

const ifBlackbeardLeader = (effect: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "leader-has-type",
    player: "self",
    type: "Blackbeard Pirates",
  },
  then: effect,
});

const costDebuff = (amount: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "opponent", zone: "board", category: "character" },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-cost",
    binding: bind,
    amount: -amount,
    expiresAfterTurns: 0,
  },
});

export const op09MainMechanics: SetMechanics = {
  eventMain: [
    [
      "OP09-018",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op09-get-out-ko",
            min: 0,
            max: 2,
            maxTotalPower: 4000,
            effect: { kind: "knock-out", binding: "op09-get-out-ko" },
          },
        },
      },
    ],
    [
      "OP09-019",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              redHairedDebuff(3000, "op09-friend-debuff"),
              {
                kind: "if",
                condition: {
                  kind: "selector-count",
                  player: "opponent",
                  selector: {
                    zone: "board",
                    category: "character",
                    minCurrentPower: 5000,
                  },
                  operator: "gte",
                  value: 1,
                },
                then: { kind: "draw", player: "self", count: 1 },
              },
            ],
          },
        },
      },
    ],
    [
      "OP09-020",
      {
        cost: 1,
        program: lookAndAdd(5, "op09-come-on-looked", {
          type: "Red-Haired Pirates",
          excludeName: "Come On!! We'll Fight You!!",
        }),
      },
    ],
    [
      "OP09-040",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: twoRestedCharacters,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 4,
              },
              bind: "op09-thunder-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op09-thunder-ko" },
            },
          },
        },
      },
    ],
    [
      "OP09-057",
      {
        cost: 1,
        program: lookAndAdd(4, "op09-cross-guild-looked", {
          type: "Cross Guild",
        }),
      },
    ],
    [
      // Bandai OP09-058 ruling: the opponent chooses which Character returns, and min must be 1 (not up to 1) so they cannot decline.
      "OP09-058",
      {
        cost: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 6,
            },
            bind: "op09-muggy-bounce",
            min: 1,
            max: 1,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op09-muggy-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "OP09-077",
      {
        cost: 2,
        program: {
          effect: donMinus(2, {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 6000,
            },
            bind: "op09-lightning-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op09-lightning-ko" },
          }),
        },
      },
    ],
    [
      "OP09-079",
      {
        cost: 2,
        program: {
          effect: donMinus(2, {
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
                  rested: false,
                },
                bind: "op09-jump-rope-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op09-jump-rope-rest" },
              },
              { kind: "draw", player: "self", count: 1 },
            ],
          }),
        },
      },
    ],
    [
      "OP09-098",
      {
        cost: 4,
        program: {
          effect: ifBlackbeardLeader({
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op09-black-hole",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "negate",
                  binding: "op09-black-hole",
                  expiresAfterTurns: 0,
                },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "opponent",
                    selector: {
                      zone: "board",
                      binding: "op09-black-hole",
                      maxCost: 4,
                    },
                    operator: "gte",
                    value: 1,
                  },
                  then: {
                    kind: "knock-out",
                    binding: "op09-black-hole",
                  },
                },
              ],
            },
          }),
        },
      },
    ],
    [
      "OP09-115",
      {
        cost: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 3,
              hasTrigger: true,
            },
            bind: "op09-ice-block-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op09-ice-block-ko" },
          },
        },
      },
    ],
    [
      "OP09-117",
      {
        cost: 3,
        program: lookAndAdd(
          5,
          "op09-dereshi-looked",
          { hasTrigger: true, excludeName: "Dereshi!" },
          2,
        ),
      },
    ],
  ],
  activateMain: [
    [
      "OP09-008",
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
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op09-snake-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op09-snake-debuff",
                    amount: -3000,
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
      "OP09-011",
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
                redHairedDebuff(2000, "op09-hongo-debuff"),
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-021",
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
                redHairedDebuff(1000, "op09-red-force-debuff"),
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-022",
      {
        oncePerTurn: true,
        requires: { activeDon: 3 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 3 },
              { kind: "add-don", player: "self", count: 1, rested: true },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  type: "ODYSSEY",
                  maxCost: 5,
                },
                bind: "op09-lim-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op09-lim-play" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP09-042",
      {
        oncePerTurn: false,
        requires: { activeDon: 5, handCards: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 5 },
              payFromHand(
                { player: "self", zone: "hand" },
                "op09-buggy-cost",
                1,
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    type: "Cross Guild",
                  },
                  bind: "op09-buggy-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op09-buggy-play" },
                },
              ),
            ],
          },
        },
      },
    ],
    [
      "OP09-060",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, handCards: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op09-emptee-cost",
              min: 2,
              max: 2,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "order-to-bottom",
                    binding: "op09-emptee-cost",
                    to: {
                      player: "self",
                      zone: "deck",
                      position: "bottom",
                    },
                  },
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "if",
                    condition: {
                      kind: "leader-has-type",
                      player: "self",
                      type: "Cross Guild",
                    },
                    then: { kind: "draw", player: "self", count: 2 },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP09-081",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op09-teach-leader-cost",
              1,
              {
                kind: "restrict-player",
                player: "opponent",
                restriction: "on-play-negated",
                expiresAfterTurns: 1,
              },
            ),
          },
        },
      },
    ],
    [
      "OP09-083",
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
                ifBlackbeardLeader(costDebuff(3, "op09-augur-cost")),
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-084",
      {
        oncePerTurn: true,
        program: {
          effect: ifBlackbeardLeader({
            kind: "choice",
            branches: [
              {
                id: "double-attack",
                label: "Gain [Double Attack]",
                effect: {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Double Attack",
                  expiresAfterTurns: 1,
                },
              },
              {
                id: "banish",
                label: "Gain [Banish]",
                effect: {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Banish",
                  expiresAfterTurns: 1,
                },
              },
              {
                id: "blocker",
                label: "Gain [Blocker]",
                effect: {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Blocker",
                  expiresAfterTurns: 1,
                },
              },
            ],
          }),
        },
      },
    ],
    [
      "OP09-089",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op09-stronger-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: SOURCE_BINDING,
                    to: { player: "owner", zone: "trash" },
                  },
                  ifBlackbeardLeader({
                    kind: "sequence",
                    effects: [
                      { kind: "draw", player: "self", count: 1 },
                      costDebuff(2, "op09-stronger-cost-debuff"),
                    ],
                  }),
                ],
              },
            ),
          },
        },
      },
    ],
    [
      "OP09-090",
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
                ifBlackbeardLeader({
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 1,
                  },
                  bind: "op09-doc-q-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op09-doc-q-ko" },
                }),
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-092",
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
                  kind: "if",
                  condition: {
                    kind: "hand-count-versus",
                    player: "self",
                    operator: "lt",
                    by: 3,
                  },
                  then: {
                    kind: "sequence",
                    effects: [
                      { kind: "draw", player: "self", count: 2 },
                      {
                        kind: "choose",
                        selector: { player: "self", zone: "hand" },
                        bind: "op09-teach-discard",
                        min: 1,
                        max: 1,
                        effect: {
                          kind: "move",
                          binding: "op09-teach-discard",
                          to: { player: "self", zone: "trash" },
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
      "OP09-095",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                lookAndAdd(5, "op09-laffitte-looked", {
                  type: "Blackbeard Pirates",
                }).effect,
              ],
            },
          },
        },
      },
    ],
  ],
};
