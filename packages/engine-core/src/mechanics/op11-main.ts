import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  grantAttackActive,
  opponentPlacesAtBottom,
  turnLifeFaceDown,
  turnLifeFaceUp,
} from "./op11-shared.js";
import {
  donMinus,
  guessDeckTopCost,
  lookAndAdd,
  lookAndAddOrTrash,
  payFromHand,
} from "./shared.js";

const fishManOrMerfolkLeader = {
  kind: "any-of",
  conditions: [
    { kind: "leader-has-type", player: "self", type: "Fish-Man" },
    { kind: "leader-has-type", player: "self", type: "Merfolk" },
  ],
} as const;

const shirahoshiLeader = {
  kind: "leader-has-name",
  player: "self",
  name: "Shirahoshi",
} as const;

export const op11EventPrograms: Record<string, MechanicProgram> = {
  "OP11-060": {
    effect: {
      kind: "if",
      condition: { kind: "leader-multicolored", player: "self" },
      then: lookAndAdd(5, "op11-wedding-look", {
        type: "Straw Hat Crew",
        excludeName: "Let's Crash This Wedding!!!",
      }).effect,
    },
  },
  "OP11-099": lookAndAddOrTrash(3, "op11-officer-look", {
    type: "Navy",
    excludeName: "I'm Gonna Be a Navy Officer!!!",
  }),
};

export const op11MainMechanics: SetMechanics = {
  activateMain: [
    [
      "OP11-066",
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
                // The DON!! sits inside the guess with the K.O.: a wrong guess pays out neither (Bandai OP11-066 Q&A 1).
                guessDeckTopCost({
                  kind: "sequence",
                  effects: [
                    {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        maxBaseCost: 3,
                      },
                      bind: "op11-oven-ko",
                      min: 0,
                      max: 1,
                      effect: { kind: "knock-out", binding: "op11-oven-ko" },
                    },
                    { kind: "add-don", player: "self", count: 1, rested: true },
                  ],
                }),
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-071",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op11-perospero-cost",
              1,
              guessDeckTopCost({
                kind: "sequence",
                effects: [
                  { kind: "draw", player: "self", count: 1 },
                  { kind: "add-don", player: "self", count: 1, rested: false },
                ],
              }),
            ),
          },
        },
      },
    ],
    [
      "OP11-004",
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
                    player: "self",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op11-kujyaku-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op11-kujyaku-buff",
                    amount: 1_000,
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
      "OP11-007",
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
                    kind: "leader-has-type",
                    player: "self",
                    type: "Navy",
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      type: "Navy",
                    },
                    bind: "op11-tashigi-buff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "op11-tashigi-buff",
                      amount: 2_000,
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
      "OP11-014",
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
                grantAttackActive("op11-borsalino-target", {
                  type: "Navy",
                  includeLeader: true,
                }),
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-016",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP11-022",
      {
        oncePerTurn: true,
        // Cost flips top Life face-up; an already face-up top card cannot pay it so the ability is not offered (Bandai OP11-022 Q&A 1).
        requires: {
          activeDon: 1,
          lifeCardsMatching: {
            match: { position: "top", faceUp: false },
            count: 1,
          },
        },
        program: turnLifeFaceUp("op11-shirahoshi-cost", {
          kind: "sequence",
          effects: [
            { kind: "rest-don", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                anyOf: [{ type: "Neptunian" }, { name: "Megalo" }],
                maxCostFromFieldDon: "self",
              },
              bind: "op11-shirahoshi-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op11-shirahoshi-play" },
            },
          ],
        }),
      },
    ],
    [
      "OP11-030",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                lookAndAdd(5, "op11-shirahoshi-look", {
                  anyOf: [{ type: "Neptunian" }, { type: "Fish-Man Island" }],
                }).effect,
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-031",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
            },
            bind: "op11-jinbe-rush",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-keyword",
              binding: "op11-jinbe-rush",
              keyword: "Rush: Character",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP11-034",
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
                  condition: fishManOrMerfolkLeader,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 3,
                    },
                    bind: "op11-hatchan-lock",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "restrict",
                      binding: "op11-hatchan-lock",
                      restriction: "cannot-rest",
                      expiresAfterTurns: 1,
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
      "OP11-044",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op11-judge-cost",
              1,
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "GERMA 66",
                },
                bind: "op11-judge-buff",
                count: "all",
                effect: {
                  kind: "modify-power",
                  binding: "op11-judge-buff",
                  amount: 1_000,
                  expiresAfterTurns: 0,
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP11-070",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              {
                kind: "look-at",
                player: "opponent",
                count: 1,
                bind: "op11-pudding-peek",
              },
            ],
          }),
        },
      },
    ],
    [
      "OP11-072",
      {
        oncePerTurn: true,
        requires: { sourceActive: true, fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              opponentPlacesAtBottom({ zone: "trash" }, 2, "op11-montdor-bury"),
              {
                kind: "select",
                selector: { player: "self", zone: "life", position: "top" },
                bind: "op11-montdor-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "op11-montdor-life",
                  to: { player: "self", zone: "hand" },
                },
              },
            ],
          }),
        },
      },
    ],
    [
      "OP11-074",
      {
        oncePerTurn: true,
        requires: { sourceActive: true, fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              guessDeckTopCost({
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 4,
                  canRest: true,
                },
                bind: "op11-streusen-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op11-streusen-rest" },
              }),
            ],
          }),
        },
      },
    ],
    [
      "OP11-082",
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
                  kind: "if",
                  condition: {
                    kind: "leader-has-type",
                    player: "self",
                    type: "Navy",
                  },
                  then: grantAttackActive("op11-aramaki-target", {
                    type: "Navy",
                  }),
                },
                { kind: "trash-top", player: "self", count: 2 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-086",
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
                    player: "self",
                    zone: "trash",
                    name: "Caribou",
                    maxCost: 4,
                  },
                  bind: "op11-coribou-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op11-coribou-play" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-103",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: shirahoshiLeader,
            then: turnLifeFaceDown("op11-longjaw-cost", {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 3,
                  },
                  bind: "op11-longjaw-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op11-longjaw-ko" },
                },
              ],
            }).effect,
          },
        },
      },
    ],
    [
      "OP11-107",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: shirahoshiLeader,
            then: turnLifeFaceDown("op11-topknot-cost", {
              kind: "at-end-of-turn",
              binding: SOURCE_BINDING,
              action: "set-active",
            }).effect,
          },
        },
      },
    ],
    [
      "OP11-117",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: shirahoshiLeader,
            then: turnLifeFaceUp("op11-island-cost", {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                anyOf: [
                  { type: "Neptunian" },
                  { type: "Fish-Man" },
                  { type: "Merfolk" },
                ],
              },
              bind: "op11-island-buff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op11-island-buff",
                amount: 1_000,
                expiresAfterTurns: 0,
              },
            }).effect,
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      // Reveal stays inside each branch so the top deck card is not made public before the cost guess.
      "OP11-081",
      {
        cost: 6,
        program: {
          effect: guessDeckTopCost({
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxBaseCost: 8,
            },
            bind: "op11-cognac-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op11-cognac-ko" },
          }),
        },
      },
    ],
    [
      "OP11-061",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxBaseCost: 4,
            },
            bind: "op11-culverin",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op11-culverin",
              to: { player: "owner", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "OP11-018",
      {
        cost: 6,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "op11-honesty-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op11-honesty-debuff",
                  amount: -4_000,
                  expiresAfterTurns: 0,
                },
              },
              koCurrentPowerAtMost(6_000, "op11-honesty-ko"),
            ],
          },
        },
      },
    ],
    [
      "OP11-037",
      {
        cost: 1,
        program: lookAndAdd(4, "op11-poseidon-look", {
          category: "character",
          anyOf: [{ type: "Neptunian" }, { type: "Fish-Man Island" }],
        }),
      },
    ],
    [
      "OP11-038",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
              canRest: true,
            },
            bind: "op11-gatling-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op11-gatling-rest" },
          },
        },
      },
    ],
    ["OP11-060", { cost: 1, program: op11EventPrograms["OP11-060"]! }],
    [
      "OP11-080",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-color",
              player: "self",
              color: "Blue",
            },
            then: { kind: "add-don", player: "self", count: 1, rested: true },
          },
        },
      },
    ],
    [
      "OP11-098",
      {
        cost: 3,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "trash-top", player: "self", count: 3 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 2,
                  },
                  bind: "op11-blue-hole-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op11-blue-hole-ko" },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP11-099", { cost: 1, program: op11EventPrograms["OP11-099"]! }],
    [
      "OP11-114",
      {
        cost: 1,
        restDon: 3,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "combined-life", operator: "gte", value: 5 },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxBaseCost: 5,
              },
              bind: "op11-red-hawk-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op11-red-hawk-ko" },
            },
          },
        },
      },
    ],
    [
      "OP11-116",
      {
        cost: 6,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "either",
              zone: "board",
              category: "character",
              maxCost: 6,
            },
            bind: "op11-ultramarine",
            min: 0,
            max: 1,
            effect: {
              kind: "choice",
              branches: [
                {
                  id: "top",
                  label: "Add it to the top of the owner's Life cards",
                  effect: {
                    kind: "move",
                    binding: "op11-ultramarine",
                    to: { player: "owner", zone: "life", position: "top" },
                    faceUp: true,
                  },
                },
                {
                  id: "bottom",
                  label: "Add it to the bottom of the owner's Life cards",
                  effect: {
                    kind: "move",
                    binding: "op11-ultramarine",
                    to: { player: "owner", zone: "life", position: "bottom" },
                    faceUp: true,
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

function koCurrentPowerAtMost(power: number, bind: string): MechanicEffect {
  return {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      maxCurrentPower: power,
    },
    bind,
    min: 0,
    max: 1,
    effect: { kind: "knock-out", binding: bind },
  };
}
