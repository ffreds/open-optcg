import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { revealTwoEvents } from "./op12-shared.js";
import {
  lookAndAdd,
  lookAndAddOrTrash,
  paidToHand,
  payFromHand,
} from "./shared.js";

const revolutionaryArmyLeader = {
  kind: "leader-has-type",
  player: "self",
  type: "Revolutionary Army",
} as const;

const opponentDiscards = (
  floor: number,
  count: number,
  bind: string,
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "zone-count",
    player: "opponent",
    zone: "hand",
    operator: "gte",
    value: floor,
  },
  then: {
    kind: "choose",
    selector: { player: "opponent", zone: "hand" },
    chooser: "opponent",
    bind,
    min: count,
    max: count,
    effect: {
      kind: "move",
      binding: bind,
      to: { player: "owner", zone: "trash" },
    },
  },
});

export const op12OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP12-046",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand" },
          bind: "op12-zephyr-cost",
          min: 0,
          max: 2,
          exhaustive: true,
          effect: {
            kind: "move",
            binding: "op12-zephyr-cost",
            to: { player: "self", zone: "trash" },
          },
        },
      },
    ],
    [
      "OP12-006",
      lookAndAdd(5, "op12-shakuyaku-look", {
        anyOf: [
          { name: "Monkey.D.Luffy" },
          { color: "Red", category: "event" },
        ],
      }),
    ],
    [
      "OP12-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            typeIncluding: "Roger Pirates",
            excludeName: "Shanks",
          },
          bind: "op12-shanks-rush",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "op12-shanks-rush",
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP12-009",
      revealTwoEvents("op12-jinbe-reveal", {
        kind: "sequence",
        effects: [
          {
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
          {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 1_000,
            expiresAfterTurns: 1,
          },
        ],
      }),
    ],
    [
      "OP12-012",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            typeIncluding: "Roger Pirates",
            excludeName: "Buggy",
          },
          bind: "op12-buggy-blocker",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "op12-buggy-blocker",
            keyword: "Blocker",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP12-014",
      lookAndAdd(5, "op12-hancock-look", {
        anyOf: [
          { name: "Monkey.D.Luffy" },
          { color: "Red", category: "event" },
        ],
      }),
    ],
    [
      "OP12-015",
      revealTwoEvents("op12-luffy-reveal", {
        kind: "sequence",
        effects: [
          {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              color: "Red",
              maxPower: 3_000,
            },
            bind: "op12-luffy-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op12-luffy-play" },
          },
          { kind: "give-rested-don", player: "self", count: 1 },
        ],
      }),
    ],
    [
      "OP12-029",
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
                maxCost: 2,
                canRest: true,
              },
              bind: "op12-kouzaburou-rest",
              min: 0,
              max: 1,
              effect: { kind: "rest", binding: "op12-kouzaburou-rest" },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                rested: true,
                maxBaseCost: 1,
              },
              bind: "op12-kouzaburou-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op12-kouzaburou-ko" },
            },
          ],
        },
      },
    ],
    [
      "OP12-030",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "activate-don", player: "self", count: 4 },
            {
              kind: "restrict-player",
              player: "self",
              restriction: "cannot-play-characters",
              minBaseCost: 7,
              expiresAfterTurns: 0,
            },
          ],
        },
      },
    ],
    [
      "OP12-042",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxBaseCost: 1,
          },
          bind: "op12-alvida-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op12-alvida-bury",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "OP12-044",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-type", player: "self", type: "Navy" },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP12-054",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "The Seven Warlords of the Sea",
          },
          then: {
            kind: "choose",
            selector: {
              player: "either",
              zone: "board",
              category: "character",
              maxCost: 1,
              excludeSource: true,
            },
            bind: "op12-teach-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op12-teach-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "OP12-056",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op12-garp-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                color: "Blue",
                type: "Navy",
                maxPower: 8_000,
                excludeName: "Monkey.D.Garp",
              },
              bind: "op12-garp-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op12-garp-play" },
            },
          ),
        },
      },
    ],
    [
      "OP12-062",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "leader-has-name", player: "self", name: "Sanji" },
              { kind: "field-don-versus", player: "self", operator: "lte" },
            ],
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "add-don", player: "self", count: 1, rested: true },
              { kind: "draw", player: "self", count: 1 },
            ],
          },
        },
      },
    ],
    [
      "OP12-074",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", category: "event" },
            "op12-patty-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "leader-has-name",
                player: "self",
                name: "Sanji",
              },
              then: {
                kind: "add-don",
                player: "self",
                count: 1,
                rested: false,
              },
            },
          ),
        },
      },
    ],
    [
      "OP12-075",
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
                maxCost: 3,
              },
              bind: "op12-sunday-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op12-sunday-ko" },
            },
            {
              kind: "optional",
              chooser: "opponent",
              effect: {
                kind: "add-don",
                player: "opponent",
                count: 1,
                rested: false,
              },
            },
          ],
        },
      },
    ],
    [
      "OP12-084",
      {
        effect: {
          kind: "if",
          condition: revolutionaryArmyLeader,
          then: { kind: "trash-top", player: "self", count: 3 },
        },
      },
    ],
    [
      "OP12-086",
      {
        effect: {
          kind: "if",
          condition: revolutionaryArmyLeader,
          then: lookAndAddOrTrash(3, "op12-koala-look", {
            anyOf: [{ type: "Revolutionary Army" }, { name: "Nico Robin" }],
            excludeName: "Koala",
          }).effect,
        },
      },
    ],
    [
      "OP12-087",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op12-robin-cost",
            1,
            opponentDiscards(5, 2, "op12-robin-discard"),
          ),
        },
      },
    ],
    [
      "OP12-094",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              type: "Revolutionary Army",
            },
            bind: "op12-dragon-cost",
            min: 3,
            max: 3,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op12-dragon-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "if",
                  condition: revolutionaryArmyLeader,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "trash",
                      category: "character",
                      maxCost: 6,
                    },
                    bind: "op12-dragon-play",
                    min: 0,
                    max: 1,
                    effect: { kind: "play", binding: "op12-dragon-play" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-095",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op12-lindbergh-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op12-lindbergh-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP12-100",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "top" },
            bind: "op12-sabo-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op12-sabo-cost",
                  to: { player: "self", zone: "hand" },
                },
                paidToHand("op12-sabo-cost", [
                  { kind: "draw", player: "self", count: 2 },
                  {
                    kind: "choose",
                    selector: { player: "self", zone: "hand" },
                    bind: "op12-sabo-trash",
                    min: 1,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op12-sabo-trash",
                      to: { player: "self", zone: "trash" },
                    },
                  },
                ]),
              ],
            },
          },
        },
      },
    ],
    [
      "OP12-105",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              name: "Trafalgar Law",
            },
            bind: "op12-lammy-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op12-lammy-buff",
              amount: 2_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP12-118",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "rested-cards",
            player: "self",
            operator: "gte",
            value: 8,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op12-bonney-trash",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op12-bonney-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
              { kind: "activate-don", player: "self", count: 1 },
            ],
          },
        },
      },
    ],
    [
      "OP12-119",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op12-kuma-cost",
            1,
            {
              kind: "sequence",
              effects: [
                {
                  kind: "select",
                  selector: { player: "self", zone: "deck", position: "top" },
                  bind: "op12-kuma-life",
                  count: 1,
                  effect: {
                    kind: "move",
                    binding: "op12-kuma-life",
                    to: { player: "self", zone: "life", position: "top" },
                  },
                },
                {
                  kind: "modify-cost",
                  binding: SOURCE_BINDING,
                  amount: 2,
                  expiresAfterTurns: 1,
                },
              ],
            },
          ),
        },
      },
    ],
  ],
};

export { opponentDiscards, revolutionaryArmyLeader };
