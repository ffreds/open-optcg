import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lifeToHandCost } from "./shared.js";
import {
  baroqueWorksLeader,
  koCostAtMost,
  waterSevenLeader,
} from "./eb01-shared.js";

export const costDebuff = (amount: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "opponent", zone: "board", category: "character" },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-cost",
    binding: bind,
    amount: -amount,
    expiresAfterTurns: 0,
  },
});

const brookCostThenKo: MechanicEffect = {
  kind: "sequence",
  effects: [costDebuff(1, "eb01-brook-cost"), koCostAtMost(0, "eb01-brook-ko")],
};

const cavendishRamp: MechanicEffect = {
  kind: "if",
  condition: {
    kind: "all-of",
    conditions: [
      { kind: "leader-has-type", player: "self", type: "Supernovas" },
      {
        kind: "selector-count",
        player: "self",
        selector: {
          zone: "board",
          category: "character",
          name: "Cavendish",
          excludeSource: true,
        },
        operator: "eq",
        value: 0,
      },
    ],
  },
  then: { kind: "activate-don", player: "self", count: 2 },
};

export const eb01OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "EB01-002",
      { effect: { kind: "give-rested-don", player: "self", count: 1 } },
    ],
    ["EB01-012", { effect: cavendishRamp }],
    [
      "EB01-015",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 2,
            rested: false,
          },
          bind: "eb01-apoo",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "eb01-apoo" },
        },
      },
    ],
    ["EB01-023", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "EB01-027",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb01-daz-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb01-daz-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "EB01-031",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: waterSevenLeader,
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "character",
              maxCost: 4,
            },
            bind: "eb01-kalifa",
            min: 0,
            max: 2,
            effect: {
              kind: "move",
              binding: "eb01-kalifa",
              to: { player: "self", zone: "hand" },
            },
          },
        }),
      },
    ],
    [
      "EB01-033",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: waterSevenLeader,
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: ["hand", "trash"],
              category: "character",
              type: "Water Seven",
              minCost: 5,
              maxCost: 5,
              excludeName: "Blueno",
            },
            bind: "eb01-blueno",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "eb01-blueno" },
          },
        }),
      },
    ],
    [
      "EB01-035",
      {
        effect: {
          kind: "if",
          condition: baroqueWorksLeader,
          then: {
            kind: "choose",
            selector: { player: "self", zone: "board", includeLeader: true },
            bind: "eb01-monday",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "eb01-monday",
              amount: 1_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "EB01-043",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              typeIncluding: "CP",
            },
            bind: "eb01-spandine-cost",
            min: 3,
            max: 3,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "order-to-bottom",
                  binding: "eb01-spandine-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "trash",
                    category: "character",
                    typeIncluding: "CP",
                    maxCost: 4,
                    excludeName: "Spandine",
                  },
                  bind: "eb01-spandine-play",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "play",
                    binding: "eb01-spandine-play",
                    rested: true,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB01-045",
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
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["EB01-046", { effect: brookCostThenKo }],
    ["EB01-049", { effect: koCostAtMost(2, "eb01-tbone") }],
    [
      "EB01-052",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "look",
              label: "Look at your opponent's Life cards and reorder them",
              effect: {
                kind: "select",
                selector: { player: "opponent", zone: "life" },
                bind: "eb01-viola-look",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "eb01-viola-look",
                  to: { player: "opponent", zone: "life", position: "bottom" },
                },
              },
            },
            {
              id: "hide",
              label: "Hide every Life card",
              effect: {
                kind: "select",
                selector: { player: "self", zone: "life", faceUp: true },
                bind: "eb01-viola-hide",
                count: "all",
                effect: {
                  kind: "update",
                  binding: "eb01-viola-hide",
                  faceUp: false,
                },
              },
            },
          ],
        },
      },
    ],
    [
      "EB01-053",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 3,
          },
          bind: "eb01-gastino",
          min: 0,
          max: 1,
          effect: {
            kind: "choice",
            branches: [
              {
                id: "top",
                label: "Place it on top of their Life cards",
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "eb01-gastino",
                      to: {
                        player: "opponent",
                        zone: "life",
                        position: "top",
                      },
                    },
                    {
                      kind: "update",
                      binding: "eb01-gastino",
                      faceUp: true,
                    },
                  ],
                },
              },
              {
                id: "bottom",
                label: "Place it at the bottom of their Life cards",
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "eb01-gastino",
                      to: {
                        player: "opponent",
                        zone: "life",
                        position: "bottom",
                      },
                    },
                    {
                      kind: "update",
                      binding: "eb01-gastino",
                      faceUp: true,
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
      "EB01-054",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 1,
          },
          then: koCostAtMost(3, "eb01-ganfall"),
        },
      },
    ],
    ["EB01-056", lifeToHandCost({ kind: "draw", player: "self", count: 1 })],
    [
      "EB01-061",
      { effect: { kind: "add-don", player: "self", count: 1, rested: false } },
    ],
  ],
};

export { cavendishRamp, brookCostThenKo };
