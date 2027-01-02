import {
  SOURCE_BINDING,
  type MechanicEffect,
  restableCards,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  donMinus,
  paidToHand,
  payFromHand,
  trashForBattlePower,
} from "./shared.js";
import { sourceAtFivePower, topDeckToLife } from "./op14-shared.js";

const debuffOneOpponentCharacter = (
  amount: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "opponent", zone: "board", category: "character" },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount,
    expiresAfterTurns: 0,
  },
});

// CounterEventProgram.power is unconditional upfront; conditional buffs must use battle-power (programBattlePower walks if branches).
const conditionalCounterPower = (amount: number): MechanicEffect => ({
  kind: "battle-power",
  player: "self",
  amount,
});

export const op14BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "OP14-018",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "either",
              selector: {
                zone: "board",
                category: "character",
                minCurrentPower: 8000,
              },
              operator: "gte",
              value: 1,
            },
            then: conditionalCounterPower(4000),
          },
        },
      },
    ],
    [
      "OP14-036",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: restableCards("self"),
              bind: "op14-surpass-counter",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: "op14-surpass-counter" },
                  conditionalCounterPower(4000),
                ],
              },
            },
          },
        },
      },
    ],
    ["OP14-037", { cost: 1, power: 3000, target: { isLeader: true } }],
    ["OP14-038", { cost: 1, power: 3000, target: { isLeader: true } }],
    [
      "OP14-058",
      {
        cost: 2,
        power: 3000,
        target: { isLeader: true },
        program: { effect: { kind: "draw", player: "self", count: 1 } },
      },
    ],
    ["OP14-076", { cost: 1, power: 3000, target: { isLeader: true } }],
    [
      "OP14-077",
      {
        cost: 2,
        power: 4000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: {
                zone: "board",
                category: "character",
                minCurrentPower: 6000,
              },
              operator: "gte",
              value: 1,
            },
            then: { kind: "add-don", player: "self", count: 1, rested: true },
          },
        },
      },
    ],
    [
      "OP14-078",
      {
        cost: 2,
        power: 0,
        program: {
          effect: donMinus(1, {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Donquixote Pirates",
            },
            then: {
              kind: "sequence",
              effects: [
                conditionalCounterPower(2000),
                {
                  kind: "bind-battle-target",
                  player: "self",
                  bind: "op14-bullet-target",
                  effect: {
                    kind: "modify-power",
                    binding: "op14-bullet-target",
                    amount: 2000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          }),
        },
      },
    ],
    [
      "OP14-096",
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
              value: 10,
            },
            then: conditionalCounterPower(4000),
          },
        },
      },
    ],
    ["OP14-098", { cost: 1, power: 3000, target: { isLeader: true } }],
    [
      "OP14-116",
      {
        cost: 4,
        power: 2000,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              maxCost: 4,
              anyOf: [{ type: "Amazon Lily" }, { type: "Kuja Pirates" }],
            },
            bind: "op14-salamander-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op14-salamander-play" },
          },
        },
      },
    ],
    [
      "OP14-117",
      { cost: 1, power: 3000, target: { type: "Thriller Bark Pirates" } },
    ],
    [
      "OP14-118",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 2,
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                rested: false,
              },
              bind: "op14-frighten",
              min: 0,
              max: 1,
              effect: {
                kind: "restrict",
                binding: "op14-frighten",
                restriction: "cannot-attack",
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      // "1 Character" is unqualified on OP14-009, so either player's Character is intentionally a legal swap target.
      "OP14-009",
      {
        oncePerTurn: true,
        requires: { handCards: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op14-law009-cost",
              2,
              {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "op14-law009-leader",
                count: "all",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op14-law009-body",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "swap-base-power",
                    first: "op14-law009-leader",
                    second: "op14-law009-body",
                    scope: "battle",
                  },
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP14-060",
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
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    includeLeader: true,
                    excludeAttackTarget: true,
                    anyOf: [
                      { type: "Donquixote Pirates" },
                      { category: "leader" },
                    ],
                  },
                  bind: "op14-doffy-redirect",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "redirect-attack",
                    binding: "op14-doffy-redirect",
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP14-119",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: trashForBattlePower(2000, "op14-mihawk119-cost"),
      },
    ],
  ],
  whenAttacking: [
    [
      "OP14-002",
      {
        effect: {
          kind: "if",
          condition: sourceAtFivePower,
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
                  maxPower: 3000,
                },
                bind: "op14-urouge-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op14-urouge-ko" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP14-006",
      {
        effect: {
          kind: "if",
          condition: sourceAtFivePower,
          then: debuffOneOpponentCharacter(-2000, "op14-shachi-debuff"),
        },
      },
    ],
    [
      "OP14-012",
      {
        effect: {
          kind: "if",
          condition: sourceAtFivePower,
          then: { kind: "give-rested-don", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP14-013",
      { effect: debuffOneOpponentCharacter(-1000, "op14-luffy013-debuff") },
    ],
    [
      "OP14-016",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 1,
          },
          then: debuffOneOpponentCharacter(-2000, "op14-drake-debuff"),
        },
      },
    ],
    [
      "OP14-080",
      {
        oncePerTurn: false,
        requires: { handCards: 3 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op14-moria-attack-cost",
              3,
              topDeckToLife,
            ),
          },
        },
      },
    ],
  ],
  whenRested: [
    [
      "OP14-021",
      {
        yourTurnOnly: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "top" },
              bind: "op14-issho-life",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op14-issho-life",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("op14-issho-life", [
                    {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: ["board", "stage"],
                        rested: true,
                      },
                      bind: "op14-issho-lock",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "restrict",
                        binding: "op14-issho-lock",
                        restriction: "cannot-refresh",
                        expiresAfterTurns: 1,
                      },
                    },
                  ]),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP14-027",
      {
        yourTurnOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 7000,
              canRest: true,
            },
            bind: "op14-shanks-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op14-shanks-rest" },
          },
        },
      },
    ],
    [
      "OP14-028",
      {
        yourTurnOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 2,
            },
            bind: "op14-johnny-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op14-johnny-ko" },
          },
        },
      },
    ],
    [
      "OP14-032",
      {
        yourTurnOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 4,
              canRest: true,
            },
            bind: "op14-humandrill-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op14-humandrill-rest" },
          },
        },
      },
    ],
    [
      "OP14-035",
      {
        yourTurnOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 4,
            },
            bind: "op14-yosaku-lock",
            min: 0,
            max: 1,
            effect: {
              kind: "restrict",
              binding: "op14-yosaku-lock",
              restriction: "cannot-refresh",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "OP14-070",
      {
        yourTurnOnly: false,
        source: "opponent-character-effect",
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
                    kind: "update",
                    binding: SOURCE_BINDING,
                    rested: false,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP14-119",
      {
        yourTurnOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 9,
            },
            bind: "op14-mihawk119-lock",
            min: 0,
            max: 1,
            effect: {
              kind: "restrict",
              binding: "op14-mihawk119-lock",
              restriction: "cannot-rest",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
  ],
};
