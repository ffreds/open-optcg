import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { costDebuff, powerDebuff } from "./op08-shared.js";
import { paidToHand, payFromHand } from "./shared.js";
import { silenceBlockers } from "./promo-shared.js";

const withDon = (count: number, then: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: { kind: "source-attached-don", operator: "gte", value: count },
  then,
});

export const promoBattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "P-075",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "board", category: "character", minCost: 8 },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "p075-discard",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "p075-discard",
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
      "P-019",
      {
        oncePerTurn: false,
        program: {
          effect: withDon(1, {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 3_000,
            },
            bind: "p019-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "p019-ko" },
          }),
        },
      },
    ],
    ["P-026", { effect: costDebuff(3, "p026-debuff") }],
    [
      "P-035",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: withDon(1, {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "p035-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  minCost: 0,
                  maxCost: 0,
                },
                bind: "p035-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "p035-ko" },
              },
            ),
          }),
        },
      },
    ],
    [
      "P-036",
      {
        oncePerTurn: false,
        requires: { lifeCardsMatching: { match: {}, count: 1 } },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "p036-life",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "p036-life",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("p036-life", [
                    {
                      kind: "modify-power",
                      binding: SOURCE_BINDING,
                      amount: 1_000,
                      expiresAfterTurns: 0,
                    },
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: [],
                        includeLeader: true,
                      },
                      bind: "p036-leader",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "modify-power",
                        binding: "p036-leader",
                        amount: 1_000,
                        expiresAfterTurns: 0,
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
      "P-037",
      {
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
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "P-047",
      {
        oncePerTurn: false,
        program: {
          effect: withDon(1, {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 3,
            },
            then: { kind: "draw", player: "self", count: 1 },
          }),
        },
      },
    ],
    [
      "P-048",
      {
        oncePerTurn: false,
        program: {
          effect: withDon(1, {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "gte",
              value: 4,
            },
            then: {
              kind: "choose",
              selector: { player: "opponent", zone: "hand" },
              bind: "p048-bury",
              chooser: "opponent",
              min: 1,
              max: 1,
              effect: {
                kind: "order-to-bottom",
                binding: "p048-bury",
                to: { player: "opponent", zone: "deck", position: "bottom" },
              },
            },
          }),
        },
      },
    ],
    [
      "P-051",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "p051-fuel",
              min: 1,
              max: 10,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "p051-fuel",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "battle-power",
                    player: "self",
                    amount: 1_000,
                    perCard: "p051-fuel",
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "P-065",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "opponent",
            selector: {
              zone: "board",
              category: "character",
              minCost: 0,
              maxCost: 0,
            },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 2_000,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "P-083",
      {
        oncePerTurn: false,
        requires: {
          handCardsMatching: { match: { category: "character" }, count: 1 },
        },
        program: {
          effect: withDon(1, {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand", category: "character" },
              "p083-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  powerDebuff(1_000, "p083-debuff"),
                  { kind: "draw", player: "self", count: 1 },
                ],
              },
            ),
          }),
        },
      },
    ],
    [
      "P-092",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Navy",
          },
          then: {
            kind: "set-leader-base-power",
            player: "self",
            value: 7_000,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    ["P-097", { effect: silenceBlockers }],
    [
      "P-099",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "field-don",
              player: "self",
              operator: "gte",
              value: 10,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "return-don", player: "self", count: 10 },
                  { kind: "update", binding: SOURCE_BINDING, rested: false },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "P-100",
      {
        effect: {
          kind: "select",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
          },
          bind: "p100-negate",
          count: "all",
          effect: {
            kind: "negate",
            binding: "p100-negate",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "P-155",
      {
        oncePerTurn: false,
        requires: {
          handCardsMatching: { match: { hasTrigger: true }, count: 1 },
        },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand", hasTrigger: true },
              "p155-cost",
              1,
              powerDebuff(2_000, "p155-debuff"),
            ),
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "P-059",
      {
        cost: 2,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Uta",
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                },
                bind: "p059-return",
                min: 1,
                max: 10,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "p059-return",
                      to: { player: "owner", zone: "hand" },
                    },
                    {
                      kind: "battle-power",
                      player: "self",
                      amount: 2_000,
                      perCard: "p059-return",
                    },
                  ],
                },
              },
            },
          },
        },
      },
    ],
  ],
};
