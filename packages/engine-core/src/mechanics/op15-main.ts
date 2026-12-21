import {
  SOURCE_BINDING,
  type MechanicCondition,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { embarrassingLock, impactDialKo } from "./op15-shared.js";
import { haveNamed, lookAndAdd, trashForBattlePower } from "./shared.js";

const aceDebuff: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: { player: "opponent", zone: "board", category: "character" },
    bind: "op15-ace-debuff",
    min: 0,
    max: 1,
    effect: {
      kind: "modify-power",
      binding: "op15-ace-debuff",
      amount: -3000,
      expiresAfterTurns: 0,
    },
  },
};

// Must stay outermost for bareGateCondition (OP15-003 Q4); do not wrap body in optional or alreadyOptedIn breaks.
const OPPONENT_CAN_PAY_DON_PRICE: MechanicCondition = {
  kind: "all-of",
  conditions: [
    { kind: "rested-don", player: "opponent", operator: "gte", value: 1 },
    {
      kind: "selector-count",
      player: "opponent",
      selector: { zone: "board", category: "character" },
      operator: "gte",
      value: 1,
    },
  ],
};

export const op15MainMechanics: SetMechanics = {
  activateMain: [
    [
      "OP15-032",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Straw Hat Crew",
            },
            then: {
              // Do not wrap in optional: alreadyOptedIn only unwraps root-level optional, and bareGateCondition needs this if at root.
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
                    zone: "board",
                    category: "character",
                    maxBaseCost: 8,
                    rested: true,
                  },
                  bind: "op15-brook-active",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "update",
                    binding: "op15-brook-active",
                    rested: false,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP15-008",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "source-played-this-turn" },
            then: {
              kind: "select",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                remembered: true,
              },
              bind: "op15-krieg-marked",
              count: "all",
              effect: {
                kind: "select",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "op15-krieg-sweep",
                count: "all",
                effect: {
                  kind: "modify-power",
                  binding: "op15-krieg-sweep",
                  amount: -1000,
                  perGivenDonOf: "op15-krieg-marked",
                  expiresAfterTurns: 0,
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP15-010",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "any-of",
              conditions: [
                {
                  kind: "rested-don",
                  player: "self",
                  operator: "gte",
                  value: 1,
                },
                {
                  kind: "rested-don",
                  player: "opponent",
                  operator: "gte",
                  value: 1,
                },
              ],
            },
            then: {
              kind: "give-rested-don",
              player: "self",
              count: 1,
              eitherOwner: true,
            },
          },
        },
      },
    ],
    [
      "OP15-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              minGivenDon: 2,
              canRest: true,
            },
            bind: "op15-krieg-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op15-krieg-rest" },
          },
        },
      },
    ],
    [
      "OP15-093",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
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
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "self",
                    zone: "trash",
                    operator: "gte",
                    value: 15,
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      name: "Monkey.D.Luffy",
                    },
                    bind: "op15-risky-grant",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "sequence",
                      effects: [
                        {
                          kind: "grant-keyword",
                          binding: "op15-risky-grant",
                          keyword: "Rush: Character",
                          expiresAfterTurns: 0,
                        },
                        {
                          kind: "grant-attribute",
                          binding: "op15-risky-grant",
                          attribute: "Slash",
                          expiresAfterTurns: 0,
                        },
                      ],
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
      "OP15-002",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "event-activated-this-turn",
              player: "self",
              minBaseCost: 3,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP15-039",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                type: "Dressrosa",
              },
              operator: "gte",
              value: 1,
            },
            // Do not wrap in optional: alreadyOptedIn only unwraps root-level optional, and bareGateCondition needs this if at root.
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "select",
                  selector: { player: "self", zone: [], includeLeader: true },
                  bind: "op15-rebecca-leader",
                  count: "all",
                  effect: {
                    kind: "update",
                    binding: "op15-rebecca-leader",
                    rested: true,
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "Dressrosa",
                  },
                  bind: "op15-rebecca-bounce",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "op15-rebecca-bounce",
                        to: { player: "self", zone: "hand" },
                      },
                      {
                        kind: "choose",
                        selector: {
                          player: "self",
                          zone: "hand",
                          category: "character",
                          type: "Dressrosa",
                          minCost: 3,
                          maxCost: 3,
                        },
                        bind: "op15-rebecca-play",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "play",
                          binding: "op15-rebecca-play",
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
      "OP15-003",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: OPPONENT_CAN_PAY_DON_PRICE,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op15-alvida-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "attach-don",
                    player: "opponent",
                    from: "rested",
                    count: 1,
                    target: { binding: "op15-alvida-cost" },
                  },
                  {
                    kind: "give-rested-don",
                    player: "self",
                    count: 1,
                    eitherOwner: true,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP15-017",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: OPPONENT_CAN_PAY_DON_PRICE,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op15-morgan-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "attach-don",
                    player: "opponent",
                    from: "rested",
                    count: 1,
                    target: { binding: "op15-morgan-cost" },
                  },
                  {
                    kind: "give-rested-don",
                    player: "self",
                    count: 1,
                    eitherOwner: true,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP15-023",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: OPPONENT_CAN_PAY_DON_PRICE,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op15-arlong-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "attach-don",
                    player: "opponent",
                    from: "rested",
                    count: 1,
                    target: { binding: "op15-arlong-cost" },
                  },
                  {
                    kind: "give-rested-don",
                    player: "opponent",
                    count: 1,
                    from: "cost-area",
                    eitherOwner: true,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP15-099",
      {
        oncePerTurn: false,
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
                    zone: "life",
                    position: "top",
                    faceUp: true,
                  },
                  bind: "op15-urouge-life",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "update",
                        binding: "op15-urouge-life",
                        faceUp: false,
                      },
                      { kind: "give-rested-don", player: "self", count: 1 },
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
      "OP15-022",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "trash-top", player: "self", count: 4 },
              {
                kind: "if",
                condition: {
                  kind: "zone-count",
                  player: "self",
                  zone: "deck",
                  operator: "eq",
                  value: 0,
                },
                then: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    rested: true,
                  },
                  bind: "op15-brook-refresh",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "update",
                    binding: "op15-brook-refresh",
                    rested: false,
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-026",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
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
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op15-jango-give",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "attach-don",
                    player: "opponent",
                    from: "rested",
                    count: 1,
                    target: { binding: "op15-jango-give" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP15-041",
      {
        oncePerTurn: true,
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
                    zone: "board",
                    category: "character",
                  },
                  bind: "op15-orlumbus-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "op15-orlumbus-cost",
                        to: {
                          player: "self",
                          zone: "deck",
                          position: "bottom",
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
            },
          },
        },
      },
    ],
    [
      "OP15-064",
      {
        oncePerTurn: false,
        requires: { fieldDon: 2, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 2 },
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "if",
                  condition: haveNamed("Satori"),
                  then: {
                    kind: "if",
                    condition: haveNamed("Hotori"),
                    then: {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        maxCurrentPower: 5000,
                        canRest: true,
                      },
                      bind: "op15-kotori-rest",
                      min: 0,
                      max: 1,
                      effect: { kind: "rest", binding: "op15-kotori-rest" },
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
      "OP15-072",
      {
        oncePerTurn: false,
        requires: { fieldDon: 2, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 2 },
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "if",
                  condition: haveNamed("Kotori"),
                  then: {
                    kind: "if",
                    condition: haveNamed("Satori"),
                    then: {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                      },
                      bind: "op15-hotori-debuff",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "modify-power",
                        binding: "op15-hotori-debuff",
                        amount: -3000,
                        expiresAfterTurns: 0,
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
      "OP15-083",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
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
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "self",
                    zone: "trash",
                    operator: "gte",
                    value: 15,
                  },
                  then: {
                    kind: "give-rested-don",
                    player: "self",
                    count: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP15-085",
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
                      excludeName: "Tony Tony.Chopper",
                    },
                    bind: "op15-chopper-recur",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op15-chopper-recur",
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
  ],
  eventMain: [
    [
      "OP15-019",
      {
        cost: 3,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "op15-barrier-leader",
                count: "all",
                effect: {
                  kind: "modify-power",
                  binding: "op15-barrier-leader",
                  amount: 1000,
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-020",
      {
        cost: 7,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "op15-fire-fist-leader",
                count: "all",
                effect: {
                  kind: "modify-power",
                  binding: "op15-fire-fist-leader",
                  amount: 3000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "op15-fire-fist-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op15-fire-fist-debuff",
                  amount: -8000,
                  expiresAfterTurns: 1,
                },
              },
              {
                kind: "optional",
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      // Bandai OP15-020 Q1: with 1 card in hand it is still trashed, but the K.O. requires both.
                      kind: "if",
                      condition: {
                        kind: "selector-count",
                        player: "self",
                        selector: { zone: "hand" },
                        operator: "gte",
                        value: 2,
                      },
                      then: {
                        kind: "choose",
                        selector: { player: "self", zone: "hand" },
                        bind: "op15-fire-fist-cost",
                        min: 2,
                        max: 2,
                        effect: {
                          kind: "sequence",
                          effects: [
                            {
                              kind: "move",
                              binding: "op15-fire-fist-cost",
                              to: { player: "self", zone: "trash" },
                            },
                            {
                              kind: "choose",
                              selector: {
                                player: "opponent",
                                zone: "board",
                                category: "character",
                                maxCurrentPower: 0,
                              },
                              bind: "op15-fire-fist-ko",
                              min: 0,
                              max: 1,
                              effect: {
                                kind: "knock-out",
                                binding: "op15-fire-fist-ko",
                              },
                            },
                          ],
                        },
                      },
                      else: {
                        kind: "choose",
                        selector: { player: "self", zone: "hand" },
                        bind: "op15-fire-fist-cost",
                        min: 1,
                        max: 1,
                        effect: {
                          kind: "move",
                          binding: "op15-fire-fist-cost",
                          to: { player: "self", zone: "trash" },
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
    ["OP15-021", { cost: 4, program: aceDebuff }],
    [
      "OP15-056",
      {
        cost: 7,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "if",
                condition: {
                  kind: "leader-has-name",
                  player: "self",
                  name: "Lucy",
                },
                then: {
                  kind: "select",
                  selector: { player: "self", zone: [], includeLeader: true },
                  bind: "op15-flame-leader",
                  count: "all",
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "grant-keyword",
                        binding: "op15-flame-leader",
                        keyword: "Double Attack",
                        expiresAfterTurns: 0,
                      },
                      {
                        kind: "modify-power",
                        binding: "op15-flame-leader",
                        amount: 3000,
                        expiresAfterTurns: 0,
                      },
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-095",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "trash",
              operator: "gte",
              value: 15,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                includeLeader: true,
                type: "Straw Hat Crew",
              },
              bind: "op15-storm-buff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op15-storm-buff",
                amount: 3000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP15-116",
      {
        cost: 1,
        program: {
          effect: {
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
                  kind: "select",
                  selector: {
                    player: "self",
                    zone: "life",
                    position: "top",
                  },
                  bind: "op15-rifle-burn",
                  count: "all",
                  effect: {
                    kind: "move",
                    binding: "op15-rifle-burn",
                    to: { player: "self", zone: "trash" },
                  },
                },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "deck", position: "top" },
                  bind: "op15-rifle-bank",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op15-rifle-bank",
                    to: { player: "self", zone: "life", position: "top" },
                  },
                },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op15-rifle-discard",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op15-rifle-discard",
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
      "OP15-037",
      {
        cost: 1,
        program: lookAndAdd(5, "op15-outcome-look", {
          type: "East Blue",
          excludeName: "The Outcome Will Tell Us Who's Strong and Who's Weak",
        }),
      },
    ],
    [
      "OP15-038",
      {
        cost: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 8,
              minGivenDon: 2,
            },
            bind: "op15-order-lock",
            min: 0,
            max: 1,
            effect: {
              kind: "restrict",
              binding: "op15-order-lock",
              restriction: "cannot-refresh",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "OP15-054",
      {
        cost: 4,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Lucy",
            },
            then: {
              kind: "choice",
              branches: [
                {
                  id: "draw-and-play",
                  label:
                    "Draw 2, trash 1, then play a Dressrosa Character with a cost of 4 or less",
                  effect: {
                    kind: "sequence",
                    effects: [
                      { kind: "draw", player: "self", count: 2 },
                      {
                        kind: "choose",
                        selector: { player: "self", zone: "hand" },
                        bind: "op15-memento-discard",
                        min: 1,
                        max: 1,
                        effect: {
                          kind: "move",
                          binding: "op15-memento-discard",
                          to: { player: "self", zone: "trash" },
                        },
                      },
                      {
                        kind: "choose",
                        selector: {
                          player: "self",
                          zone: "hand",
                          category: "character",
                          type: "Dressrosa",
                          maxCost: 4,
                        },
                        bind: "op15-memento-play",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "play",
                          binding: "op15-memento-play",
                        },
                      },
                    ],
                  },
                },
                {
                  id: "bounce-stage",
                  label: "Return a Stage to its owner's hand",
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "choose",
                        selector: { player: "self", zone: "stage" },
                        bind: "op15-memento-own-stage",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "move",
                          binding: "op15-memento-own-stage",
                          to: { player: "self", zone: "hand" },
                        },
                      },
                      {
                        kind: "choose",
                        selector: { player: "opponent", zone: "stage" },
                        bind: "op15-memento-their-stage",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "move",
                          binding: "op15-memento-their-stage",
                          to: { player: "opponent", zone: "hand" },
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
      "OP15-055",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choice",
            branches: [
              {
                id: "draw",
                label: "Draw 2 cards",
                effect: { kind: "draw", player: "self", count: 2 },
              },
              {
                id: "blocker",
                label: "Give a Dressrosa Character [Blocker]",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "Dressrosa",
                  },
                  bind: "op15-mr-luffy-blocker",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "op15-mr-luffy-blocker",
                    keyword: "Blocker",
                    expiresAfterTurns: 1,
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-096",
      {
        cost: 0,
        restDon: 1,
        program: {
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
      },
    ],
    ["OP15-097", { cost: 1, program: embarrassingLock }],
    [
      "OP15-115",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              impactDialKo,
              {
                kind: "choose",
                selector: { player: "self", zone: "life", position: "edge" },
                bind: "op15-impact-dial-life",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op15-impact-dial-life",
                  to: { player: "self", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-117",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "give-rested-don",
                player: "self",
                count: 1,
                type: "Sky Island",
              },
            ],
          },
        },
      },
    ],
  ],
  counterEvent: [
    ["OP15-021", { cost: 4, power: 0, program: aceDebuff }],
    [
      // power: 0 keeps the conditional +4000 in program so the counter offer summary does not advertise it unconditionally.
      "OP15-095",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "trash",
              operator: "gte",
              value: 15,
            },
            then: { kind: "battle-power", player: "self", amount: 4000 },
          },
        },
      },
    ],
    ["OP15-116", { cost: 1, power: 4000, target: { isLeader: true } }],
    ["OP15-038", { cost: 1, power: 4000, target: { name: "Krieg" } }],
    [
      // power: 0 keeps the cost-gated buff in program so the counter offer summary does not advertise it when the cost is declined.
      "OP15-096",
      {
        cost: 0,
        power: 0,
        program: trashForBattlePower(3000, "op15-swallow-counter"),
      },
    ],
  ],
};
