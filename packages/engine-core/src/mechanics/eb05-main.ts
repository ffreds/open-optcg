import { type MechanicEffect, SOURCE_BINDING } from "../mechanics.js";
import { deckTopToLife } from "./eb05-shared.js";
import { type SetMechanics } from "./registry.js";
import { drawAndDiscard, lifeToHandCost, payFromHand } from "./shared.js";
import {
  anyCharacterPower,
  revealFromHand,
  shirahoshiLeaderActive,
} from "./eb05-shared.js";

export const koThrillerBarkFor = (
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "board",
      category: "character",
      type: "Thriller Bark Pirates",
    },
    bind,
    min: 1,
    max: 1,
    effect: {
      kind: "sequence",
      effects: [{ kind: "knock-out", binding: bind }, effect],
    },
  },
});

export const eb05MainMechanics: SetMechanics = {
  eventMain: [
    [
      "EB05-008",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "hand", category: "event", color: "Red" },
              operator: "gte",
              value: 2,
            },
            then: {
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
                  kind: "sequence",
                  effects: [
                    {
                      kind: "attach-don",
                      player: "self",
                      from: "active",
                      count: 1,
                      target: "leader",
                    },
                    revealFromHand(
                      { category: "event", color: "Red" },
                      2,
                      "eb05-008-reveal",
                      {
                        kind: "choose",
                        selector: {
                          player: "opponent",
                          zone: "board",
                          category: "character",
                          rested: true,
                        },
                        bind: "eb05-008-debuff",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "modify-power",
                          binding: "eb05-008-debuff",
                          amount: -7000,
                          expiresAfterTurns: 0,
                        },
                      },
                    ),
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "EB05-009",
      {
        cost: 1,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              maxPower: 4000,
            },
            bind: "eb05-009-team",
            count: "all",
            effect: {
              kind: "modify-power",
              binding: "eb05-009-team",
              amount: 1000,
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "EB05-020",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: shirahoshiLeaderActive,
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "select",
                selector: { ...shirahoshiLeaderActive, player: "self" },
                bind: "eb05-020-leader",
                count: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest", binding: "eb05-020-leader" },
                    { kind: "draw", player: "self", count: 2 },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "EB05-029",
      {
        cost: 5,
        trashFromHand: 1,
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb05-029-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 6,
                },
                bind: "eb05-029-bounce",
                min: 0,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "negate",
                      binding: "eb05-029-bounce",
                      expiresAfterTurns: 0,
                    },
                    {
                      kind: "move",
                      binding: "eb05-029-bounce",
                      to: { player: "owner", zone: "hand" },
                    },
                  ],
                },
              },
            ),
          },
        },
      },
    ],
    [
      "EB05-030",
      {
        cost: 2,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Nami",
            },
            then: {
              kind: "choose",
              selector: {
                player: "either",
                zone: "board",
                category: "character",
                maxCost: 5,
              },
              bind: "eb05-030-bounce",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb05-030-bounce",
                to: { player: "owner", zone: "hand" },
              },
            },
          },
        },
      },
    ],
    [
      "EB05-039",
      {
        cost: 1,
        donMinus: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "The Vinsmoke Family",
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "eb05-039-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "eb05-039-debuff",
                amount: -4_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "EB05-040",
      {
        cost: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Donquixote Pirates",
                },
                {
                  kind: "active-don",
                  player: "self",
                  operator: "gte",
                  value: 1,
                },
              ],
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "return-don",
                    player: "self",
                    count: 1,
                    from: "active",
                  },
                  drawAndDiscard(3, 1, "eb05-040-trash"),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB05-048",
      {
        cost: 1,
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
                  player: "self",
                  zone: "board",
                  category: "character",
                  typeIncluding: "Baroque Works",
                },
                bind: "eb05-048-ko",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest-don", player: "self", count: 1 },
                    { kind: "knock-out", binding: "eb05-048-ko" },
                    {
                      kind: "select",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        maxCost: 0,
                      },
                      bind: "eb05-048-no-block",
                      count: "all",
                      effect: {
                        kind: "restrict",
                        binding: "eb05-048-no-block",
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
      },
    ],
    [
      "EB05-049",
      {
        cost: 1,
        program: {
          effect: koThrillerBarkFor("eb05-049-main-cost", {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "eb05-049-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-cost",
              binding: "eb05-049-debuff",
              amount: -3,
              expiresAfterTurns: 0,
            },
          }),
        },
      },
    ],
    [
      "EB05-059",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Big Mom Pirates",
                  minPower: 4_000,
                  maxPower: 4_000,
                },
                bind: "eb05-059-protected",
                count: "all",
                effect: {
                  kind: "restrict",
                  binding: "eb05-059-protected",
                  restriction: "battle-ko-immune",
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB05-060",
      {
        cost: 1,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                type: "Egghead",
                minCost: 5,
              },
              bind: "eb05-060-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "eb05-060-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  deckTopToLife("eb05-060-life"),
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
      "EB05-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              includeLeader: true,
              minCurrentPower: 6000,
            },
            bind: "eb05-001-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "eb05-001-debuff",
              amount: -1000,
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "EB05-005",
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
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "eb05-005-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "eb05-005-debuff",
                    amount: -2000,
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
      // Life is paid before mode choice (EB05-006 ruling 2); neither mode restricts side, so both target "either" (EB05-006 ruling 1).
      "EB05-006",
      {
        oncePerTurn: true,
        requires: { lifeCards: 1 },
        program: lifeToHandCost(
          {
            kind: "choice",
            branches: [
              {
                id: "plus-3000",
                label: "+3000 to a Character this turn",
                effect: anyCharacterPower("eb05-006-plus", 3000),
              },
              {
                id: "minus-4000",
                label: "−4000 to a Character this turn",
                effect: anyCharacterPower("eb05-006-minus", -4000),
              },
            ],
          },
          "top",
        ),
      },
    ],
    [
      "EB05-010",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              attribute: "Wisdom",
              maxCurrentPower: 6000,
            },
            bind: "eb05-010-active",
            min: 0,
            max: 1,
            effect: {
              kind: "update",
              binding: "eb05-010-active",
              rested: false,
            },
          },
        },
      },
    ],
    [
      "EB05-014",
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
                    maxCurrentPower: 6000,
                  },
                  bind: "eb05-014-rush",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "eb05-014-rush",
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
      "EB05-031",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: {
                zone: "board",
                category: "character",
                minPower: 8_000,
              },
              operator: "gte",
              value: 1,
            },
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
                  { kind: "add-don", player: "self", count: 4, rested: false },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB05-057",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            anyOfAttributes: ["Special", "Wisdom"],
          },
        },
      },
    ],
  ],
};
