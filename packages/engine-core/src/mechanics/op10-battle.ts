import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { opponentDiscardsAtFive } from "./op10-shared.js";
import { lookAndAdd } from "./shared.js";

const returnOwnBodyFor = (
  type: string,
  minCost: number,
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
      type,
      minCost,
    },
    bind,
    min: 1,
    max: 1,
    effect: {
      kind: "sequence",
      effects: [
        { kind: "move", binding: bind, to: { player: "owner", zone: "hand" } },
        effect,
      ],
    },
  },
});

export const op10BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "OP10-002",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 2,
            },
            then: returnOwnBodyFor(
              "Punk Hazard",
              2,
              "op10-caesar-leader-cost",
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCurrentPower: 4_000,
                },
                bind: "op10-caesar-leader-ko",
                min: 0,
                max: 1,
                effect: {
                  kind: "knock-out",
                  binding: "op10-caesar-leader-ko",
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP10-010",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              minCurrentPower: 6_000,
            },
            operator: "lte",
            value: 1,
          },
          then: {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP10-045",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op10-cavendish-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op10-cavendish-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-047",
      {
        oncePerTurn: false,
        program: {
          effect: returnOwnBodyFor("Revolutionary Army", 3, "op10-koala-cost", {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 3_000,
            expiresAfterTurns: 0,
          }),
        },
      },
    ],
    [
      "OP10-051",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 1,
            },
            then: lookAndAdd(3, "op10-hack-look", {
              type: "Revolutionary Army",
              category: "character",
            }).effect,
          },
        },
      },
    ],
    [
      "OP10-069",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 1,
            },
            then: {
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
                    // Bandai ruling OP10-069 Q&A 1: re-check [DON!! x1] after returning DON!!, because returning the sole given DON!! leaves none to K.O. with.
                    {
                      kind: "if",
                      condition: {
                        kind: "source-attached-don",
                        operator: "gte",
                        value: 1,
                      },
                      then: {
                        kind: "choose",
                        selector: {
                          player: "opponent",
                          zone: "board",
                          category: "character",
                          maxCost: 1,
                        },
                        bind: "op10-fighting-fish-ko",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "knock-out",
                          binding: "op10-fighting-fish-ko",
                        },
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
      "OP10-100",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                canRest: true,
                maxCostFromZoneCount: { player: "either", zone: "life" },
              },
              bind: "op10-inazuma-rest",
              min: 0,
              max: 1,
              effect: { kind: "rest", binding: "op10-inazuma-rest" },
            },
          },
        },
      },
    ],
    [
      "OP10-118",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "trash" },
              bind: "op10-luffy-cost",
              min: 3,
              max: 3,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op10-luffy-cost",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  opponentDiscardsAtFive("op10-luffy-discard"),
                ],
              },
            },
          },
        },
      },
    ],
  ],
  onBlock: [
    [
      "OP10-077",
      {
        oncePerTurn: false,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 2 },
                { kind: "add-don", player: "self", count: 1, rested: false },
              ],
            },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP10-066",
      {
        oncePerTurn: true,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 2 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 4,
                    canRest: true,
                  },
                  bind: "op10-giolla-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "op10-giolla-rest" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-071",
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
                { kind: "add-don", player: "self", count: 1, rested: false },
              ],
            },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "OP10-018",
      {
        cost: 2,
        power: 3_000,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              includeLeader: true,
            },
            bind: "op10-igloo-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op10-igloo-debuff",
              amount: -2_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    ["OP10-019", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP10-040",
      {
        cost: 5,
        power: 0,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 7,
            },
            bind: "op10-weak-counter-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op10-weak-counter-ko" },
          },
        },
      },
    ],
    [
      "OP10-078",
      {
        cost: 1,
        power: 0,
        program: lookAndAdd(3, "op10-forgive-counter-look", {
          type: "Donquixote Pirates",
          excludeName: "I Do Not Forgive Those Who Laugh at My Family!!!",
        }),
      },
    ],
    [
      "OP10-080",
      {
        cost: 3,
        power: 4_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "field-don",
                  player: "self",
                  operator: "gte",
                  value: 7,
                },
                {
                  kind: "zone-count",
                  player: "self",
                  zone: "hand",
                  operator: "lte",
                  value: 5,
                },
              ],
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP10-115",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "eq",
              value: 0,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP10-117",
      {
        cost: 1,
        power: 3_000,
        powerWhen: {
          kind: "zone-count",
          player: "self",
          zone: "life",
          operator: "lte",
          value: 1,
        },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                rested: true,
                maxCost: 5,
              },
              bind: "op10-room-active",
              min: 0,
              max: 1,
              effect: {
                kind: "update",
                binding: "op10-room-active",
                rested: false,
              },
            },
          },
        },
      },
    ],
  ],
};
