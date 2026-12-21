import { SOURCE_BINDING } from "../mechanics.js";
import { donMinus } from "./shared.js";
import { powerEightThousand } from "./op16-shared.js";
import { type SetMechanics } from "./registry.js";

export const op16MainMechanics: SetMechanics = {
  activateMain: [
    [
      // Bandai ruling (OP16-022): "only Characters on your field are {Impel Down}" requires at least 1 Character; an empty board fails.
      "OP16-022",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "every-character-matches",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                type: "Impel Down",
              },
            },
            then: { kind: "activate-don", player: "self", count: 2 },
          },
        },
      },
    ],
    [
      "OP16-056",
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
                  to: { player: "self", zone: "trash" },
                },
                { kind: "draw", player: "self", count: 2 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 9,
                  },
                  bind: "op16-mr3-lock",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "restrict",
                    binding: "op16-mr3-lock",
                    restriction: "cannot-attack",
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
      "OP16-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choice",
            branches: [
              {
                id: "luffy",
                label: "Give a [Monkey.D.Luffy] Character [Rush]",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    name: "Monkey.D.Luffy",
                  },
                  bind: "op16-ace-rush-luffy",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "op16-ace-rush-luffy",
                    keyword: "Rush",
                    expiresAfterTurns: 0,
                  },
                },
              },
              {
                id: "whitebeard",
                label:
                  "Give a Whitebeard Pirates Character with 8000 power or more [Rush]",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    typeIncluding: "Whitebeard Pirates",
                    minCurrentPower: 8000,
                  },
                  bind: "op16-ace-rush-wb",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "op16-ace-rush-wb",
                    keyword: "Rush",
                    expiresAfterTurns: 0,
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP16-060",
      {
        oncePerTurn: false,
        requires: { activeDon: 8 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 8 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    type: "Admiral",
                  },
                  bind: "op16-sengoku-play",
                  min: 0,
                  max: 3,
                  distinctNames: true,
                  effect: { kind: "play", binding: "op16-sengoku-play" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP16-021",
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
                  to: { player: "self", zone: "trash" },
                },
                { kind: "give-rested-don", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP16-063",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op16-kuzan-silence",
            min: 0,
            max: 1,
            effect: {
              kind: "restrict",
              binding: "op16-kuzan-silence",
              restriction: "cannot-block",
              expiresAfterTurns: 0,
            },
          }),
        },
      },
    ],
    [
      "OP16-078",
      {
        oncePerTurn: false,
        requires: { fieldDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op16-marineford-discard",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op16-marineford-discard",
                    to: { player: "self", zone: "trash" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP16-081",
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
                  // Bandai ruling OP16-081#1: an opponent's 8-cost Character satisfies this condition.
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "either",
                    selector: {
                      zone: "board",
                      category: "character",
                      minCost: 8,
                    },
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
                    bind: "op16-otama-debuff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "op16-otama-debuff",
                      amount: -2000,
                      expiresAfterTurns: 0,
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
      "OP16-084",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "source-cost", operator: "gte", value: 20 },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: SOURCE_BINDING,
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "field-don",
                      player: "self",
                      operator: "gte",
                      value: 9,
                    },
                    then: {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "trash",
                        category: "character",
                        name: "Kouzuki Momonosuke",
                        minCost: 9,
                        maxCost: 9,
                      },
                      bind: "op16-momo084-revive",
                      min: 0,
                      max: 1,
                      effect: { kind: "play", binding: "op16-momo084-revive" },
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
      "OP16-094",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            type: "Land of Wano",
          },
        },
      },
    ],
    [
      "OP16-098",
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
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "trash",
                    category: "character",
                    name: "Yamato",
                    color: "Black",
                    minCost: 8,
                    maxCost: 8,
                  },
                  bind: "op16-yamato098-revive",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op16-yamato098-revive" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP16-047",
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
                    kind: "zone-count",
                    player: "opponent",
                    zone: "hand",
                    operator: "gte",
                    value: 8,
                  },
                  then: {
                    kind: "choose",
                    selector: { player: "opponent", zone: "hand" },
                    bind: "op16-doflamingo-bury",
                    min: 2,
                    max: 2,
                    chooser: "opponent",
                    effect: {
                      kind: "move",
                      binding: "op16-doflamingo-bury",
                      to: {
                        player: "opponent",
                        zone: "deck",
                        position: "bottom",
                      },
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
      "OP16-049",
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
                { kind: "draw", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP16-052",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP16-065",
      {
        oncePerTurn: true,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-type",
                    player: "self",
                    type: "Navy",
                  },
                  then: {
                    kind: "add-don",
                    player: "self",
                    count: 2,
                    rested: false,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP16-038",
      {
        cost: 1,
        restDon: 6,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                type: "Impel Down",
              },
              operator: "gte",
              value: 5,
              distinctNames: true,
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: "board", includeLeader: true },
              bind: "op16-headquarters",
              count: "all",
              effect: {
                kind: "update",
                binding: "op16-headquarters",
                rested: false,
              },
            },
          },
        },
      },
    ],
    [
      "OP16-058",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "field-don",
              player: "self",
              operator: "gte",
              value: 10,
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "select",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    name: "Prisoner of Impel Down",
                  },
                  bind: "op16-riot-set",
                  count: "all",
                  effect: {
                    kind: "set-base-power",
                    binding: "op16-riot-set",
                    value: 7000,
                    expiresAfterTurns: 0,
                  },
                },
                {
                  // Bandai ruling OP16-058#1: Leader counts as one of "your ... cards" when it matches.
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "self",
                    selector: {
                      zone: [],
                      includeLeader: true,
                      name: "Prisoner of Impel Down",
                    },
                    operator: "gte",
                    value: 1,
                  },
                  then: {
                    kind: "set-leader-base-power",
                    player: "self",
                    value: 7000,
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
      // Self-exclusion prevents Black Vortex's own [Trigger] from recurring itself infinitely.
      "OP16-115",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Blackbeard Pirates",
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                hasTrigger: true,
                excludeName: "Black Vortex",
              },
              bind: "op16-vortex-recover",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op16-vortex-recover",
                to: { player: "self", zone: "hand" },
              },
            },
          },
        },
      },
    ],
    [
      "OP16-116",
      {
        cost: 8,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "if",
                condition: {
                  kind: "field-don",
                  player: "self",
                  operator: "gte",
                  value: 10,
                },
                then: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    name: "Marshall.D.Teach",
                  },
                  bind: "op16-zehaha-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op16-zehaha-play" },
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "life",
                  position: "top",
                },
                bind: "op16-zehaha-life",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op16-zehaha-life",
                  to: { player: "opponent", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP16-117",
      {
        cost: 2,
        program: {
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
                    hasTrigger: true,
                  },
                  bind: "op16-black-hole-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "op16-black-hole-cost",
                        to: { player: "self", zone: "trash" },
                      },
                      {
                        kind: "choose",
                        selector: {
                          player: "opponent",
                          zone: "board",
                          category: "character",
                          maxCost: 8,
                        },
                        bind: "op16-black-hole-negate",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "negate",
                          binding: "op16-black-hole-negate",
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
      },
    ],
    [
      "OP16-019",
      {
        cost: 9,
        program: {
          effect: {
            kind: "choose",
            selector: {
              ...powerEightThousand,
              player: "self",
              zone: "hand",
              typeIncluding: "Whitebeard Pirates",
            },
            bind: "op16-show-em-play",
            min: 0,
            max: 2,
            effect: { kind: "play", binding: "op16-show-em-play" },
          },
        },
      },
    ],
    [
      "OP16-076",
      {
        cost: 1,
        restDon: 3,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Admiral",
            },
            bind: "op16-admirals-buff",
            min: 0,
            max: 3,
            effect: {
              kind: "modify-power",
              binding: "op16-admirals-buff",
              amount: 2000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP16-077",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "look-at",
                player: "self",
                count: 5,
                bind: "op16-buddha-look",
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op16-buddha-look",
                  type: "Navy",
                },
                bind: "op16-buddha-add",
                min: 0,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op16-buddha-add",
                  to: { player: "self", zone: "hand" },
                },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op16-buddha-look",
                },
                bind: "op16-buddha-rest",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "op16-buddha-rest",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
              },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op16-buddha-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op16-buddha-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP16-099",
      {
        cost: 1,
        restDon: 6,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "trash-top", player: "self", count: 5 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  type: "Land of Wano",
                  maxCost: 6,
                },
                bind: "op16-chains-revive",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op16-chains-revive" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP16-100",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "character-koed-this-turn",
              player: "opponent",
            },
            then: {
              kind: "if",
              condition: {
                kind: "leader-has-name",
                player: "self",
                name: "Yamato",
              },
              then: {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "op16-glacier-leader",
                count: "all",
                effect: {
                  kind: "update",
                  binding: "op16-glacier-leader",
                  rested: false,
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP16-101",
      {
        cost: 2,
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
                bind: "op16-mahoroba-buff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op16-mahoroba-buff",
                  amount: 3000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "if",
                condition: {
                  kind: "zone-count",
                  player: "self",
                  zone: "trash",
                  operator: "gte",
                  value: 10,
                },
                then: {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 2,
                  },
                  bind: "op16-mahoroba-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op16-mahoroba-ko" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      // Do not hoist to Event-level restDon: resting DON!! is part of the optional cost and must not be paid if declined.
      "OP16-020",
      {
        cost: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "active-don",
              player: "self",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  ...powerEightThousand,
                  player: "self",
                  zone: "hand",
                },
                bind: "op16-goodbye-reveal",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest-don", player: "self", count: 1 },
                    { kind: "reveal", binding: "op16-goodbye-reveal" },
                    { kind: "draw", player: "self", count: 1 },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP16-039",
      {
        cost: 1,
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
                  name: "Monkey.D.Luffy",
                },
                bind: "op16-twin-jet-grant",
                min: 0,
                max: 1,
                effect: {
                  kind: "grant-keyword",
                  binding: "op16-twin-jet-grant",
                  keyword: "Double Attack",
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "if",
                condition: {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Impel Down",
                },
                then: {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 3,
                    canRest: true,
                  },
                  bind: "op16-twin-jet-rest-targets",
                  min: 0,
                  max: 2,
                  effect: {
                    kind: "rest",
                    binding: "op16-twin-jet-rest-targets",
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      // Bandai OP-17 Q&A: an all-names Leader satisfies both checks alone; keep separate checks rather than anyOf (which 2 Luffys would pass).
      "OP16-040",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                includeLeader: true,
                name: "Monkey.D.Luffy",
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: "board",
                  includeLeader: true,
                  name: "Mr.3(Galdino)",
                },
                operator: "gte",
                value: 1,
              },
              then: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  rested: true,
                  maxCost: 6,
                },
                bind: "op16-hammer-lock",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "op16-hammer-lock",
                  restriction: "cannot-refresh",
                  expiresAfterTurns: 1,
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP16-059",
      {
        cost: 1,
        restDon: 7,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "look-at",
                player: "self",
                count: 5,
                bind: "op16-flashy-look",
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op16-flashy-look",
                  category: "character",
                  type: "Impel Down",
                  maxPower: 6000,
                },
                bind: "op16-flashy-play",
                min: 0,
                max: 2,
                effect: { kind: "play", binding: "op16-flashy-play" },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op16-flashy-look",
                },
                bind: "op16-flashy-rest",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "op16-flashy-rest",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
              },
            ],
          },
        },
      },
    ],
  ],
};
