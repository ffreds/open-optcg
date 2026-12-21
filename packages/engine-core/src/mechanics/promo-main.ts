import { SOURCE_BINDING, type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { costDebuff, powerDebuff, restLock } from "./op08-shared.js";
import { lifeToHandCost, lookAndReplace, payFromHand } from "./shared.js";
import { buryCost, sortFiveDeep } from "./promo-shared.js";

const ifUtaLeader = (
  effect: MechanicProgram["effect"],
): MechanicProgram["effect"] => ({
  kind: "if",
  condition: { kind: "leader-has-name", player: "self", name: "Uta" },
  then: effect,
});

export const handRefresh: MechanicProgram = {
  effect: {
    kind: "select",
    selector: { player: "self", zone: "hand" },
    bind: "p002-hand",
    count: "all",
    effect: {
      kind: "sequence",
      effects: [
        {
          kind: "move",
          binding: "p002-hand",
          to: { player: "self", zone: "deck" },
        },
        { kind: "shuffle-deck", player: "self" },
        {
          kind: "draw",
          player: "self",
          count: 0,
          perCards: { binding: "p002-hand", each: 1 },
        },
      ],
    },
  },
};

export const utaRestLock: MechanicProgram = {
  effect: ifUtaLeader(restLock(4, "p057-lock", 2)),
};

// Bandai P-058#1: check Leader at resolution, evaluate {FILM} Characters at end of turn so later-played ones also refresh.
export const utaRefreshAtEndOfTurn: MechanicProgram = {
  effect: ifUtaLeader({
    kind: "at-end-of-turn-effect",
    effect: {
      kind: "select",
      selector: {
        player: "self",
        zone: "board",
        category: "character",
        type: "FILM",
      },
      bind: "p058-film",
      count: "all",
      effect: { kind: "update", binding: "p058-film", rested: false },
    },
  }),
};

export const promoMainMechanics: SetMechanics = {
  activateMain: [
    [
      "P-073",
      {
        oncePerTurn: true,
        requires: { lifeCards: 1 },
        program: lifeToHandCost({
          kind: "modify-power",
          binding: SOURCE_BINDING,
          amount: 1_000,
          expiresAfterTurns: 0,
        }),
      },
    ],
    [
      "P-074",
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
                  to: { player: "owner", zone: "hand" },
                },
                lookAndReplace(5, "p074-sort", true),
              ],
            },
          },
        },
      },
    ],
    [
      "P-005",
      {
        oncePerTurn: false,
        requires: { fieldDon: 2 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "field-don",
              player: "self",
              operator: "gte",
              value: 2,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "return-don", player: "self", count: 2 },
                  {
                    kind: "grant-keyword",
                    binding: SOURCE_BINDING,
                    keyword: "Banish",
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
      "P-008",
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
                    maxCost: 2,
                    canRest: true,
                  },
                  bind: "p008-rest",
                  min: 1,
                  max: 1,
                  effect: { kind: "rest", binding: "p008-rest" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "P-011",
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
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    noBaseEffect: true,
                  },
                  bind: "p011-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "p011-buff",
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
      "P-013",
      {
        oncePerTurn: false,
        program: { effect: buryCost(powerDebuff(3_000, "p013-debuff")) },
      },
    ],
    [
      "P-033",
      {
        oncePerTurn: false,
        program: {
          effect: buryCost({ kind: "draw", player: "self", count: 1 }),
        },
      },
    ],
    [
      "P-062",
      {
        oncePerTurn: true,
        requires: { lifeCards: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 4,
                  canRest: true,
                },
                bind: "p062-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "p062-rest" },
              },
              {
                kind: "modify-power",
                binding: SOURCE_BINDING,
                amount: 1_000,
                expiresAfterTurns: 0,
              },
              {
                kind: "select",
                selector: { player: "self", zone: "life", position: "top" },
                bind: "p062-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "p062-life",
                  to: { player: "self", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "P-068",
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
                sortFiveDeep("p068-sort").effect,
              ],
            },
          },
        },
      },
    ],
    [
      "P-069",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "P-076",
      {
        oncePerTurn: true,
        requires: { handCardsMatching: { match: { type: "Navy" }, count: 1 } },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand", type: "Navy" },
              "p076-cost",
              1,
              costDebuff(1, "p076-debuff"),
            ),
          },
        },
      },
    ],
    [
      "P-081",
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
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "self",
                    selector: {
                      zone: "board",
                      category: "character",
                      color: "Blue",
                      type: "Cross Guild",
                    },
                    operator: "gte",
                    value: 3,
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "hand",
                      category: "character",
                      type: "Cross Guild",
                      minCost: 5,
                      maxCost: 5,
                    },
                    bind: "p081-play",
                    min: 0,
                    max: 1,
                    effect: { kind: "play", binding: "p081-play" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "P-091",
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
                    type: "Neptunian",
                  },
                  bind: "p091-rush",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "p091-rush",
                    keyword: "Rush: Character",
                    expiresAfterTurns: 0,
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
    ["P-002", { cost: 1, program: handRefresh }],
    [
      "P-024",
      {
        cost: 2,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
            },
            bind: "p024-crew",
            count: "all",
            effect: {
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "p024-leader",
              count: 1,
              effect: {
                kind: "modify-power",
                binding: "p024-leader",
                amount: 1_000,
                expiresAfterTurns: 0,
                perCards: { binding: "p024-crew", each: 1 },
              },
            },
          },
        },
      },
    ],
    ["P-057", { cost: 3, program: utaRestLock }],
    ["P-058", { cost: 2, program: utaRefreshAtEndOfTurn }],
    [
      "P-060",
      {
        cost: 2,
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
              bind: "p060-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: "p060-cost" },
                  {
                    kind: "rest-opponent-cards",
                    player: "opponent",
                    count: 2,
                    donOnly: true,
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
