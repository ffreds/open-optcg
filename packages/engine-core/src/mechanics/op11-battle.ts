import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { grantAttackActive } from "./op11-shared.js";
import { donMinus, guessDeckTopCost, payFromHand } from "./shared.js";

const ownLeaderOrCharacterBuff = (
  amount: number,
  bind: string,
  expiresAfterTurns = 0,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "board", includeLeader: true },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount,
    expiresAfterTurns,
  },
});

const bigBodyRider = (bind: string): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "selector-count",
    player: "opponent",
    selector: {
      zone: "board",
      category: "character",
      minCurrentPower: 6_000,
    },
    operator: "gte",
    value: 1,
  },
  then: ownLeaderOrCharacterBuff(1_000, bind),
});

export const op11BattleMechanics: SetMechanics = {
  whenAttacking: [
    [
      "OP11-006",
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
                attribute: "Special",
              },
              bind: "op11-zephyr-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op11-zephyr-debuff",
                amount: -5_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP11-010",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "sequence",
            effects: [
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
                  type: "Navy",
                },
                bind: "op11-hibari-leader",
                min: 0,
                max: 1,
                effect: {
                  kind: "grant-attack-active",
                  binding: "op11-hibari-leader",
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP11-013",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 2_000,
            },
            bind: "op11-grus-lock",
            count: "all",
            effect: {
              kind: "restrict",
              binding: "op11-grus-lock",
              restriction: "cannot-block",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP11-050",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand", type: "Firetank Pirates" },
              "op11-gotti-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "either",
                  zone: "board",
                  category: "character",
                  maxCost: 1,
                },
                bind: "op11-gotti-target",
                min: 0,
                max: 1,
                effect: {
                  kind: "choice",
                  branches: [
                    {
                      id: "hand",
                      label: "Bounce it to hand",
                      effect: {
                        kind: "move",
                        binding: "op11-gotti-target",
                        to: { player: "owner", zone: "hand" },
                      },
                    },
                    {
                      id: "deck",
                      label: "Bottom-deck it",
                      effect: {
                        kind: "move",
                        binding: "op11-gotti-target",
                        to: {
                          player: "owner",
                          zone: "deck",
                          position: "bottom",
                        },
                      },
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
      "OP11-084",
      {
        oncePerTurn: false,
        program: {
          effect: grantAttackActive("op11-kuzan-target", {
            type: "Navy",
            includeLeader: true,
          }),
        },
      },
    ],
    [
      "OP11-118",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op11-luffy-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  {
                    kind: "choose",
                    selector: {
                      player: "either",
                      zone: "board",
                      category: "character",
                      maxCost: 4,
                    },
                    bind: "op11-luffy-bounce",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op11-luffy-bounce",
                      to: { player: "owner", zone: "hand" },
                    },
                  },
                  { kind: "give-rested-don", player: "self", count: 1 },
                ],
              },
            ),
          },
        },
      },
    ],
    [
      "OP11-119",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "trash" },
              bind: "op11-koby-cost",
              min: 2,
              max: 2,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op11-koby-cost",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  ownLeaderOrCharacterBuff(1_000, "op11-koby-buff", 1),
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
      "OP11-025",
      {
        oncePerTurn: true,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                { kind: "battle-power", player: "self", amount: 1_000 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-043",
      {
        oncePerTurn: true,
        requires: {
          everyCharacterMatches: { zone: "board", typeIncluding: "GERMA" },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "battle-power", player: "self", amount: 1_000 },
                { kind: "trash-top", player: "self", count: 2 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-049",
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
                  kind: "battle-power",
                  player: "self",
                  amount: 1_000,
                  target: { isLeader: true },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-073",
      {
        oncePerTurn: true,
        requires: { fieldDon: 5 },
        program: {
          effect: donMinus(
            5,
            guessDeckTopCost({
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "op11-linlin-leader",
              count: "all",
              effect: {
                kind: "modify-power",
                binding: "op11-linlin-leader",
                amount: 2_000,
                expiresAfterTurns: 0,
              },
            }),
          ),
        },
      },
    ],
    [
      "OP11-088",
      {
        oncePerTurn: true,
        requires: {
          battleAttacker: { filter: { isLeader: false }, attribute: "Slash" },
        },
        program: {
          effect: {
            kind: "optional",
            effect: { kind: "battle-power", player: "self", amount: 5_000 },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "OP11-019",
      {
        cost: 2,
        power: 2_000,
        program: { effect: bigBodyRider("op11-glorp-rider") },
      },
    ],
    [
      "OP11-020",
      {
        cost: 2,
        power: 2_000,
        program: { effect: bigBodyRider("op11-calibur-rider") },
      },
    ],
    ["OP11-038", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP11-039",
      {
        cost: 1,
        power: 3_000,
        target: { anyOfTypes: ["Fish-Man", "Merfolk"] },
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 3,
              canRest: true,
            },
            bind: "op11-vagabond-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op11-vagabond-rest" },
          },
        },
      },
    ],
    [
      "OP11-059",
      {
        cost: 1,
        power: 2_000,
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
            then: { kind: "battle-power", player: "self", amount: 2_000 },
          },
        },
      },
    ],
    ["OP11-080", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP11-097",
      {
        cost: 1,
        power: 1_000,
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
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                color: "Black",
                maxCost: 3,
              },
              bind: "op11-edge-recur",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op11-edge-recur",
                to: { player: "self", zone: "hand" },
              },
            },
          },
        },
      },
    ],
    ["OP11-114", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP11-115",
      {
        cost: 1,
        power: 4_000,
        powerWhen: {
          kind: "leader-has-name",
          player: "self",
          name: "Shirahoshi",
        },
      },
    ],
  ],
};
