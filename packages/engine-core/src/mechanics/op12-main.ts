import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { revealTwoEvents } from "./op12-shared.js";
import { giveDonToRayleigh } from "./shared.js";
import { lookAndAdd, lookAndAddOrTrash } from "./shared.js";

const giveTwoRestedDon: MechanicEffect = {
  kind: "give-rested-don",
  player: "self",
  count: 2,
};

export const op12EventPrograms: Record<string, MechanicProgram> = {
  "OP12-097": lookAndAddOrTrash(3, "op12-captains-look", {
    type: "Revolutionary Army",
    excludeName: "Captains Assembled",
  }),
};

export const op12MainMechanics: SetMechanics = {
  activateMain: [
    [
      // sourceRested is unprinted: prevents wasting Once Per Turn and applying the attack restriction when already active.
      "OP12-020",
      {
        oncePerTurn: true,
        requires: { sourceRested: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 3 },
                { kind: "leader-battled-character", player: "self" },
              ],
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "select",
                  selector: {
                    player: "self",
                    zone: [],
                    includeLeader: true,
                  },
                  bind: "op12-zoro-leader",
                  count: "all",
                  effect: {
                    kind: "update",
                    binding: "op12-zoro-leader",
                    rested: false,
                  },
                },
                {
                  kind: "restrict-player",
                  player: "self",
                  restriction: "leader-cannot-attack-characters",
                  maxBaseCost: 7,
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-026",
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
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxBaseCost: 4,
                    rested: false,
                    canRest: true,
                  },
                  bind: "op12-kuina-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "op12-kuina-rest" },
                },
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-name",
                    player: "self",
                    name: "Roronoa Zoro",
                  },
                  then: {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 3,
                    target: "leader",
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-028",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, activeDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Roronoa Zoro",
            },
            then: {
              // Omit optional on then: bareGateCondition needs the outer if at root, and clicking Activate is already the opt-in.
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                lookAndAdd(5, "op12-hiyori-look", {
                  anyOf: [
                    { attribute: "Slash" },
                    { category: "event", color: "Green" },
                  ],
                }).effect,
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-046",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "either",
              selector: {
                zone: "board",
                category: "character",
                maxCost: 5,
                excludeSource: true,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              // Omit optional on then: bareGateCondition needs the outer if at root, and clicking Activate is already the opt-in.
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
                    player: "either",
                    zone: "board",
                    category: "character",
                    maxCost: 5,
                  },
                  bind: "op12-zephyr",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op12-zephyr",
                    to: { player: "owner", zone: "hand" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-001",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: { match: { category: "event" }, count: 2 },
        },
        program: revealTwoEvents("op12-rayleigh-reveal", {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            maxPower: 4_000,
          },
          bind: "op12-rayleigh-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op12-rayleigh-buff",
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
    [
      "OP12-004",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: { match: { category: "event" }, count: 2 },
        },
        program: revealTwoEvents("op12-oden-reveal", {
          kind: "modify-power",
          binding: SOURCE_BINDING,
          amount: 2_000,
          expiresAfterTurns: 0,
        }),
      },
    ],
    [
      "OP12-013",
      {
        oncePerTurn: false,
        requires: {
          sourceActive: true,
          restedDon: 1,
          handCardsMatching: { match: { category: "event" }, count: 2 },
        },
        program: revealTwoEvents("op12-hatchan-reveal", {
          kind: "sequence",
          effects: [
            { kind: "rest", binding: SOURCE_BINDING },
            giveTwoRestedDon,
          ],
        }),
      },
    ],
    [
      "OP12-014",
      {
        oncePerTurn: false,
        requires: { restedDon: 1, restedDonCountsSourceGiven: true },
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
                giveTwoRestedDon,
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-022",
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
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    rested: true,
                    maxCost: 5,
                  },
                  bind: "op12-inuarashi-lock",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "restrict",
                    binding: "op12-inuarashi-lock",
                    restriction: "cannot-refresh",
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
      "OP12-041",
      {
        oncePerTurn: true,
        requires: {
          fieldDon: 1,
          handCardsMatching: {
            match: {
              category: "event",
              type: "Straw Hat Crew",
              maxBaseCost: 3,
              hasClause: "[Main]",
            },
            count: 1,
          },
        },
        program: {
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
                      player: "self",
                      zone: "hand",
                      category: "event",
                      type: "Straw Hat Crew",
                      maxBaseCost: 3,
                      // Bandai OP12-041 ruling 5: only Events with a [Main] clause are legal targets.
                      hasClause: "[Main]",
                    },
                    bind: "op12-sanji-event",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "activate-event",
                      binding: "op12-sanji-event",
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
      "OP12-044",
      {
        oncePerTurn: true,
        requires: { handCards: 1, restedDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op12-sakazuki-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op12-sakazuki-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  { kind: "give-rested-don", player: "self", count: 1 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP12-051",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op12-hina-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "move",
                    binding: "op12-hina-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxBaseCost: 4,
                    },
                    bind: "op12-hina-lock",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "restrict",
                      binding: "op12-hina-lock",
                      restriction: "cannot-block",
                      expiresAfterTurns: 0,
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
      "OP12-080",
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
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-name",
                    player: "self",
                    name: "Sanji",
                  },
                  then: lookAndAdd(3, "op12-baratie-look", {
                    category: "event",
                  }).effect,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-091",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "trash" },
              operator: "gte",
              value: 3,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: { player: "self", zone: "trash" },
                bind: "op12-poker-cost",
                min: 3,
                max: 3,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op12-poker-cost",
                      to: { player: "self", zone: "deck", position: "bottom" },
                    },
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "board",
                        category: "character",
                        type: "SMILE",
                      },
                      bind: "op12-poker-buff",
                      min: 0,
                      max: 2,
                      effect: {
                        kind: "modify-power",
                        binding: "op12-poker-buff",
                        amount: 2_000,
                        expiresAfterTurns: 0,
                      },
                    },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP12-101",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Supernovas",
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "select",
                    selector: {
                      player: "self",
                      zone: [],
                      includeLeader: true,
                      type: "Supernovas",
                    },
                    bind: "op12-bonney-leader",
                    count: "all",
                    effect: {
                      kind: "modify-power",
                      binding: "op12-bonney-leader",
                      amount: 1_000,
                      expiresAfterTurns: 1,
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP12-016",
      {
        cost: 0,
        program: {
          effect: giveDonToRayleigh(2, "op12-never-doubt", {
            kind: "grant-keyword",
            binding: "op12-never-doubt",
            keyword: "Unblockable",
            expiresAfterTurns: 0,
          }),
        },
      },
    ],
    [
      "OP12-017",
      {
        cost: 0,
        program: {
          effect: giveDonToRayleigh(
            1,
            "op12-observation",
            lookAndAdd(4, "op12-observation-look", {
              // Bandai OP12-017 ruling 4: "red" applies to both halves of the disjunction.
              anyOf: [
                { color: "Red", category: "event" },
                { color: "Red", category: "character", minCost: 3 },
              ],
            }).effect,
          ),
        },
      },
    ],
    [
      "OP12-019",
      {
        cost: 0,
        program: {
          effect: giveDonToRayleigh(1, "op12-arms", {
            kind: "choose",
            selector: { player: "self", zone: "board", includeLeader: true },
            bind: "op12-arms-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op12-arms-buff",
              amount: 1_000,
              expiresAfterTurns: 0,
            },
          }),
        },
      },
    ],
    [
      "OP12-038",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxBaseCost: 4,
            },
            bind: "op12-rashomon-ko",
            min: 0,
            max: 2,
            effect: { kind: "knock-out", binding: "op12-rashomon-ko" },
          },
        },
      },
    ],
    [
      "OP12-037",
      {
        cost: 1,
        restDon: 3,
        program: {
          effect: { kind: "rest-opponent-cards", player: "opponent", count: 2 },
        },
      },
    ],
    [
      "OP12-039",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Roronoa Zoro",
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "op12-three-thousand-worlds",
              count: "all",
              effect: {
                kind: "update",
                binding: "op12-three-thousand-worlds",
                rested: false,
              },
            },
          },
        },
      },
    ],
    [
      "OP12-058",
      {
        cost: 9,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-type-including",
              player: "self",
              text: "Whitebeard Pirates",
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: "deck", position: "top" },
              bind: "op12-whitebeard-top",
              count: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "reveal", binding: "op12-whitebeard-top" },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "deck",
                      binding: "op12-whitebeard-top",
                      category: "character",
                      typeIncluding: "Whitebeard Pirates",
                      maxCost: 9,
                    },
                    bind: "op12-whitebeard-play",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "sequence",
                      effects: [
                        { kind: "play", binding: "op12-whitebeard-play" },
                        {
                          kind: "grant-keyword",
                          binding: "op12-whitebeard-play",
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
      },
    ],
    [
      "OP12-059",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Sanji",
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP12-060",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "leader-multicolored", player: "self" },
            then: {
              kind: "choice",
              branches: [
                {
                  id: "bounce",
                  label: "Bounce an opposing cost-4-or-less Character",
                  effect: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 4,
                    },
                    bind: "op12-boeuf-bounce",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op12-boeuf-bounce",
                      to: { player: "owner", zone: "hand" },
                    },
                  },
                },
                {
                  id: "draw",
                  label: "Draw 2 cards, at 6 or less cards in hand",
                  effect: {
                    kind: "if",
                    condition: {
                      kind: "zone-count",
                      player: "self",
                      zone: "hand",
                      operator: "lte",
                      value: 6,
                    },
                    then: { kind: "draw", player: "self", count: 2 },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Bandai OP12-078 ruling 1: the DON!! catch-up condition gates both the draw and the -3000.
      "OP12-078",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "field-don-versus",
              player: "self",
              operator: "lte",
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op12-brochette-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op12-brochette-debuff",
                    amount: -3_000,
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
      "OP12-079",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Sanji",
            },
            then: lookAndAdd(3, "op12-king-look", {}).effect,
          },
        },
      },
    ],
    [
      "OP12-096",
      {
        cost: 4,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                minCost: 8,
              },
              operator: "gte",
              value: 1,
            },
            then: koOpponentUpToCost(6, "op12-ursa-wide"),
            else: koOpponentUpToCost(4, "op12-ursa-narrow"),
          },
        },
      },
    ],
    ["OP12-097", { cost: 1, program: op12EventPrograms["OP12-097"]! }],
    [
      "OP12-116",
      {
        cost: 3,
        program: lookAndAdd(
          5,
          "op12-bell-look",
          {
            anyOf: [
              { type: "Shandian Warrior", category: "character" },
              { name: "Mont Blanc Noland" },
            ],
          },
          2,
        ),
      },
    ],
    [
      "OP12-117",
      {
        cost: 1,
        restDon: 5,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Supernovas",
            },
            then: {
              kind: "choose",
              selector: {
                player: "either",
                zone: "board",
                category: "character",
                maxCost: 9,
              },
              bind: "op12-slam-gibson",
              min: 0,
              max: 1,
              effect: {
                kind: "choice",
                branches: [
                  {
                    id: "top",
                    label: "Add it to the top of the owner's Life cards",
                    effect: {
                      kind: "move",
                      binding: "op12-slam-gibson",
                      to: { player: "owner", zone: "life", position: "top" },
                    },
                  },
                  {
                    id: "bottom",
                    label: "Add it to the bottom of the owner's Life cards",
                    effect: {
                      kind: "move",
                      binding: "op12-slam-gibson",
                      to: { player: "owner", zone: "life", position: "bottom" },
                    },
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

function koOpponentUpToCost(cost: number, bind: string): MechanicEffect {
  return {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      maxCost: cost,
    },
    bind,
    min: 0,
    max: 1,
    effect: { kind: "knock-out", binding: bind },
  };
}

export { koOpponentUpToCost };
