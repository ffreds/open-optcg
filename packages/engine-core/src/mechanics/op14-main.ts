import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
  restableCards,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAddOrTrash, lookAndAdd } from "./shared.js";
import { costZeroOrEightPlusBody } from "./op14-shared.js";

// Use the rest node, not update, so "when this Character becomes rested" triggers fire on payment.
const restOwnCards = (count: number, bind: string, effect: MechanicEffect) => ({
  kind: "optional" as const,
  effect: {
    kind: "choose" as const,
    selector: restableCards("self"),
    bind,
    min: count,
    max: count,
    effect: {
      kind: "sequence" as const,
      effects: [{ kind: "rest" as const, binding: bind }, effect],
    },
  },
});

export const op14EventPrograms: Record<string, MechanicProgram> = {
  "OP14-097": lookAndAddOrTrash(3, "op14-pirate-king", {
    type: "Thriller Bark Pirates",
    excludeName: "Hurry Up and Make Me the Pirate King!",
  }),
  "OP14-099": lookAndAddOrTrash(3, "op14-disappointed", {
    typeIncluding: "Baroque Works",
    excludeName: "Disappointed?",
  }),
};

export const op14MainMechanics: SetMechanics = {
  eventMain: [
    [
      "OP14-017",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 9000,
            },
            bind: "op14-chambres",
            min: 2,
            max: 2,
            effect: {
              kind: "swap-base-power",
              first: "op14-chambres",
              scope: "turn",
            },
          },
        },
      },
    ],
    [
      "OP14-019",
      {
        cost: 1,
        program: lookAndAdd(4, "op14-plan", {
          category: "character",
          anyOf: [{ type: "Supernovas" }, { type: "Straw Hat Crew" }],
        }),
      },
    ],
    [
      "OP14-037",
      {
        cost: 1,
        program: {
          effect: restOwnCards(3, "op14-forfun-cost", {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxPower: 7000,
            },
            bind: "op14-forfun-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op14-forfun-ko" },
          }),
        },
      },
    ],
    [
      "OP14-038",
      {
        cost: 1,
        program: {
          effect: restOwnCards(2, "op14-faces-cost", {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxPower: 7000,
                  canRest: true,
                },
                bind: "op14-faces-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op14-faces-rest" },
              },
            ],
          }),
        },
      },
    ],
    [
      "OP14-057",
      {
        cost: 2,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
            },
            bind: "op14-dontworry",
            count: "all",
            effect: {
              kind: "modify-power",
              binding: "op14-dontworry",
              amount: 1000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP14-058",
      {
        cost: 2,
        restDon: 3,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  type: "Fish-Man",
                  maxCost: 3,
                },
                bind: "op14-throw-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op14-throw-play" },
              },
              {
                kind: "choice",
                branches: [
                  {
                    id: "theirs",
                    label: "Return 1 of your opponent's 6000-power Characters",
                    effect: {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        minPower: 6000,
                        maxPower: 6000,
                      },
                      bind: "op14-throw-theirs",
                      min: 1,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "op14-throw-theirs",
                        to: { player: "opponent", zone: "hand" },
                      },
                    },
                  },
                  {
                    id: "own",
                    label: "Return 1 of your 6000-power Characters",
                    effect: {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "board",
                        category: "character",
                        minPower: 6000,
                        maxPower: 6000,
                      },
                      bind: "op14-throw-own",
                      min: 1,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "op14-throw-own",
                        to: { player: "self", zone: "hand" },
                      },
                    },
                  },
                  { id: "none", label: "Return nothing" },
                ],
              },
            ],
          },
        },
      },
    ],
    [
      "OP14-059",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Jinbe",
            },
            then: {
              kind: "if",
              condition: {
                kind: "zone-count",
                player: "self",
                zone: "hand",
                operator: "lte",
                value: 2,
              },
              then: { kind: "draw", player: "self", count: 2 },
            },
          },
        },
      },
    ],
    [
      "OP14-076",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Donquixote Pirates",
            },
            then: { kind: "add-don", player: "self", count: 1, rested: true },
          },
        },
      },
    ],
    [
      "OP14-096",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
            },
            bind: "op14-grounddeath",
            min: 0,
            max: 1,
            effect: {
              kind: "negate",
              binding: "op14-grounddeath",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    ["OP14-097", { cost: 1, program: op14EventPrograms["OP14-097"]! }],
    [
      "OP14-098",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: costZeroOrEightPlusBody,
            then: {
              kind: "select",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                typeIncluding: "Baroque Works",
              },
              bind: "op14-cutlass",
              count: "all",
              effect: {
                kind: "modify-cost",
                binding: "op14-cutlass",
                amount: 3,
                expiresAfterTurns: 1,
              },
            },
          },
        },
      },
    ],
    ["OP14-099", { cost: 1, program: op14EventPrograms["OP14-099"]! }],
  ],
  activateMain: [
    [
      "OP14-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                anyOf: [{ type: "Supernovas" }, { type: "Heart Pirates" }],
              },
              operator: "gte",
              value: 2,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                anyOf: [{ type: "Supernovas" }, { type: "Heart Pirates" }],
              },
              bind: "op14-law-swap",
              min: 2,
              max: 2,
              effect: {
                kind: "swap-base-power",
                first: "op14-law-swap",
                scope: "turn",
              },
            },
          },
        },
      },
    ],
    [
      "OP14-005",
      {
        oncePerTurn: true,
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP14-020",
      {
        oncePerTurn: true,
        program: {
          effect: restOwnCards(1, "op14-mihawk-cost", {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "either",
              selector: { zone: "board", category: "character", minCost: 5 },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "activate-don", player: "self", count: 3 },
                {
                  kind: "restrict-player",
                  player: "self",
                  restriction: "cannot-play-characters",
                  expiresAfterTurns: 0,
                },
              ],
            },
          }),
        },
      },
    ],
    [
      "OP14-029",
      {
        oncePerTurn: true,
        program: {
          effect: restOwnCards(2, "op14-tashigi-cost", {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 2000,
            expiresAfterTurns: 1,
          }),
        },
      },
    ],
    [
      "OP14-040",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op14-jinbe-leader-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op14-jinbe-leader-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "give-rested-don",
                    player: "self",
                    count: 2,
                    anyOfTypes: ["Fish-Man", "Merfolk"],
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP14-046",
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
                    includeLeader: true,
                    anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
                  },
                  bind: "op14-koala-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op14-koala-buff",
                    amount: 2000,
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
      "OP14-079",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                typeIncluding: "Baroque Works",
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  typeIncluding: "Baroque Works",
                },
                bind: "op14-croc-leader-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "knock-out",
                      binding: "op14-croc-leader-cost",
                    },
                    {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                      },
                      bind: "op14-croc-leader-cost-down",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "modify-cost",
                        binding: "op14-croc-leader-cost-down",
                        amount: -10,
                        expiresAfterTurns: 0,
                      },
                    },
                    {
                      kind: "optional",
                      effect: { kind: "trash-top", player: "self", count: 2 },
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
      "OP14-080",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                type: "Thriller Bark Pirates",
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Thriller Bark Pirates",
                },
                bind: "op14-moria-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "knock-out", binding: "op14-moria-cost" },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "board",
                        includeLeader: true,
                      },
                      bind: "op14-moria-buff",
                      count: "all",
                      effect: {
                        kind: "modify-power",
                        binding: "op14-moria-buff",
                        amount: 1000,
                        expiresAfterTurns: 0,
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
      "OP14-083",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: { zone: "board", category: "character", maxCost: 0 },
              operator: "gte",
              value: 1,
            },
            then: {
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
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 0,
                    },
                    bind: "op14-wednesday",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "op14-wednesday",
                      amount: -3000,
                      expiresAfterTurns: 0,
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
      "OP14-105",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: {
            match: {
              anyOf: [{ type: "Amazon Lily" }, { type: "Kuja Pirates" }],
            },
            count: 3,
          },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                anyOf: [{ type: "Amazon Lily" }, { type: "Kuja Pirates" }],
              },
              bind: "op14-gorgon-reveal",
              min: 3,
              max: 3,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "reveal", binding: "op14-gorgon-reveal" },
                  {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 1,
                    target: "leader",
                  },
                  {
                    kind: "select",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                    },
                    bind: "op14-gorgon-board",
                    count: "all",
                    effect: {
                      kind: "attach-don",
                      player: "self",
                      from: "rested",
                      count: 1,
                      target: { binding: "op14-gorgon-board", each: true },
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
      "OP14-114",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            type: "Kuja Pirates",
          },
        },
      },
    ],
  ],
};
