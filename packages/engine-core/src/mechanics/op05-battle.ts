import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, payFromHand, trashForBattlePower } from "./shared.js";
import {
  costDebuff,
  koCostAtMost,
  playFromHand,
  powerDebuff,
} from "./op08-shared.js";
import { buryCostAtMost, lifeAtMost, restCostAtMost } from "./op07-shared.js";
import {
  bounceEitherCostAtMost,
  debuffLeaderOrCharacter,
  donBehindStrict,
  eightFieldDon,
  koPowerAtMost,
  koRestedCostAtMost,
  revolutionaryArmyBody,
  sourceAtLeast7000,
  sourceHasDon,
} from "./op05-shared.js";
import { lookAndAdd } from "./shared.js";

const amazonDilemma: MechanicEffect = {
  kind: "if",
  condition: {
    kind: "zone-count",
    player: "opponent",
    zone: "life",
    operator: "gte",
    value: 1,
  },
  then: {
    kind: "choice",
    chooser: "opponent",
    branches: [
      {
        id: "trash-life",
        label: "Trash the top card of your Life",
        effect: {
          kind: "select",
          selector: { player: "opponent", zone: "life", position: "top" },
          bind: "op05-amazon-life",
          count: 1,
          effect: {
            kind: "move",
            binding: "op05-amazon-life",
            to: { player: "opponent", zone: "trash" },
          },
        },
      },
      {
        id: "take-debuff",
        label: "Keep the Life card and let Amazon give −2000 power",
        effect: debuffLeaderOrCharacter(2_000, "op05-amazon-debuff"),
      },
    ],
  },
  else: debuffLeaderOrCharacter(2_000, "op05-amazon-debuff"),
};

export const op05BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "OP05-018",
      {
        cost: 3,
        power: 3_000,
        program: {
          effect: playFromHand(revolutionaryArmyBody, "op05-hormone-play"),
        },
      },
    ],
    [
      // Keep power boost inside the paid branch so declining the hand trash grants no power.
      "OP05-037",
      {
        cost: 0,
        trashFromHand: 1,
        power: 0,
        program: trashForBattlePower(3000, "op05-justice-cost"),
      },
    ],
    [
      "OP05-038",
      {
        cost: 2,
        power: 4_000,
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op05-charlestone-cost",
              1,
              { kind: "activate-don", player: "self", count: 3 },
            ),
          },
        },
      },
    ],
    [
      "OP05-039",
      {
        cost: 2,
        power: 4_000,
        program: { effect: koRestedCostAtMost(3, "op05-meteora-ko") },
      },
    ],
    [
      "OP05-095",
      {
        cost: 2,
        power: 4_000,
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
            then: koCostAtMost(4, "op05-dragon-claw-ko"),
          },
        },
      },
    ],
    [
      "OP05-114",
      {
        cost: 1,
        power: 2_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "opponent",
              zone: "life",
              operator: "lte",
              value: 2,
            },
            then: { kind: "battle-power", player: "self", amount: 2_000 },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "OP05-005",
      {
        effect: {
          kind: "if",
          condition: sourceAtLeast7000,
          then: debuffLeaderOrCharacter(1_000, "op05-karasu-attack-debuff"),
        },
      },
    ],
    [
      "OP05-014",
      {
        effect: {
          kind: "if",
          condition: sourceHasDon,
          then: powerDebuff(2_000, "op05-pell-debuff"),
        },
      },
    ],
    [
      "OP05-016",
      {
        effect: {
          kind: "if",
          condition: sourceAtLeast7000,
          then: { kind: "disable-blockers" },
        },
      },
    ],
    [
      "OP05-017",
      {
        effect: {
          kind: "if",
          condition: sourceAtLeast7000,
          then: koPowerAtMost(3_000, "op05-lindbergh-ko"),
        },
      },
    ],
    [
      "OP05-023",
      {
        effect: {
          kind: "if",
          condition: sourceHasDon,
          then: koRestedCostAtMost(3, "op05-vergo-ko"),
        },
      },
    ],
    [
      "OP05-026",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: sourceHasDon,
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  minCost: 3,
                  rested: false,
                  canRest: true,
                  excludeSource: true,
                },
                bind: "op05-sarquiss-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest", binding: "op05-sarquiss-cost" },
                    { kind: "update", binding: SOURCE_BINDING, rested: false },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP05-031",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "board", category: "character", rested: true },
              operator: "gte",
              value: 2,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                rested: true,
                minCost: 1,
                maxCost: 1,
              },
              bind: "op05-buffalo-stand",
              min: 0,
              max: 1,
              effect: {
                kind: "update",
                binding: "op05-buffalo-stand",
                rested: false,
              },
            },
          },
        },
      },
    ],
    ["OP05-041", { effect: costDebuff(1, "op05-sakazuki-debuff") }],
    [
      "OP05-048",
      {
        effect: {
          kind: "if",
          condition: sourceHasDon,
          then: buryCostAtMost(2, "op05-bastille-bury"),
        },
      },
    ],
    [
      "OP05-049",
      {
        effect: {
          kind: "if",
          condition: sourceHasDon,
          then: bounceEitherCostAtMost(3, "op05-haccha-bounce"),
        },
      },
    ],
    [
      // Keep as single all-of inside one if (not nested ifs) so the offer gate evaluates both conditions.
      "OP05-061",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [sourceHasDon, eightFieldDon],
          },
          then: restCostAtMost(4, "op05-usohachi-rest"),
        },
      },
    ],
    [
      "OP05-067",
      {
        effect: {
          kind: "if",
          condition: lifeAtMost(3),
          then: { kind: "add-don", player: "self", count: 1, rested: false },
        },
      },
    ],
    [
      "OP05-069",
      {
        effect: {
          kind: "if",
          condition: donBehindStrict,
          then: lookAndAdd(5, "op05-law-look", { type: "Heart Pirates" })
            .effect,
        },
      },
    ],
    [
      "OP05-071",
      {
        effect: {
          kind: "if",
          condition: donBehindStrict,
          then: powerDebuff(2_000, "op05-bepo-debuff"),
        },
      },
    ],
    [
      "OP05-080",
      {
        oncePerTurn: true,
        program: {
          effect: {
            // Outer gate keeps optional from firing when trash has <20 cards, which would waste Once Per Turn on nothing.
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "trash",
              operator: "gte",
              value: 20,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: { player: "self", zone: "trash" },
                bind: "op05-elizabello-cost",
                min: 20,
                max: 20,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op05-elizabello-cost",
                      to: { player: "self", zone: "deck", position: "bottom" },
                    },
                    { kind: "shuffle-deck", player: "self" },
                    {
                      kind: "grant-keyword",
                      binding: SOURCE_BINDING,
                      keyword: "Double Attack",
                      expiresAfterTurns: 0,
                    },
                    { kind: "battle-power", player: "self", amount: 10_000 },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      // Bandai OP05-087 rulings 1 & 2: K.O. is cost, so debuff applies only if chosen card reaches trash (not prevented or replaced).
      "OP05-087",
      {
        effect: {
          kind: "if",
          condition: sourceHasDon,
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                excludeSource: true,
              },
              bind: "op05-hakuba-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "knock-out", binding: "op05-hakuba-cost" },
                  {
                    kind: "if",
                    condition: {
                      kind: "selector-count",
                      player: "self",
                      selector: { zone: "trash", binding: "op05-hakuba-cost" },
                      operator: "gte",
                      value: 1,
                    },
                    then: costDebuff(5, "op05-hakuba-debuff"),
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP05-029",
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
                restCostAtMost(6, "op05-doflamingo-rest"),
              ],
            },
          },
        },
      },
    ],
    [
      "OP05-075",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(
            1,
            playFromHand(
              { category: "character", type: "Baroque Works", maxCost: 3 },
              "op05-mr1-play",
            ),
          ),
        },
      },
    ],
    [
      "OP05-099",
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
                amazonDilemma,
              ],
            },
          },
        },
      },
    ],
  ],
  onBlock: [
    [
      "OP05-036",
      {
        oncePerTurn: false,
        program: { effect: restCostAtMost(4, "op05-monet-rest") },
      },
    ],
    [
      // Bandai OP05-047 rulings 1 & 2: <=3 hand gate covers both draw and +1000, evaluated once on block (not re-checked in Counter Step).
      "OP05-047",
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
              value: 3,
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "draw", player: "self", count: 1 },
                { kind: "battle-power", player: "self", amount: 1_000 },
              ],
            },
          },
        },
      },
    ],
  ],
};
