import { SOURCE_BINDING } from "../mechanics.js";
import type { MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, payFromHand } from "./shared.js";
import { donParity, musicSearch } from "./eb02-shared.js";

const koOpponentUpToCost = (maxCost: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: bind },
});

const shrinkOpponentCost = (amount: number, bind: string): MechanicEffect => ({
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

export const eb02MainMechanics: SetMechanics = {
  eventMain: [
    [
      "EB02-007",
      {
        cost: 3,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  includeLeader: true,
                },
                bind: "eb02-007-buff",
                min: 0,
                max: 3,
                effect: {
                  kind: "modify-power",
                  binding: "eb02-007-buff",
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
                bind: "eb02-007-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "eb02-007-ko" },
              },
            ],
          },
        },
      },
    ],
    ["EB02-008", { cost: 2, program: musicSearch }],
    ["EB02-020", { cost: 2, program: musicSearch }],
    ["EB02-031", { cost: 2, program: musicSearch }],
    ["EB02-040", { cost: 2, program: musicSearch }],
    ["EB02-050", { cost: 2, program: musicSearch }],
    ["EB02-058", { cost: 2, program: musicSearch }],
    [
      "EB02-021",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Straw Hat Crew",
            },
            bind: "eb02-021-target",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "eb02-021-target",
                  amount: 6_000,
                  expiresAfterTurns: 0,
                },
                {
                  kind: "restrict",
                  binding: "eb02-021-target",
                  restriction: "cannot-refresh",
                  expiresAfterTurns: 2,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB02-039",
      {
        cost: 4,
        trashFromHand: 1,
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              {
                player: "self",
                zone: "hand",
                category: "character",
                type: "GERMA 66",
                maxPower: 4_000,
              },
              "eb02-039-cost",
              1,
              {
                kind: "if",
                condition: donParity,
                then: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "trash",
                    category: "character",
                    minPower: 5_000,
                    maxPower: 7_000,
                    sameNameAsBinding: "eb02-039-cost",
                  },
                  bind: "eb02-039-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "eb02-039-play" },
                },
              },
            ),
          },
        },
      },
    ],
    [
      "EB02-051",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choice",
            branches: [
              {
                id: "ko",
                label: "K.O. a Character with a cost of 2 or less",
                effect: koOpponentUpToCost(2, "eb02-051-ko"),
              },
              {
                id: "shrink",
                label: "Give a Character −4 cost during this turn",
                effect: shrinkOpponentCost(4, "eb02-051-shrink"),
              },
            ],
          },
        },
      },
    ],
  ],
  activateMain: [
    [
      "EB02-002",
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
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "Revolutionary Army",
                    excludeName: "Sabo",
                  },
                  bind: "eb02-002-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "eb02-002-buff",
                    amount: 2_000,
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
      "EB02-006",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "any-of",
              conditions: [
                {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Land of Wano",
                },
                {
                  kind: "leader-has-name",
                  player: "self",
                  name: "Portgas.D.Ace",
                },
              ],
            },
            then: {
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
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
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
      "EB02-009",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, givenDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "Straw Hat Crew",
                  },
                  bind: "eb02-009-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "attach-don",
                    player: "self",
                    from: "given",
                    count: 1,
                    target: { binding: "eb02-009-target" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      // EB02-010#1: empty board does not satisfy "only {Straw Hat Crew}"; require >= 1 Character so vacuous match fails.
      "EB02-010",
      {
        oncePerTurn: true,
        requires: { fieldDon: 2 },
        program: {
          effect: donMinus(2, {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "selector-count",
                  player: "self",
                  selector: { zone: "board", category: "character" },
                  operator: "gte",
                  value: 1,
                },
                {
                  kind: "every-character-matches",
                  player: "self",
                  selector: { zone: "board", type: "Straw Hat Crew" },
                },
              ],
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "activate-don", player: "self", count: 2 },
                {
                  kind: "select",
                  selector: {
                    player: "self",
                    zone: [],
                    includeLeader: true,
                  },
                  bind: "eb02-010-leader",
                  count: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "eb02-010-leader",
                    amount: 1_000,
                    expiresAfterTurns: 1,
                  },
                },
              ],
            },
          }),
        },
      },
    ],
    [
      "EB02-025",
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
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-name",
                    player: "self",
                    name: "Donquixote Rosinante",
                  },
                  then: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "look-at",
                        player: "self",
                        count: 5,
                        bind: "eb02-025-look",
                      },
                      {
                        kind: "choose",
                        selector: {
                          player: "self",
                          zone: "deck",
                          binding: "eb02-025-look",
                          category: "character",
                          maxCost: 2,
                        },
                        bind: "eb02-025-play",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "play",
                          binding: "eb02-025-play",
                          rested: true,
                        },
                      },
                      {
                        kind: "select",
                        selector: {
                          player: "self",
                          zone: "deck",
                          binding: "eb02-025-look",
                        },
                        bind: "eb02-025-rest",
                        count: "all",
                        effect: {
                          kind: "order-to-bottom",
                          binding: "eb02-025-rest",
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
      },
    ],
    [
      "EB02-041",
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
                  condition: donParity,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      type: "Straw Hat Crew",
                    },
                    bind: "eb02-041-protect",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-cost",
                      binding: "eb02-041-protect",
                      amount: 2,
                      expiresAfterTurns: 1,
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
      "EB02-047",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb02-047-cost",
              1,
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
                      player: "self",
                      zone: "trash",
                      category: "character",
                      typeIncluding: "CP",
                      maxCost: 5,
                      excludeName: "Blueno",
                    },
                    bind: "eb02-047-play",
                    min: 0,
                    max: 1,
                    effect: { kind: "play", binding: "eb02-047-play" },
                  },
                ],
              },
            ),
          },
        },
      },
    ],
    [
      "EB02-049",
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
                    kind: "leader-has-name",
                    player: "self",
                    name: "Monkey.D.Garp",
                  },
                  then: koOpponentUpToCost(1, "eb02-049-ko"),
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB02-060",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, lifeCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "life",
                    position: "top",
                    faceUp: false,
                  },
                  bind: "eb02-060-life",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "update",
                        binding: "eb02-060-life",
                        faceUp: true,
                      },
                      {
                        kind: "choose",
                        selector: {
                          player: "self",
                          zone: "board",
                          category: "character",
                          type: "Straw Hat Crew",
                        },
                        bind: "eb02-060-buff",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "modify-power",
                          binding: "eb02-060-buff",
                          amount: 1_000,
                          expiresAfterTurns: 1,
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
  ],
};
