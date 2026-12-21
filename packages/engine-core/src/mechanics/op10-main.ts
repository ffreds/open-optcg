import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  millTwo,
  opponentDiscardsAtFive,
  restSelfAndDressrosaLeaderOrStage,
} from "./op10-shared.js";
import { lookAndAdd, peekLife } from "./shared.js";

const ownLeaderOrCharacter = {
  player: "self",
  zone: "board",
  includeLeader: true,
} as const;

const koRestedUpToCost = (cost: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    rested: true,
    maxCost: cost,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: bind },
});

export const op10EventPrograms: Record<string, MechanicProgram> = {
  "OP10-059": lookAndAdd(5, "op10-follow-look", {
    type: "Dressrosa",
    category: "character",
  }),
  "OP10-060": {
    effect: {
      kind: "choose",
      selector: {
        player: "opponent",
        zone: "board",
        category: "character",
        maxCurrentPower: 6_000,
      },
      bind: "op10-barrier-bury",
      min: 0,
      max: 1,
      effect: {
        kind: "move",
        binding: "op10-barrier-bury",
        to: { player: "owner", zone: "deck", position: "bottom" },
      },
    },
  },
};

export const op10MainMechanics: SetMechanics = {
  activateMain: [
    [
      // Keep life-versus as outermost if for bareGateCondition; use rest (not update) so OP10-036 Perona's refund triggers.
      "OP10-114",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: { kind: "life-versus", player: "self", operator: "lte" },
            then: {
              // Omit optional ("you may") here: alreadyOptedIn only unwraps a top-level optional, so nesting one causes a redundant prompt.
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 4,
                    rested: false,
                    canRest: true,
                  },
                  bind: "op10-drake-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "op10-drake-rest" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-001",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                minCurrentPower: 7_000,
              },
              operator: "gte",
              value: 1,
            },
            then: { kind: "activate-don", player: "self", count: 2 },
          },
        },
      },
    ],
    [
      "OP10-022",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                { kind: "source-attached-don", operator: "gte", value: 1 },
                {
                  kind: "selector-cost-total",
                  player: "self",
                  selector: { zone: "board", category: "character" },
                  operator: "gte",
                  value: 5,
                },
              ],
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
                bind: "op10-law-leader-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op10-law-leader-cost",
                      to: { player: "owner", zone: "hand" },
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "life",
                        position: "top",
                      },
                      bind: "op10-law-leader-life",
                      count: 1,
                      effect: {
                        kind: "sequence",
                        effects: [
                          { kind: "reveal", binding: "op10-law-leader-life" },
                          {
                            kind: "choose",
                            selector: {
                              player: "self",
                              zone: "life",
                              binding: "op10-law-leader-life",
                              category: "character",
                              type: "Supernovas",
                              maxCost: 5,
                            },
                            bind: "op10-law-leader-play",
                            min: 0,
                            max: 1,
                            effect: {
                              kind: "play",
                              binding: "op10-law-leader-play",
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
        },
      },
    ],
    [
      // Apply the DON!!-activation ban after activating the DON!! so this activation does not block itself.
      "OP10-030",
      {
        oncePerTurn: false,
        requires: { restedDon: 1, donActivationAllowed: true },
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
      "OP10-016",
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
                { kind: "give-rested-don", player: "self", count: 2 },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op10-monet-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op10-monet-debuff",
                    amount: -1_000,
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
      "OP10-021",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, restedDon: 1 },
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
                    kind: "leader-has-name",
                    player: "self",
                    name: "Caesar Clown",
                  },
                  then: {
                    kind: "give-rested-don",
                    player: "self",
                    count: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-026",
      {
        oncePerTurn: false,
        requires: {
          handCardsMatching: {
            match: { name: "Kin'emon", minBaseCost: 6, maxBaseCost: 6 },
            count: 1,
          },
        },
        program: kinemonAssembly(0, "op10-kinemon-026"),
      },
    ],
    [
      "OP10-027",
      {
        oncePerTurn: false,
        requires: {
          handCardsMatching: {
            match: { name: "Kin'emon", minBaseCost: 6, maxBaseCost: 6 },
            count: 1,
          },
        },
        program: kinemonAssembly(1_000, "op10-kinemon-027"),
      },
    ],
    [
      "OP10-028",
      {
        oncePerTurn: false,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 2 },
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                lookAndAdd(
                  5,
                  "op10-momonosuke-look",
                  { type: "The Akazaya Nine" },
                  2,
                ).effect,
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-075",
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
                    kind: "field-don-versus",
                    player: "self",
                    operator: "lte",
                  },
                  then: { kind: "draw", player: "self", count: 1 },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-082",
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
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "trash",
                    category: "character",
                    type: "Blackbeard Pirates",
                    maxCost: 5,
                    excludeName: "Kuzan",
                  },
                  bind: "op10-kuzan-recur",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op10-kuzan-recur" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-083",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: restSelfAndDressrosaLeaderOrStage("op10-momo-cost", {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op10-momo-target",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-cost",
            binding: "op10-momo-target",
            amount: -2,
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
    [
      // Keep both gates in one all-of so bareGateCondition sees both; nested ifs would offer and spend once-per-turn when the inner gate is false.
      "OP10-086",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Blackbeard Pirates",
                },
                { kind: "source-played-this-turn" },
              ],
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxBaseCost: 3,
              },
              bind: "op10-shiryu-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op10-shiryu-ko" },
            },
          },
        },
      },
    ],
    [
      // Bandai OP10-087 ruling 1: self-mill is also gated on opponent having 5+ cards in hand, not unconditional.
      "OP10-087",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: restSelfAndDressrosaLeaderOrStage(
          "op10-chopper-cost",
          opponentDiscardsAtFive("op10-chopper-discard", millTwo),
        ),
      },
    ],
    [
      "OP10-088",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: restSelfAndDressrosaLeaderOrStage("op10-nami-cost", {
          kind: "sequence",
          effects: [{ kind: "draw", player: "self", count: 1 }, millTwo],
        }),
      },
    ],
    [
      "OP10-091",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: restSelfAndDressrosaLeaderOrStage("op10-brook-cost", {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 1,
              },
              bind: "op10-brook-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op10-brook-ko" },
            },
            millTwo,
          ],
        }),
      },
    ],
    [
      "OP10-092",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                type: "Thriller Bark Pirates",
              },
              bind: "op10-perona-cost",
              min: 2,
              max: 2,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op10-perona-cost",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      excludeName: "Perona",
                    },
                    bind: "op10-perona-buff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "op10-perona-buff",
                      amount: 2_000,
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
      "OP10-093",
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
                    color: "Black",
                  },
                  bind: "op10-homing-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-cost",
                    binding: "op10-homing-target",
                    amount: 3,
                    expiresAfterTurns: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP10-102",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Revolutionary Army",
                },
                bind: "op10-ivankov-buff",
                min: 0,
                max: 3,
                effect: {
                  kind: "modify-power",
                  binding: "op10-ivankov-buff",
                  amount: 1_000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "select",
                selector: { player: "self", zone: "life", position: "top" },
                bind: "op10-ivankov-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "op10-ivankov-life",
                  to: { player: "self", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP10-019",
      {
        cost: 1,
        restDon: 5,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 8_000,
            },
            bind: "op10-divine-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op10-divine-ko" },
          },
        },
      },
    ],
    [
      "OP10-020",
      {
        cost: 2,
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
                bind: "op10-ufo-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op10-ufo-debuff",
                  amount: -4_000,
                  expiresAfterTurns: 0,
                },
              },
              {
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
                  selector: ownLeaderOrCharacter,
                  bind: "op10-ufo-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op10-ufo-buff",
                    amount: 1_000,
                    expiresAfterTurns: 0,
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-039",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "ODYSSEY",
            },
            then: lookAndAdd(
              5,
              "op10-twister-look",
              { type: "ODYSSEY", category: "character" },
              2,
            ).effect,
          },
        },
      },
    ],
    [
      "OP10-040",
      {
        cost: 5,
        program: { effect: koRestedUpToCost(7, "op10-weak-ko") },
      },
    ],
    [
      "OP10-041",
      {
        cost: 4,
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
                  maxCost: 6,
                  canRest: true,
                },
                bind: "op10-radio-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op10-radio-rest" },
              },
              koRestedUpToCost(5, "op10-radio-ko"),
            ],
          },
        },
      },
    ],
    ["OP10-059", { cost: 1, program: op10EventPrograms["OP10-059"]! }],
    ["OP10-060", { cost: 5, program: op10EventPrograms["OP10-060"]! }],
    [
      "OP10-061",
      {
        cost: 3,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 2,
                },
                bind: "op10-bagworm-bounce",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op10-bagworm-bounce",
                  to: { player: "owner", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-078",
      {
        cost: 1,
        program: lookAndAdd(3, "op10-forgive-look", {
          type: "Donquixote Pirates",
          excludeName: "I Do Not Forgive Those Who Laugh at My Family!!!",
        }),
      },
    ],
    [
      "OP10-079",
      {
        cost: 5,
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
                  maxCost: 5,
                },
                bind: "op10-god-thread-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op10-god-thread-ko" },
              },
              { kind: "add-don", player: "self", count: 1, rested: false },
            ],
          },
        },
      },
    ],
    [
      "OP10-096",
      {
        cost: 4,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              type: "The Seven Warlords of the Sea",
              maxCost: 8,
            },
            bind: "op10-warlords-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op10-warlords-ko" },
          },
        },
      },
    ],
    [
      "OP10-097",
      {
        cost: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Dressrosa",
            },
            bind: "op10-rhino-target",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "op10-rhino-target",
                  amount: 2_000,
                  expiresAfterTurns: 0,
                },
                {
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "self",
                    zone: "trash",
                    operator: "gte",
                    value: 10,
                  },
                  then: {
                    kind: "grant-keyword",
                    binding: "op10-rhino-target",
                    keyword: "Banish",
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
      "OP10-116",
      {
        cost: 4,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choice",
                branches: [
                  {
                    id: "own-life",
                    label: "Look at the top card of your Life cards",
                    effect: peekLife("self", "op10-damned-own"),
                  },
                  {
                    id: "opponent-life",
                    label: "Look at the top card of your opponent's Life cards",
                    effect: peekLife("opponent", "op10-damned-theirs"),
                  },
                ],
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                },
                bind: "op10-damned-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op10-damned-ko" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-098",
      {
        cost: 6,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "character-count-versus",
              player: "self",
              operator: "lt",
              by: 2,
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxBaseCost: 6,
                  },
                  bind: "op10-liberation-ko-six",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "knock-out",
                    binding: "op10-liberation-ko-six",
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxBaseCost: 4,
                  },
                  bind: "op10-liberation-ko-four",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "knock-out",
                    binding: "op10-liberation-ko-four",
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

function kinemonAssembly(
  trashPower: number,
  bind: string,
): { effect: MechanicEffect } {
  return {
    effect: {
      kind: "optional",
      effect: {
        kind: "choose",
        selector: {
          player: "self",
          zone: "trash",
          name: "Kin'emon",
          minPower: trashPower,
          maxPower: trashPower,
        },
        bind,
        min: 1,
        max: 1,
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "move",
              binding: SOURCE_BINDING,
              to: { player: "self", zone: "deck", position: "bottom" },
            },
            {
              kind: "move",
              binding: bind,
              to: { player: "self", zone: "deck", position: "bottom" },
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                name: "Kin'emon",
                minBaseCost: 6,
                maxBaseCost: 6,
              },
              bind: `${bind}-play`,
              min: 0,
              max: 1,
              effect: { kind: "play", binding: `${bind}-play` },
            },
          ],
        },
      },
    },
  };
}
