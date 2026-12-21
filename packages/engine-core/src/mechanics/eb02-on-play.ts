import { type MechanicEffect, type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, playVanillaBody } from "./shared.js";
import { donParity, strawHatLeader } from "./eb02-shared.js";

export const giveRestedDonToLeader = (count: number): MechanicEffect => ({
  kind: "attach-don",
  player: "self",
  from: "rested",
  count,
  target: "leader",
});

const digForStage = (name: string, bind: string): MechanicEffect => ({
  kind: "if",
  condition: { kind: "field-don", player: "self", operator: "gte", value: 3 },
  then: {
    kind: "sequence",
    effects: [
      lookAndAdd(7, bind, { name }).effect,
      {
        kind: "choose",
        selector: { player: "self", zone: "hand", name },
        bind: `${bind}-play`,
        min: 0,
        max: 1,
        effect: { kind: "play", binding: `${bind}-play` },
      },
    ],
  },
});

const playFromHand = (
  match: { type: string; maxCost: number },
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: "hand",
    category: "character",
    type: match.type,
    maxCost: match.maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "play", binding: bind },
});

export const restOpponentCostFour = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost: 4,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

export const recoverLaboon: MechanicEffect = {
  kind: "choose",
  selector: { player: "self", zone: "trash", name: "Laboon" },
  bind: "eb02-048-recover",
  min: 0,
  max: 1,
  effect: {
    kind: "move",
    binding: "eb02-048-recover",
    to: { player: "self", zone: "hand" },
  },
};

const peekOneLife = (
  player: "self" | "opponent",
  bind: string,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "look-at", player, count: 1, bind, zone: "life" },
    {
      kind: "select",
      selector: { player, zone: "life", binding: bind },
      bind: `${bind}-place`,
      count: "all",
      effect: {
        kind: "order-to-bottom",
        binding: `${bind}-place`,
        to: { player: "owner", zone: "life", position: "bottom" },
        alternate: { player: "owner", zone: "life", position: "top" },
      },
    },
  ],
});

export const peekAtLife: MechanicProgram = {
  effect: {
    kind: "choice",
    branches: [
      {
        id: "own-life",
        label: "Look at the top of your own Life cards",
        effect: peekOneLife("self", "eb02-053-own"),
      },
      {
        id: "opponent-life",
        label: "Look at the top of your opponent's Life cards",
        effect: peekOneLife("opponent", "eb02-053-theirs"),
      },
    ],
  },
};

export const frankyRamp: MechanicProgram = {
  effect: {
    kind: "if",
    condition: { kind: "all-of", conditions: [strawHatLeader, donParity] },
    then: { kind: "add-don", player: "self", count: 1, rested: true },
  },
};

export const eb02OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "EB02-003",
      {
        effect: {
          kind: "if",
          condition: strawHatLeader,
          then: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "EB02-011",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "Fish-Man" },
              { kind: "leader-has-type", player: "self", type: "East Blue" },
            ],
          },
          then: {
            kind: "sequence",
            effects: [
              giveRestedDonToLeader(1),
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                },
                bind: "eb02-011-lock",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "eb02-011-lock",
                  restriction: "cannot-rest",
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    ["EB02-013", { effect: digForStage("Zou", "eb02-013-dig") }],
    [
      "EB02-014",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand", name: "Gaimon" },
          bind: "eb02-014-gaimon",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "eb02-014-gaimon" },
        },
      },
    ],
    [
      "EB02-015",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                rested: true,
              },
              bind: "eb02-015-lock",
              min: 0,
              max: 1,
              effect: {
                kind: "restrict",
                binding: "eb02-015-lock",
                restriction: "cannot-refresh",
                expiresAfterTurns: 1,
              },
            },
            {
              kind: "activate-don-at-end-of-turn",
              player: "self",
              count: 1,
            },
          ],
        },
      },
    ],
    [
      "EB02-016",
      {
        effect: playFromHand({ type: "Animal", maxCost: 3 }, "eb02-016-animal"),
      },
    ],
    [
      "EB02-018",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              name: "Buggy",
              excludeSource: true,
            },
            operator: "eq",
            value: 0,
          },
          then: {
            kind: "choose",
            selector: { player: "self", zone: [], includeLeader: true },
            bind: "eb02-018-leader",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-keyword",
              binding: "eb02-018-leader",
              keyword: "Double Attack",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "EB02-019",
      {
        effect: {
          kind: "if",
          condition: strawHatLeader,
          then: restOpponentCostFour("eb02-019-rest"),
        },
      },
    ],
    [
      "EB02-022",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              minCurrentPower: 5_000,
            },
            operator: "lte",
            value: 2,
          },
          then: playVanillaBody("hand", "eb02-022-body"),
        },
      },
    ],
    [
      "EB02-024",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb02-024-down",
              min: 2,
              max: 2,
              effect: {
                kind: "order-to-bottom",
                binding: "eb02-024-down",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
            {
              kind: "choose",
              selector: {
                player: "either",
                zone: "board",
                category: "character",
                maxCost: 1,
              },
              bind: "eb02-024-bounce",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb02-024-bounce",
                to: { player: "owner", zone: "hand" },
              },
            },
          ],
        },
      },
    ],
    [
      "EB02-026",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "leader-multicolored", player: "self" },
              {
                kind: "zone-count",
                player: "self",
                zone: "hand",
                operator: "lte",
                value: 5,
              },
            ],
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    [
      "EB02-027",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 1_000,
          },
          bind: "eb02-027-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "eb02-027-bury",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "EB02-028",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-type-including",
            player: "self",
            text: "Whitebeard Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              lookAndAdd(5, "eb02-028-look", {
                category: "character",
                minCost: 2,
                maxCost: 2,
              }).effect,
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  minCost: 2,
                  maxCost: 2,
                },
                bind: "eb02-028-play",
                min: 0,
                max: 1,
                effect: {
                  kind: "play",
                  binding: "eb02-028-play",
                  rested: true,
                },
              },
            ],
          },
        },
      },
    ],
    ["EB02-032", { effect: digForStage("Galley-La Company", "eb02-032-dig") }],
    [
      "EB02-035",
      {
        effect: {
          kind: "if",
          condition: donParity,
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    ["EB02-037", frankyRamp],
    [
      "EB02-038",
      {
        effect: playFromHand(
          { type: "Impel Down", maxCost: 2 },
          "eb02-038-impel",
        ),
      },
    ],
    [
      "EB02-041",
      {
        effect: {
          kind: "if",
          condition: strawHatLeader,
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    [
      "EB02-044",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            color: "Black",
            type: "Navy",
            maxCost: 4,
          },
          bind: "eb02-044-recur",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "eb02-044-recur", rested: true },
        },
      },
    ],
    [
      // Nest payoff inside choose (not sequence) because an unpayable choose is skipped and sequence would still grant the payoff.
      "EB02-045",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "trash" },
            bind: "eb02-045-cost",
            min: 2,
            max: 2,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "order-to-bottom",
                  binding: "eb02-045-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "choice",
                  branches: [
                    {
                      id: "draw",
                      label: "Draw 1 card",
                      effect: { kind: "draw", player: "self", count: 1 },
                    },
                    {
                      id: "discard",
                      label: "Opponent trashes 1 from hand",
                      effect: {
                        kind: "if",
                        condition: {
                          kind: "zone-count",
                          player: "opponent",
                          zone: "hand",
                          operator: "gte",
                          value: 5,
                        },
                        then: {
                          kind: "choose",
                          selector: { player: "opponent", zone: "hand" },
                          bind: "eb02-045-discard",
                          chooser: "opponent",
                          min: 1,
                          max: 1,
                          effect: {
                            kind: "move",
                            binding: "eb02-045-discard",
                            to: { player: "owner", zone: "trash" },
                          },
                        },
                      },
                    },
                  ],
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB02-046",
      {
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
              },
              bind: "eb02-046-shrink",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-cost",
                binding: "eb02-046-shrink",
                amount: -1,
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
    ["EB02-048", { effect: recoverLaboon }],
    ["EB02-049", { effect: giveRestedDonToLeader(2) }],
    ["EB02-053", peekAtLife],
    [
      "EB02-054",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "eb02-054-trash",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "eb02-054-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB02-056",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "eb02-056-look",
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "eb02-056-look",
                category: "character",
                type: "Scientist",
                maxCost: 5,
                excludeName: "Vegapunk",
              },
              bind: "eb02-056-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb02-056-play" },
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "eb02-056-look",
              },
              bind: "eb02-056-rest",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "eb02-056-rest",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "opponent",
                selector: { zone: "board", category: "character" },
                operator: "lte",
                value: 2,
              },
              then: {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "eb02-056-pay",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "eb02-056-pay",
                  to: { player: "self", zone: "trash" },
                },
              },
            },
          ],
        },
      },
    ],
  ],
};
