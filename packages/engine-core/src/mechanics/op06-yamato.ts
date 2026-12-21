import {
  SOURCE_BINDING,
  type MechanicCondition,
  type MechanicEffect,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, trashForBattlePower } from "./shared.js";
import { playSelfWhenOpponentBehind } from "./op06-shared.js";

const opponentBehind: MechanicCondition = {
  kind: "zone-count",
  player: "opponent",
  zone: "life",
  operator: "lte",
  value: 3,
};

const wanoLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Land of Wano",
};

// rest-don takes whatever is available without failing, so requires.activeDon must gate the offer and optional must wrap cost and payout.
const zoroSetActive = (donCost: number) => ({
  oncePerTurn: true,
  requires: { activeDon: donCost },
  program: {
    effect: {
      kind: "optional" as const,
      effect: {
        kind: "sequence" as const,
        effects: [
          {
            kind: "rest-don" as const,
            player: "self" as const,
            count: donCost,
          },
          { kind: "update" as const, binding: SOURCE_BINDING, rested: false },
        ],
      },
    },
  },
});

const carrotRestLock = {
  effect: {
    kind: "choose" as const,
    selector: {
      player: "opponent" as const,
      zone: "board" as const,
      category: "character",
      rested: true,
      maxCost: 7,
    },
    bind: "carrot-lock",
    min: 0,
    max: 1,
    effect: {
      kind: "restrict" as const,
      binding: "carrot-lock",
      restriction: "cannot-refresh" as const,
      expiresAfterTurns: 1,
    },
  },
};

export const op06YamatoMechanics: SetMechanics = {
  activateMain: [
    [
      "OP06-022",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: opponentBehind,
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
              },
              bind: "yamato-don-target",
              min: 0,
              max: 1,
              effect: {
                kind: "attach-don",
                player: "self",
                from: "rested",
                count: 2,
                target: { binding: "yamato-don-target" },
              },
            },
          },
        },
      },
    ],
    ["OP06-118", zoroSetActive(2)],
    [
      "PRB02-016",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, lifeCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "otama-life",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: SOURCE_BINDING },
                  {
                    kind: "move",
                    binding: "otama-life",
                    to: { player: "self", zone: "hand" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      includeLeader: true,
                    },
                    bind: "otama-buff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "otama-buff",
                      amount: 3000,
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
      "ST28-004",
      {
        oncePerTurn: true,
        requires: { givenDon: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                // Bandai ST28-004#1: two sequential picks of 1 DON!! allow taking from different cards (e.g. Character and Leader).
                ...[1, 2].map((pick): MechanicEffect => ({
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    includeLeader: true,
                    minGivenDon: 1,
                  },
                  bind: `st28-momonosuke-don-${pick}`,
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "return-given-don",
                    player: "self",
                    count: 1,
                    binding: `st28-momonosuke-don-${pick}`,
                  },
                })),
                {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Rush",
                  expiresAfterTurns: 0,
                },
                {
                  kind: "modify-power",
                  binding: SOURCE_BINDING,
                  amount: 1000,
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    ["OP06-118", zoroSetActive(1)],
    ["OP08-023", carrotRestLock],
  ],
  onPlay: [
    [
      "OP06-107",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Land of Wano",
            excludeName: "Kouzuki Momonosuke",
          },
          bind: "momo-to-life",
          min: 0,
          max: 1,
          effect: {
            kind: "choice",
            branches: [
              {
                id: "top",
                label: "Put it on top of Life, face-up",
                effect: {
                  kind: "move",
                  binding: "momo-to-life",
                  to: { player: "owner", zone: "life", position: "top" },
                  faceUp: true,
                },
              },
              {
                id: "bottom",
                label: "Add it to the bottom of your Life cards face-up",
                effect: {
                  kind: "move",
                  binding: "momo-to-life",
                  to: { player: "owner", zone: "life", position: "bottom" },
                  faceUp: true,
                },
              },
            ],
          },
        },
      },
    ],
    ["OP08-023", carrotRestLock],
    [
      "ST28-001",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              wanoLeader,
              {
                kind: "zone-count",
                player: "opponent",
                zone: "life",
                operator: "gte",
                value: 3,
              },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxBaseCost: 5,
            },
            bind: "ashura-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "ashura-ko" },
          },
        },
      },
    ],
    [
      "ST28-002",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            category: "leader",
            type: "Land of Wano",
          },
          bind: "izo-leader",
          count: 1,
          effect: {
            kind: "grant-keyword",
            binding: "izo-leader",
            keyword: "Banish",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "ST28-005",
      lookAndAdd(5, "yamato-search", { type: "Land of Wano", minCost: 2 }),
    ],
  ],
  counterEvent: [
    [
      "OP06-115",
      {
        cost: 0,
        power: 0,
        program: trashForBattlePower(3000, "disappear-cost"),
      },
    ],
  ],
  trigger: [
    ["OP06-109", playSelfWhenOpponentBehind],
    ["OP06-110", playSelfWhenOpponentBehind],
    [
      "ST28-003",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [wanoLeader, opponentBehind],
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "PRB02-016",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            canRest: true,
            maxCost: 4,
          },
          bind: "otama-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "otama-rest" },
        },
      },
    ],
    [
      // Bandai Q&A OP06-115#1: trashing from hand is post-effect, not a cost, so an empty hand still adds the top card to Life.
      "OP06-115",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 0,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "select",
                  selector: { player: "self", zone: "deck", position: "top" },
                  bind: "disappear-new-life",
                  count: 1,
                  effect: {
                    kind: "move",
                    binding: "disappear-new-life",
                    to: { player: "self", zone: "life", position: "top" },
                    faceUp: false,
                  },
                },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "disappear-trigger-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "disappear-trigger-cost",
                    to: { player: "self", zone: "trash" },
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
