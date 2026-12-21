import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  donMinus,
  elbaphGiantOut,
  lookAndAdd,
  lookAndAddOrTrash,
  ownCostTenBody,
  payFromHand,
} from "./shared.js";

export const op17OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP17-009",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxPower: 2_000,
          },
          bind: "op17-haruta-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op17-haruta-ko" },
        },
      },
    ],
    [
      "OP17-016",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxPower: 2_000,
          },
          bind: "op17-rakuyo-ko",
          min: 0,
          max: 2,
          effect: { kind: "knock-out", binding: "op17-rakuyo-ko" },
        },
      },
    ],
    [
      "OP17-014",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxPower: 2_000,
          },
          bind: "op17-whitey-bay-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op17-whitey-bay-ko" },
        },
      },
    ],
    [
      "OP17-113",
      lookAndAdd(3, "op17-streusen-looked", { type: "Big Mom Pirates" }),
    ],
    [
      "OP17-082",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op17-sanji-discard",
              min: 2,
              max: 2,
              effect: {
                kind: "move",
                binding: "op17-sanji-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP17-084",
      {
        effect: {
          kind: "if",
          condition: elbaphGiantOut,
          then: {
            kind: "choose",
            selector: { player: "self", zone: "board", category: "character" },
            bind: "op17-chopper-target",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-keyword",
              binding: "op17-chopper-target",
              keyword: "Unblockable",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-090",
      {
        effect: {
          kind: "if",
          condition: elbaphGiantOut,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 2,
            },
            bind: "op17-franky-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op17-franky-ko" },
          },
        },
      },
    ],
    [
      "OP17-091",
      {
        effect: {
          kind: "if",
          condition: elbaphGiantOut,
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            bind: "op17-brook-discard",
            min: 1,
            max: 1,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op17-brook-discard",
              to: { player: "opponent", zone: "trash" },
            },
          },
        },
      },
    ],
    ["OP17-080", lookAndAddOrTrash(3, "op17-usopp-looked", { type: "Elbaph" })],
    [
      // Bandai CR 8-4-4-1: use exhaustive (not min: 2) so an opponent choosing this branch with 1 card in hand trashes that 1.
      "OP17-049",
      {
        effect: {
          kind: "choice",
          chooser: "opponent",
          branches: [
            {
              id: "draw",
              label: "Draw 2 cards",
              effect: { kind: "draw", player: "self", count: 2 },
            },
            {
              id: "opponent-discards",
              label: "Opponent trashes 2 from hand",
              effect: {
                kind: "choose",
                selector: { player: "opponent", zone: "hand" },
                bind: "op17-linlin049-discard",
                min: 0,
                max: 2,
                exhaustive: true,
                chooser: "opponent",
                effect: {
                  kind: "move",
                  binding: "op17-linlin049-discard",
                  to: { player: "opponent", zone: "trash" },
                },
              },
            },
          ],
        },
      },
    ],
    ["OP17-045", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      // Outer if guard is required: choose min:1 only skips itself on 0 matches, so sequence would still run draw for free.
      "OP17-086",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "hand", type: "Elbaph" },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand", type: "Elbaph" },
                  bind: "op17-nami086-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-nami086-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                { kind: "draw", player: "self", count: 2 },
              ],
            },
          },
        },
      },
    ],
    ["OP17-089", lookAndAddOrTrash(3, "op17-saul-looked", { type: "Elbaph" })],
    [
      "OP17-085",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Elbaph",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: ["hand", "trash"],
                  name: "Brogy",
                  maxCost: 5,
                },
                bind: "op17-dorry-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op17-dorry-play" },
              },
              {
                kind: "restrict-player",
                player: "self",
                restriction: "cannot-play-characters",
                expiresAfterTurns: 0,
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-092",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Elbaph",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: ["hand", "trash"],
                  name: "Dorry",
                  maxCost: 5,
                },
                bind: "op17-brogy-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op17-brogy-play" },
              },
              {
                kind: "restrict-player",
                player: "self",
                restriction: "cannot-play-characters",
                expiresAfterTurns: 0,
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-093",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                maxCost: 2,
              },
              bind: "op17-luffy-recur",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op17-luffy-recur" },
            },
          ],
        },
      },
    ],
    [
      "OP17-030",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Rush",
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-022",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "activate-don", player: "self", count: 2 },
            {
              kind: "select",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op17-shanks022-rest",
              count: "all",
              effect: { kind: "rest", binding: "op17-shanks022-rest" },
            },
          ],
        },
      },
    ],
    [
      "OP17-031",
      {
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
                maxCost: 8,
                canRest: true,
              },
              bind: "op17-yasopp-rest",
              min: 0,
              max: 1,
              effect: { kind: "rest", binding: "op17-yasopp-rest" },
            },
          ],
        },
      },
    ],
    [
      "OP17-046",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "self",
              label: "Bottom your own cost-5-or-less Character",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                },
                bind: "op17-gloriosa-self",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-gloriosa-self",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
              },
            },
            {
              id: "opponent",
              label: "Bottom your opponent's cost-5-or-less Character",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                },
                bind: "op17-gloriosa-opponent",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-gloriosa-opponent",
                  to: { player: "opponent", zone: "deck", position: "bottom" },
                },
              },
            },
          ],
        },
      },
    ],
    [
      "OP17-004",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            anyOf: [
              { type: "Land of Wano" },
              { typeIncluding: "Whitebeard Pirates" },
            ],
          },
          bind: "op17-minks-rush",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "op17-minks-rush",
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP17-028",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 6,
            rested: true,
          },
          bind: "op17-bonk-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op17-bonk-ko" },
        },
      },
    ],
    [
      "OP17-066",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: ownCostTenBody,
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-orochi-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-orochi-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        }),
      },
    ],
    [
      "OP17-067",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: ownCostTenBody,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              canRest: true,
            },
            bind: "op17-kanjuro-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op17-kanjuro-rest" },
          },
        }),
      },
    ],
    [
      "OP17-069",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Animal Kingdom Pirates",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op17-jack-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-jack-debuff",
              amount: -2_000,
              expiresAfterTurns: 0,
            },
          },
        }),
      },
    ],
    [
      "OP17-071",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op17-whoswho-ko",
          min: 0,
          max: 2,
          effect: { kind: "knock-out", binding: "op17-whoswho-ko" },
        }),
      },
    ],
    [
      // Bandai OP-17 Q&A: controller picks a face-down position (blind) without viewing opponent's hand.
      "OP17-075",
      {
        effect: donMinus(2, {
          kind: "pick-from-hand",
          player: "opponent",
          pick: "blind",
          bind: "op17-drake-discard",
          effect: {
            kind: "move",
            binding: "op17-drake-discard",
            to: { player: "opponent", zone: "trash" },
          },
        }),
      },
    ],
    [
      "OP17-105",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand", hasTrigger: true },
            bind: "op17-chiffon-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op17-chiffon-cost",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    hasTrigger: true,
                  },
                  bind: "op17-chiffon-bounce",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-chiffon-bounce",
                    to: { player: "opponent", zone: "hand" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-024",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            canRest: true,
          },
          bind: "op17-gab-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op17-gab-rest" },
        },
      },
    ],
    [
      "OP17-052",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "event",
            color: "Blue",
            maxCost: 0,
          },
          bind: "op17-marlon-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op17-marlon-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      // Bandai Q&A: both cards must go to the same end (top or bottom), not split.
      "OP17-050",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 2,
              bind: "op17-streusen-look",
            },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: { zone: "deck", binding: "op17-streusen-look" },
                operator: "gte",
                value: 1,
              },
              then: {
                kind: "choice",
                branches: (["top", "bottom"] as const).map((position) => ({
                  id: position,
                  label:
                    position === "top"
                      ? "Place them at the top of your deck"
                      : "Place them at the bottom of your deck",
                  effect: {
                    kind: "select",
                    selector: {
                      player: "self",
                      zone: "deck",
                      binding: "op17-streusen-look",
                    },
                    bind: "op17-streusen-place",
                    count: "all",
                    effect: {
                      kind: "order-to-bottom",
                      binding: "op17-streusen-place",
                      to: { player: "self", zone: "deck", position },
                    },
                  },
                })),
              },
            },
            { kind: "draw", player: "self", count: 1 },
          ],
        },
      },
    ],
    [
      // Gate on active-don: rest-don rests what is active without failing, so 0 active DON!! would otherwise grant the effect free.
      "OP17-106",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "if",
            condition: {
              kind: "active-don",
              player: "self",
              operator: "gte",
              value: 2,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 2 },
                  {
                    kind: "select",
                    selector: { player: "self", zone: "deck", position: "top" },
                    bind: "op17-smoothie-life",
                    count: 1,
                    effect: {
                      kind: "move",
                      binding: "op17-smoothie-life",
                      to: { player: "self", zone: "life", position: "top" },
                    },
                  },
                  {
                    kind: "choose",
                    selector: { player: "opponent", zone: "hand" },
                    bind: "op17-smoothie-discard",
                    min: 1,
                    max: 1,
                    chooser: "opponent",
                    effect: {
                      kind: "move",
                      binding: "op17-smoothie-discard",
                      to: { player: "opponent", zone: "trash" },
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
      "OP17-003",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Edward.Newgate",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
            },
            bind: "op17-izo-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-izo-target",
              amount: -6_000,
              expiresAfterTurns: 0,
            },
          },
          else: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Land of Wano",
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                rested: true,
              },
              bind: "op17-izo-target",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op17-izo-target",
                amount: -6_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP17-005",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-multicolored", player: "self" },
          then: { kind: "sequence", effects: [] },
          else: {
            kind: "set-leader-base-power",
            player: "self",
            value: 8_000,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP17-013",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Edward.Newgate",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
            },
            bind: "op17-ace-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-ace-target",
              amount: -6_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-007",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Edward.Newgate",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              anyOf: [
                { type: "Land of Wano" },
                { typeIncluding: "Whitebeard Pirates" },
              ],
              maxPower: 6_000,
            },
            bind: "op17-oden-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op17-oden-play" },
          },
          else: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Land of Wano",
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                anyOf: [
                  { type: "Land of Wano" },
                  { typeIncluding: "Whitebeard Pirates" },
                ],
                maxPower: 6_000,
              },
              bind: "op17-oden-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op17-oden-play" },
            },
          },
        },
      },
    ],
    [
      "OP17-043",
      {
        effect: {
          kind: "set-leader-base-power",
          player: "self",
          value: 6_000,
          expiresAfterTurns: 1,
        },
      },
    ],
    [
      "OP17-008",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Edward.Newgate",
          },
          then: {
            kind: "set-leader-base-power",
            player: "self",
            value: 8_000,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP17-027",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Red-Haired Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: { player: "opponent", zone: "board" },
                bind: "op17-beckman-rest",
                min: 0,
                max: 2,
                effect: { kind: "rest", binding: "op17-beckman-rest" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-029",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "activate-don", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 2,
              },
              bind: "op17-hongo-rest",
              min: 0,
              max: 2,
              effect: { kind: "rest", binding: "op17-hongo-rest" },
            },
          ],
        },
      },
    ],
    [
      "OP17-032",
      lookAndAdd(3, "op17-032-look", { typeIncluding: "Red-Haired Pirates" }),
    ],
    [
      "OP17-033",
      lookAndAdd(3, "op17-033-look", { typeIncluding: "Red-Haired Pirates" }),
    ],
    ["OP17-040", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP17-041",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-wangzhi-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-wangzhi-cost",
                  to: { player: "self", zone: "trash" },
                },
              },
              {
                kind: "select",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  minBaseCost: 1,
                  maxBaseCost: 1,
                },
                bind: "op17-wangzhi-bottom",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "op17-wangzhi-bottom",
                  byOwner: true,
                  to: { player: "opponent", zone: "deck", position: "bottom" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-042",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              typeIncluding: "Rocks Pirates",
            },
            bind: "op17-kaido-reveal",
            min: 3,
            max: 3,
            effect: {
              kind: "choose",
              selector: { player: "opponent", zone: "board" },
              bind: "op17-kaido-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op17-kaido-debuff",
                amount: -3_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP17-059",
      {
        effect: donMinus(1, {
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
              bind: "op17-aramaki-ko",
              min: 0,
              max: 2,
              effect: { kind: "knock-out", binding: "op17-aramaki-ko" },
            },
          ],
        }),
      },
    ],
    [
      "OP17-065",
      {
        effect: donMinus(1, {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 5,
              },
              bind: "op17-queen-prevent",
              min: 0,
              max: 2,
              effect: {
                kind: "restrict",
                binding: "op17-queen-prevent",
                restriction: "cannot-attack",
                expiresAfterTurns: 1,
              },
            },
          ],
        }),
      },
    ],
    [
      "OP17-073",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-hawkins-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-hawkins-cost",
                  to: { player: "self", zone: "trash" },
                },
              },
              {
                kind: "if",
                condition: {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Animal Kingdom Pirates",
                },
                then: {
                  kind: "add-don",
                  player: "self",
                  count: 1,
                  rested: false,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-054",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxBaseCost: 6,
          },
          bind: "op17-stussy-onplay-target",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op17-stussy-onplay-target",
            restriction: "cannot-attack",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP17-060",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Animal Kingdom Pirates",
              },
              then: {
                kind: "add-don",
                player: "self",
                count: 1,
                rested: false,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxPower: 3_000,
              },
              bind: "op17-ulti-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op17-ulti-ko" },
            },
          ],
        },
      },
    ],
    [
      "OP17-061",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Animal Kingdom Pirates",
          },
          then: {
            kind: "choose",
            selector: { player: "self", zone: "deck", position: "top" },
            bind: "op17-lead-performers-life",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op17-lead-performers-life",
              to: { player: "self", zone: "life", position: "top" },
            },
          },
        }),
      },
    ],
    [
      "OP17-074",
      {
        effect: { kind: "add-don", player: "self", count: 1, rested: true },
      },
    ],
    [
      "OP17-081",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-gerd-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-gerd-cost",
                  to: { player: "self", zone: "trash" },
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  maxCost: 8,
                  excludeName: "Gerd",
                },
                bind: "op17-gerd-recur",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-gerd-recur",
                  to: { player: "self", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-087",
      {
        effect: {
          kind: "if",
          condition: elbaphGiantOut,
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "board" },
            bind: "op17-robin-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-robin-debuff",
              amount: -3_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-103",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Big Mom Pirates",
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: { player: "self", zone: "deck", position: "top" },
                  bind: "op17-katakuri-life",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-katakuri-life",
                    to: { player: "self", zone: "life", position: "top" },
                  },
                },
                {
                  kind: "choose",
                  selector: { player: "opponent", zone: "board" },
                  bind: "op17-katakuri-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op17-katakuri-debuff",
                    amount: -3_000,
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
      "OP17-104",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "if",
            condition: {
              kind: "active-don",
              player: "self",
              operator: "gte",
              value: 2,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 2 },
                  {
                    kind: "if",
                    condition: {
                      kind: "leader-has-type",
                      player: "self",
                      type: "Big Mom Pirates",
                    },
                    then: {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "deck",
                        position: "top",
                      },
                      bind: "op17-cracker-life",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "op17-cracker-life",
                        to: { player: "self", zone: "life", position: "top" },
                      },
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
      // Nest draw inside choose so failing min skips drawing; in a sequence, choose is skipped and later steps still run.
      "OP17-109",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", hasTrigger: true },
            "op17-pudding-cost",
            1,
            { kind: "draw", player: "self", count: 3 },
          ),
        },
      },
    ],
    [
      "OP17-110",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  type: "Big Mom Pirates",
                  maxBaseCost: 6,
                },
                bind: "op17-perospero-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op17-perospero-play" },
              },
              {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Rush",
                expiresAfterTurns: 0,
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-111",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand", hasTrigger: true },
            bind: "op17-montdor-reveal",
            min: 2,
            max: 2,
            effect: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 1,
              },
              bind: "op17-montdor-ko",
              min: 0,
              max: 2,
              effect: { kind: "knock-out", binding: "op17-montdor-ko" },
            },
          },
        },
      },
    ],
    [
      "OP17-114",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "if",
            condition: {
              kind: "active-don",
              player: "self",
              operator: "gte",
              value: 2,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 2 },
                  { kind: "draw", player: "self", count: 1 },
                  {
                    kind: "choose",
                    selector: { player: "self", zone: "deck", position: "top" },
                    bind: "op17-sweet3-life",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op17-sweet3-life",
                      to: { player: "self", zone: "life", position: "top" },
                    },
                  },
                  {
                    kind: "choose",
                    selector: { player: "opponent", zone: "board" },
                    bind: "op17-sweet3-debuff",
                    min: 0,
                    max: 2,
                    effect: {
                      kind: "modify-power",
                      binding: "op17-sweet3-debuff",
                      amount: -3_000,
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
      "OP17-118",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              // category: "character" stops play from putting {Rocks Pirates} Events on board; Stages are also excluded until play supports them.
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                type: "Rocks Pirates",
              },
              bind: "op17-xebec-play",
              min: 0,
              max: 2,
              maxTotalCost: 9,
              distinctNames: true,
              effect: { kind: "play", binding: "op17-xebec-play" },
            },
          ],
        },
      },
    ],
    [
      // Bandai OP-17 Q&A reads this as "any number" (including 0), so min: 0 and non-exhaustive apply despite no printed "up to" (CR 8-4-4-1).
      "OP17-119",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op17-loki-ko",
          min: 0,
          max: 5,
          maxTotalCost: 4,
          effect: { kind: "knock-out", binding: "op17-loki-ko" },
        },
      },
    ],
    [
      "OP17-112",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choice",
              branches: [
                {
                  id: "life",
                  label:
                    "Add a card from the top of your deck to the top of your Life cards",
                  effect: {
                    kind: "choose",
                    selector: { player: "self", zone: "deck", position: "top" },
                    bind: "op17-linlin-life",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op17-linlin-life",
                      to: { player: "self", zone: "life", position: "top" },
                    },
                  },
                },
                {
                  id: "steal",
                  label:
                    "Add a card from the top of your opponent's Life cards to their hand",
                  effect: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "life",
                      position: "top",
                    },
                    bind: "op17-linlin-steal",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op17-linlin-steal",
                      to: { player: "opponent", zone: "hand" },
                    },
                  },
                },
              ],
            },
          ],
        },
      },
    ],
  ],
};
