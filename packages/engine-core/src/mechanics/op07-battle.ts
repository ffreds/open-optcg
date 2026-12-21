import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lifeToHandCost, trashForBattlePower } from "./shared.js";
import { costDebuff, deckTopToLife, koCostAtMost } from "./op08-shared.js";
import {
  addDonRested,
  blazeSlice,
  cpCard,
  donBehind,
  lifeAtMost,
  restCostAtMost,
  trashAtLeastTen,
} from "./op07-shared.js";

const threeOwnCharacters = {
  kind: "selector-count",
  player: "self",
  selector: { zone: "board", category: "character" },
  operator: "gte",
  value: 3,
} as const;

export const op07BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "OP07-018",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Revolutionary Army",
            },
            bind: "op07-keepout-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op07-keepout-buff",
              amount: 2_000,
              // Counted from the controller's turn: their next one, end of.
              expiresAfterTurns: 2,
            },
          },
        },
      },
    ],
    [
      "OP07-035",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "if",
            condition: threeOwnCharacters,
            then: { kind: "battle-power", player: "self", amount: 1_000 },
          },
        },
      },
    ],
    [
      "OP07-055",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "board", category: "character" },
            bind: "op07-snake-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op07-snake-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "OP07-075",
      {
        cost: 1,
        donMinus: 1,
        power: 0,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "opponent", zone: [], includeLeader: true },
                bind: "op07-beam-leader",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op07-beam-leader",
                  amount: -2_000,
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
                bind: "op07-beam-character",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op07-beam-character",
                  amount: -2_000,
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-076",
      {
        cost: 2,
        donMinus: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              canRest: true,
            },
            bind: "op07-sword-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op07-sword-rest" },
          },
        },
      },
    ],
    [
      "OP07-094",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "if",
            condition: trashAtLeastTen,
            then: {
              kind: "choose",
              selector: {
                ...cpCard,
                player: "self",
                zone: "board",
                category: "character",
              },
              bind: "op07-shave-bounce",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op07-shave-bounce",
                to: { player: "owner", zone: "hand" },
              },
            },
          },
        },
      },
    ],
    [
      "OP07-095",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "if",
            condition: trashAtLeastTen,
            then: { kind: "battle-power", player: "self", amount: 2_000 },
          },
        },
      },
    ],
    ["OP07-115", { cost: 1, power: 3_000, powerWhen: lifeAtMost(2) }],
    ["OP07-116", { cost: 1, power: 0, program: blazeSlice }],
  ],
  whenAttacking: [
    [
      "OP07-011",
      {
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
              maxCurrentPower: 2_000,
            },
            bind: "op07-bluejam-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op07-bluejam-ko" },
          },
        },
      },
    ],
    [
      "OP07-034",
      {
        effect: {
          kind: "if",
          condition: threeOwnCharacters,
          then: {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP07-039",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "look-at",
                player: "self",
                count: 3,
                bind: "op07-weevil-look",
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op07-weevil-look",
                },
                bind: "op07-weevil-place",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "op07-weevil-place",
                  to: { player: "self", zone: "deck", position: "top" },
                  alternate: {
                    player: "self",
                    zone: "deck",
                    position: "bottom",
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-059",
      {
        oncePerTurn: false,
        requires: { fieldDon: 3 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 3 },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "self",
                    selector: {
                      zone: "board",
                      category: "character",
                      type: "Foxy Pirates",
                    },
                    operator: "gte",
                    value: 3,
                  },
                  then: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "select",
                        selector: {
                          player: "opponent",
                          zone: [],
                          includeLeader: true,
                          rested: true,
                        },
                        bind: "op07-foxy-leader",
                        count: "all",
                        effect: {
                          kind: "restrict",
                          binding: "op07-foxy-leader",
                          restriction: "cannot-refresh",
                          expiresAfterTurns: 1,
                        },
                      },
                      {
                        kind: "choose",
                        selector: {
                          player: "opponent",
                          zone: "board",
                          category: "character",
                          rested: true,
                        },
                        bind: "op07-foxy-character",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "restrict",
                          binding: "op07-foxy-character",
                          restriction: "cannot-refresh",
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
    [
      "OP07-068",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "source-attached-don", operator: "gte", value: 1 },
              donBehind,
            ],
          },
          then: addDonRested,
        },
      },
    ],
    [
      "OP07-079",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "trash-top", player: "self", count: 2 },
              costDebuff(1, "op07-lucci-leader-debuff"),
            ],
          },
        },
      },
    ],
    [
      "OP07-091",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 2,
              },
              bind: "op07-luffy-trash",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op07-luffy-trash",
                to: { player: "owner", zone: "trash" },
              },
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                minCost: 4,
              },
              bind: "op07-luffy-bury",
              min: 0,
              max: 50,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "order-to-bottom",
                    binding: "op07-luffy-bury",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  {
                    kind: "modify-power",
                    binding: SOURCE_BINDING,
                    amount: 1_000,
                    expiresAfterTurns: 0,
                    perCards: { binding: "op07-luffy-bury", each: 3 },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
    [
      "OP07-106",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "source-attached-don", operator: "gte", value: 1 },
              lifeAtMost(1),
            ],
          },
          then: koCostAtMost(3, "op07-fuza-ko"),
        },
      },
    ],
    [
      "OP07-112",
      {
        oncePerTurn: true,
        requires: {
          lifeCardsMatching: { match: { position: "edge" }, count: 1 },
        },
        program: lifeToHandCost({
          kind: "sequence",
          effects: [
            restCostAtMost(4, "op07-lucy-rest"),
            {
              kind: "if",
              condition: lifeAtMost(1),
              then: deckTopToLife("op07-lucy-refill"),
            },
          ],
        }),
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP07-010",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: trashForBattlePower(2_000, "op07-baccarat-cost"),
      },
    ],
    [
      "OP07-019",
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
                    player: "opponent",
                    zone: "board",
                    includeLeader: true,
                    canRest: true,
                  },
                  bind: "op07-bonney-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "op07-bonney-rest" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-024",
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
                    type: "Fish-Man",
                    maxCost: 5,
                  },
                  bind: "op07-koala-grant",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "grant-keyword",
                    binding: "op07-koala-grant",
                    keyword: "Blocker",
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
};
