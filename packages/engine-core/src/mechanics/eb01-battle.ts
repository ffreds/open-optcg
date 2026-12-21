import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd } from "./shared.js";
import {
  addActiveDon,
  baroqueWorksLeader,
  debuffOpponentCharacter,
  impelDownLeader,
  koCostAtMost,
} from "./eb01-shared.js";
import { brookCostThenKo, cavendishRamp } from "./eb01-on-play.js";

const bounceCostAtMost = (maxCost: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "either",
    zone: "board",
    category: "character",
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "owner", zone: "hand" },
  },
});

export const eb01BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "EB01-001",
      {
        oncePerTurn: false,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 1 },
                {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    category: "character",
                    type: "Land of Wano",
                    minCost: 5,
                  },
                  operator: "gte",
                  value: 1,
                },
              ],
            },
            then: {
              kind: "modify-power",
              binding: SOURCE_BINDING,
              amount: 1_000,
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "EB01-003",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 2,
          },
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
      "EB01-004",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: [],
              includeLeader: true,
              rested: false,
            },
            bind: "eb01-koza-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "eb01-koza-cost",
                  amount: -5_000,
                  expiresAfterTurns: 0,
                },
                debuffOpponentCharacter(3_000, "eb01-koza"),
              ],
            },
          },
        },
      },
    ],
    [
      "EB01-006",
      {
        oncePerTurn: false,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 2,
            },
            then: debuffOpponentCharacter(3_000, "eb01-chopper"),
          },
        },
      },
    ],
    ["EB01-012", { effect: cavendishRamp }],
    [
      "EB01-026",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 1 },
                {
                  kind: "zone-count",
                  player: "self",
                  zone: "hand",
                  operator: "lte",
                  value: 1,
                },
              ],
            },
            then: bounceCostAtMost(3, "eb01-bellett"),
          },
        },
      },
    ],
    ["EB01-046", { effect: brookCostThenKo }],
    [
      "EB01-061",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "eb01-bentham",
          min: 0,
          max: 1,
          effect: {
            kind: "copy-power",
            from: "eb01-bentham",
            to: SOURCE_BINDING,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "EB01-002",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb01-izo-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "eb01-izo-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "any-of",
                      conditions: [
                        {
                          kind: "leader-has-type",
                          player: "self",
                          type: "Land of Wano",
                        },
                        {
                          kind: "leader-has-type",
                          player: "self",
                          type: "Whitebeard Pirates",
                        },
                      ],
                    },
                    then: {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        includeLeader: true,
                      },
                      bind: "eb01-izo",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "modify-power",
                        binding: "eb01-izo",
                        amount: -2_000,
                        expiresAfterTurns: 0,
                      },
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
      "EB01-034",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "if",
            condition: baroqueWorksLeader,
            then: addActiveDon(1),
          }),
        },
      },
    ],
    [
      "EB01-037",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(1, koCostAtMost(2, "eb01-mr9")),
        },
      },
    ],
  ],
  counterEvent: [
    [
      "EB01-009",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "look-at", player: "self", count: 5, bind: "eb01-009" },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "eb01-009",
                  category: "character",
                  type: "Animal",
                  maxCost: 3,
                },
                bind: "eb01-009-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "eb01-009-play" },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "eb01-009",
                },
                bind: "eb01-009-rest",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "eb01-009-rest",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB01-010",
      {
        cost: 3,
        power: 0,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 6_000,
            },
            bind: "eb01-010",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "eb01-010" },
          },
        },
      },
    ],
    [
      "EB01-019",
      {
        cost: 2,
        power: 4_000,
        program: lookAndAdd(3, "eb01-019", {
          category: "character",
          type: "Donquixote Pirates",
        }),
      },
    ],
    [
      "EB01-028",
      {
        cost: 1,
        power: 2_000,
        powerWhen: impelDownLeader,
        program: {
          effect: {
            kind: "if",
            condition: impelDownLeader,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                rested: false,
              },
              chooser: "opponent",
              bind: "eb01-028",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb01-028",
                to: { player: "owner", zone: "hand" },
              },
            },
          },
        },
      },
    ],
    [
      // Per Q&A EB01-029#1, bottom-deck placement sits inside the cost>=4 gate; a cost<=3 revealed card stays face-down on top.
      "EB01-029",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "reveal-deck-top", player: "self" },
              {
                kind: "if",
                condition: {
                  kind: "deck-top-cost",
                  player: "self",
                  operator: "gte",
                  value: 4,
                },
                then: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "board",
                        category: "character",
                      },
                      bind: "eb01-029",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "eb01-029",
                        to: { player: "owner", zone: "hand" },
                      },
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "deck",
                        position: "top",
                      },
                      bind: "eb01-029-bottom",
                      count: "all",
                      effect: {
                        kind: "move",
                        binding: "eb01-029-bottom",
                        to: {
                          player: "self",
                          zone: "deck",
                          position: "bottom",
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
    [
      "EB01-038",
      {
        cost: 1,
        donMinus: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: baroqueWorksLeader,
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
              },
              bind: "eb01-038",
              min: 1,
              max: 1,
              effect: { kind: "redirect-attack", binding: "eb01-038" },
            },
          },
        },
      },
    ],
    [
      "EB01-050",
      {
        cost: 3,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "trash",
              operator: "gte",
              value: 30,
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: "deck", position: "top" },
              bind: "eb01-050",
              count: "all",
              effect: {
                kind: "move",
                binding: "eb01-050",
                to: { player: "self", zone: "life", position: "top" },
              },
            },
          },
        },
      },
    ],
  ],
};
