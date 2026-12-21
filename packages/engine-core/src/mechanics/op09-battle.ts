import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinusOrMore, lookAndAdd, payFromHand } from "./shared.js";
import { threeRestedCharacters, twoRestedCharacters } from "./op09-shared.js";

const debuffOneCharacter = (amount: number, bind: string): MechanicEffect => ({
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

const givenDon = (value: number) =>
  ({ kind: "source-attached-don", operator: "gte", value }) as const;

export const op09BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "OP09-039",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "leader-has-type", player: "self", type: "ODYSSEY" },
                twoRestedCharacters,
              ],
            },
            then: {
              kind: "choose",
              selector: { player: "self", zone: "board", includeLeader: true },
              bind: "op09-bazooka-buff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op09-bazooka-buff",
                amount: 2000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP09-041",
      {
        cost: 1,
        power: 2000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "leader-has-type", player: "self", type: "ODYSSEY" },
                twoRestedCharacters,
              ],
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                rested: true,
              },
              bind: "op09-solid-refresh",
              min: 0,
              max: 2,
              effect: {
                kind: "update",
                binding: "op09-solid-refresh",
                rested: false,
              },
            },
          },
        },
      },
    ],
    [
      "OP09-059",
      {
        cost: 2,
        power: 3000,
        program: {
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "op09-steam-bath-trash",
            min: 0,
            max: 2,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op09-steam-bath-trash",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "self",
                    selector: {
                      zone: "trash",
                      binding: "op09-steam-bath-trash",
                    },
                    operator: "gte",
                    value: 1,
                  },
                  then: { kind: "trash-top", player: "self", count: 1 },
                },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "self",
                    selector: {
                      zone: "trash",
                      binding: "op09-steam-bath-trash",
                    },
                    operator: "gte",
                    value: 2,
                  },
                  then: { kind: "trash-top", player: "self", count: 1 },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-078",
      {
        cost: 1,
        donMinus: 2,
        trashFromHand: 1,
        power: 4000,
        powerWhen: {
          kind: "leader-has-type",
          player: "self",
          type: "Straw Hat Crew",
        },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op09-giant-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Straw Hat Crew",
              },
              then: { kind: "draw", player: "self", count: 2 },
            },
          ),
        },
      },
    ],
    [
      "OP09-097",
      {
        cost: 2,
        power: 0,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              includeLeader: true,
            },
            bind: "op09-vortex",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "negate",
                  binding: "op09-vortex",
                  expiresAfterTurns: 0,
                },
                {
                  kind: "modify-power",
                  binding: "op09-vortex",
                  amount: -4000,
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
    ["OP09-116", { cost: 1, power: 2000 }],
  ],
  onOpponentAttack: [
    [
      "OP09-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                includeLeader: true,
              },
              bind: "op09-shanks-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op09-shanks-debuff",
                amount: -1000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP09-023",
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
                { kind: "battle-power", player: "self", amount: 2000 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-032",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "update",
              binding: SOURCE_BINDING,
              rested: false,
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    ["OP09-003", { effect: debuffOneCharacter(2000, "op09-shachi-debuff") }],
    [
      "OP09-010",
      {
        effect: {
          kind: "if",
          condition: givenDon(1),
          then: {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 2000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP09-013",
      {
        effect: {
          kind: "if",
          condition: givenDon(1),
          then: debuffOneCharacter(1000, "op09-yasopp-debuff"),
        },
      },
    ],
    [
      "OP09-027",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: threeRestedCharacters,
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP09-044",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op09-izo-looked", {
              anyOf: [
                { type: "Land of Wano" },
                { typeIncluding: "Whitebeard Pirates" },
              ],
            }).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op09-izo-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op09-izo-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP09-050",
      lookAndAdd(5, "op09-nami-looked", {
        category: "event",
        color: "Blue",
      }),
    ],
    [
      "OP09-062",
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
              "op09-robin-leader-cost",
              1,
              { kind: "add-don", player: "self", count: 1, rested: true },
            ),
          },
        },
      },
    ],
    [
      "OP09-073",
      {
        effect: donMinusOrMore(1, {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op09-brook-debuff",
          min: 0,
          max: 2,
          effect: {
            kind: "modify-power",
            binding: "op09-brook-debuff",
            amount: -2000,
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
    [
      "OP09-088",
      {
        oncePerTurn: false,
        requires: { handCards: 2 },
        program: {
          effect: {
            kind: "if",
            condition: givenDon(1),
            then: {
              kind: "optional",
              effect: payFromHand(
                { player: "self", zone: "hand" },
                "op09-shiryu-cost",
                2,
                { kind: "draw", player: "self", count: 2 },
              ),
            },
          },
        },
      },
    ],
  ],
};
