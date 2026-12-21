import { SOURCE_BINDING } from "../mechanics.js";
import type { MechanicEffect, MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd } from "./shared.js";
import { bankDeckTopOnLife } from "./eb03-on-play.js";

export const shrinkOne = (amount: number, bind: string): MechanicEffect => ({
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
});

export const namiServantSearch: MechanicProgram = {
  effect: {
    kind: "if",
    condition: { kind: "leader-has-name", player: "self", name: "Nami" },
    then: lookAndAdd(4, "eb03-060-looked", { minCost: 2, maxCost: 8 }).effect,
  },
};

const trashSelf: MechanicEffect = {
  kind: "move",
  binding: SOURCE_BINDING,
  to: { player: "self", zone: "trash" },
};

export const eb03MainMechanics: SetMechanics = {
  activateMain: [
    [
      "EB03-001",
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
                shrinkOne(2_000, "eb03-vivi-shrink"),
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    lacksClause: "[When Attacking]",
                  },
                  bind: "eb03-vivi-rush",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "eb03-vivi-rush",
                    keyword: "Rush",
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
      "EB03-006",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Alabasta",
            },
            then: shrinkOne(1_000, "eb03-nami-shrink"),
          },
        },
      },
    ],
    [
      "EB03-008",
      {
        oncePerTurn: true,
        program: { effect: shrinkOne(1_000, "eb03-hibari-shrink") },
      },
    ],
    [
      "EB03-009",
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
                    noBaseEffect: true,
                  },
                  bind: "eb03-makino-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "eb03-makino-buff",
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
      "EB03-012",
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
                  match: {
                    category: "character",
                    maxCost: 3,
                    anyOf: [{ type: "Animal" }, { type: "SMILE" }],
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-013",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "source-played-this-turn" },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    rested: true,
                    maxCost: 5,
                  },
                  bind: "eb03-carrot-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "eb03-carrot-ko" },
                },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand", name: "Zou" },
                  bind: "eb03-carrot-stage",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "eb03-carrot-stage" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-014",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-attribute",
              player: "self",
              attribute: "Slash",
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 2,
                    target: "leader",
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB03-015",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, restedDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "give-rested-don",
                  player: "self",
                  count: 1,
                  anyOfTypes: ["Fish-Man", "Merfolk"],
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 2,
                    canRest: true,
                  },
                  bind: "eb03-camie-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "eb03-camie-rest" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-016",
      {
        oncePerTurn: false,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Land of Wano",
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  trashSelf,
                  {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 1,
                    target: "leader",
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB03-026",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "board", category: "character" },
            bind: "eb03-hancock-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb03-hancock-cost",
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
                {
                  kind: "attach-don",
                  player: "self",
                  from: "rested",
                  count: 1,
                  target: "leader",
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                  },
                  bind: "eb03-hancock-give",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 1,
                    target: { binding: "eb03-hancock-give" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Gate sits outside trashSelf so bareGateCondition withholds the offer on a full hand; trashing from board preserves hand count.
      "EB03-028",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 4,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  trashSelf,
                  { kind: "draw", player: "self", count: 2 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB03-052",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Shirahoshi",
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  trashSelf,
                  bankDeckTopOnLife("eb03-shirahoshi-bank"),
                  {
                    kind: "select",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      type: "Neptunian",
                    },
                    bind: "eb03-shirahoshi-buff",
                    count: "all",
                    effect: {
                      kind: "modify-power",
                      binding: "eb03-shirahoshi-buff",
                      amount: 1_000,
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
      // EB03-061 Q&A 1: both halves are "up to", so having no rested DON!! does not gate the activation or prevent resting the opponent's card.
      "EB03-061",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "activate-don", player: "self", count: 1 },
              {
                kind: "rest-opponent-cards",
                player: "opponent",
                count: 1,
                match: { category: "character", maxCost: 4 },
              },
            ],
          },
        },
      },
    ],
  ],
  eventMain: [
    ["EB03-060", { cost: 1, program: namiServantSearch }],
    [
      "EB03-029",
      {
        cost: 1,
        restDon: 4,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Boa Hancock",
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                maxCost: 6,
                anyOf: [{ type: "Amazon Lily" }, { type: "Kuja Pirates" }],
              },
              bind: "eb03-hancock-event-body",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb03-hancock-event-body" },
            },
          },
        },
      },
    ],
    [
      // EB03-038 Q&A 1: every-character-matches is vacuously true on an empty board, so the character count guard rules out zero Characters.
      "EB03-038",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "field-don-versus", player: "self", operator: "lte" },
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
                  selector: { zone: "board", typeIncluding: "GERMA" },
                },
              ],
            },
            then: { kind: "add-don", player: "self", count: 2, rested: true },
          },
        },
      },
    ],
    [
      "EB03-049",
      {
        cost: 1,
        restDon: 7,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Perona",
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: ["hand", "trash"],
                    category: "character",
                    type: "Thriller Bark Pirates",
                    maxCost: 6,
                  },
                  bind: "eb03-perona-event-big",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "eb03-perona-event-big" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: ["hand", "trash"],
                    category: "character",
                    type: "Thriller Bark Pirates",
                    maxCost: 4,
                  },
                  bind: "eb03-perona-event-small",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "eb03-perona-event-small" },
                },
              ],
            },
          },
        },
      },
    ],
  ],
};
