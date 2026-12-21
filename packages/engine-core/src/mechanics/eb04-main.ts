import {
  SOURCE_BINDING,
  type MechanicEffect,
  restableCards,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  giveDonToRayleigh,
  lookAndAddOrTrash,
  paidToHand,
  payFromHand,
} from "./shared.js";

export const restOwnCardCost = (
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "choose",
    selector: restableCards("self"),
    bind,
    min: 1,
    max: 1,
    effect: {
      kind: "sequence",
      effects: [{ kind: "rest", binding: bind }, effect],
    },
  },
});

const trashSelfToPlay = (
  bind: string,
  zones: readonly ("hand" | "trash")[],
  type: string,
  maxCost: number,
  excludeName?: string,
): MechanicEffect => ({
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
          player: "self",
          zone: zones,
          category: "character",
          type,
          maxCost,
          ...(excludeName === undefined ? {} : { excludeName }),
        },
        bind,
        min: 0,
        max: 1,
        effect: { kind: "play", binding: bind },
      },
    ],
  },
});

const debuffOpponentCharacter = (
  bind: string,
  amount: number,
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

export const eb04FingerPistolKo: MechanicEffect = {
  kind: "optional",
  effect: {
    kind: "sequence",
    effects: [
      { kind: "trash-top", player: "self", count: 2 },
      {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxBaseCost: 5,
        },
        bind: "eb04-049-ko",
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: "eb04-049-ko" },
      },
    ],
  },
};

export const eb04MainMechanics: SetMechanics = {
  activateMain: [
    [
      // Leader requires { zone: [], includeLeader: true } and update (not activate), which is what the Leader resolver branch handles.
      "EB04-012",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-played-this-turn" },
                {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Land of Wano",
                },
              ],
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "eb04-012-leader",
              count: "all",
              effect: {
                kind: "update",
                binding: "eb04-012-leader",
                rested: false,
              },
            },
          },
        },
      },
    ],
    [
      "EB04-014",
      {
        oncePerTurn: true,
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
              kind: "attach-don",
              player: "self",
              from: "rested",
              count: 1,
              target: "leader",
            },
          },
        },
      },
    ],
    [
      "EB04-016",
      {
        oncePerTurn: false,
        requires: { donActivationAllowed: true, restedDon: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "activate-don", player: "self", count: 1 },
              {
                kind: "restrict-player",
                player: "self",
                restriction: "cannot-activate-don-by-character",
                expiresAfterTurns: 0,
              },
            ],
          },
        },
      },
    ],
    [
      "EB04-021",
      {
        oncePerTurn: true,
        requires: { handCards: 1, restedDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb04-021-don-cost",
              1,
              {
                kind: "give-rested-don",
                player: "self",
                count: 1,
                from: "rested",
              },
            ),
          },
        },
      },
    ],
    [
      // Nest rest inside payFromHand so declining the hand trash cannot rest this Character for nothing.
      "EB04-024",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb04-024-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      type: "Alabasta",
                    },
                    bind: "eb04-024-unblockable",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "grant-keyword",
                      binding: "eb04-024-unblockable",
                      keyword: "Unblockable",
                      expiresAfterTurns: 0,
                    },
                  },
                ],
              },
            ),
          },
        },
      },
    ],
    [
      "EB04-036",
      {
        oncePerTurn: true,
        program: {
          effect: { kind: "add-don", player: "self", count: 1, rested: true },
        },
      },
    ],
    [
      "EB04-039",
      {
        oncePerTurn: false,
        program: {
          effect: trashSelfToPlay("eb04-039-play", ["hand"], "Kid Pirates", 5),
        },
      },
    ],
    [
      "EB04-045",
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
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "either",
                    selector: {
                      zone: "board",
                      category: "character",
                      minCost: 8,
                    },
                    operator: "gte",
                    value: 2,
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      includeLeader: true,
                      type: "Revolutionary Army",
                    },
                    bind: "eb04-045-buff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "eb04-045-buff",
                      amount: 1_000,
                      expiresAfterTurns: 0,
                    },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB04-047",
      {
        oncePerTurn: false,
        program: {
          effect: trashSelfToPlay(
            "eb04-047-play",
            ["hand", "trash"],
            "SWORD",
            3,
            "Helmeppo",
          ),
        },
      },
    ],
  ],
  eventMain: [
    [
      "EB04-028",
      {
        cost: 5,
        trashFromHand: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Navy",
            },
            then: {
              kind: "optional",
              effect: payFromHand(
                { player: "self", zone: "hand" },
                "eb04-ice-time-cost",
                1,
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCurrentPower: 10_000,
                  },
                  bind: "eb04-ice-time",
                  min: 0,
                  max: 2,
                  effect: {
                    kind: "restrict",
                    binding: "eb04-ice-time",
                    restriction: "cannot-attack",
                    expiresAfterTurns: 1,
                  },
                },
              ),
            },
          },
        },
      },
    ],
    [
      "EB04-008",
      {
        cost: 1,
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
            then: debuffOpponentCharacter("eb04-008-debuff", -3_000),
          },
        },
      },
    ],
    [
      "EB04-009",
      {
        cost: 0,
        program: {
          effect: giveDonToRayleigh(
            1,
            "eb04-009-don",
            debuffOpponentCharacter("eb04-009-debuff", -2_000),
          ),
        },
      },
    ],
    [
      "EB04-019",
      {
        cost: 1,
        program: {
          effect: restOwnCardCost("eb04-019-rest", {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Minks",
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "eb04-019-cost",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-cost",
                binding: "eb04-019-cost",
                amount: -3,
                expiresAfterTurns: 0,
              },
            },
          }),
        },
      },
    ],
    [
      "EB04-029",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Sanji",
            },
            then: lookAndAddOrTrash(3, "eb04-029-look", {
              anyOf: [{ name: "Sanji" }, { category: "event" }],
            }).effect,
          },
        },
      },
    ],
    [
      "EB04-040",
      {
        cost: 1,
        restDon: 6,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  includeLeader: true,
                  name: "Kaido",
                },
                bind: "eb04-040-buff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "eb04-040-buff",
                  amount: 3_000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  canRest: true,
                },
                bind: "eb04-040-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "eb04-040-rest" },
              },
            ],
          },
        },
      },
    ],
    [
      "EB04-041",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "leader-has-name", player: "self", name: "Sanji" },
                {
                  kind: "field-don",
                  player: "self",
                  operator: "gte",
                  value: 4,
                },
              ],
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: ["hand", "trash"],
                category: "character",
                name: "Sanji",
                maxPower: 6_000,
              },
              bind: "eb04-041-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb04-041-play" },
            },
          },
        },
      },
    ],
    [
      "EB04-049",
      {
        cost: 4,
        program: { effect: eb04FingerPistolKo },
      },
    ],
    [
      "EB04-050",
      {
        cost: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              type: "SWORD",
            },
            bind: "eb04-050-attacker",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-attack-active",
              binding: "eb04-050-attacker",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "EB04-060",
      {
        cost: 2,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "eb04-060-life-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "eb04-060-life-cost",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("eb04-060-life-cost", [
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "hand",
                        category: "character",
                        type: "Egghead",
                      },
                      bind: "eb04-060-to-life",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "eb04-060-to-life",
                        to: { player: "self", zone: "life", position: "top" },
                        faceUp: true,
                      },
                    },
                    debuffOpponentCharacter("eb04-060-debuff", -1_000),
                  ]),
                ],
              },
            },
          },
        },
      },
    ],
  ],
};
