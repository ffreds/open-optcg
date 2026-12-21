import { type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, haveNamed, lookAndAdd, payFromHand } from "./shared.js";
import { koCostAtMost, playFromHand, powerDebuff } from "./op08-shared.js";
import { buryCostAtMost, payFromTrash } from "./op07-shared.js";
import {
  blackCharacterFromTrash,
  debuffLeaderOrCharacter,
  eightFieldDon,
  koCostAtMostOpponentLife,
  koPowerAtMost,
  multicoloredLeader,
  opponentCharacterToLife,
  revolutionaryArmyLeader,
} from "./op05-shared.js";

const placeTopOrBottom = (binding: string, bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: "deck", binding },
  bind,
  count: "all",
  effect: {
    kind: "order-to-bottom",
    binding: bind,
    to: { player: "self", zone: "deck", position: "top" },
    alternate: { player: "self", zone: "deck", position: "bottom" },
  },
});

export const drawThenBottom = (
  count: number,
  bind: string,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind,
      min: count,
      max: count,
      effect: {
        kind: "order-to-bottom",
        binding: bind,
        to: { player: "self", zone: "deck", position: "bottom" },
      },
    },
  ],
});

export const rikuBuff: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "self",
    zone: "board",
    category: "character",
    type: "Dressrosa",
  },
  bind: "op05-riku-buff",
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: "op05-riku-buff",
    amount: 2_000,
    expiresAfterTurns: 0,
  },
};

export const op05OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP05-005",
      {
        effect: {
          kind: "if",
          condition: revolutionaryArmyLeader,
          then: debuffLeaderOrCharacter(1_000, "op05-karasu-debuff"),
        },
      },
    ],
    [
      "OP05-006",
      {
        effect: {
          kind: "if",
          condition: revolutionaryArmyLeader,
          then: powerDebuff(3_000, "op05-koala-debuff"),
        },
      },
    ],
    [
      "OP05-007",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op05-sabo-ko",
          min: 0,
          max: 2,
          maxTotalPower: 4_000,
          effect: { kind: "knock-out", binding: "op05-sabo-ko" },
        },
      },
    ],
    [
      "OP05-009",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-power",
            player: "self",
            operator: "lte",
            value: 0,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    ["OP05-010", { effect: koPowerAtMost(1_000, "op05-robin-ko") }],
    ["OP05-011", { effect: koPowerAtMost(2_000, "op05-kuma-ko") }],
    [
      "OP05-015",
      lookAndAdd(5, "op05-betty-look", {
        type: "Revolutionary Army",
        excludeName: "Belo Betty",
      }),
    ],
    [
      "OP05-042",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 7,
          },
          bind: "op05-issho-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op05-issho-lock",
            restriction: "cannot-attack",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP05-043",
      {
        effect: {
          kind: "if",
          condition: multicoloredLeader,
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "look-at",
                player: "self",
                count: 3,
                bind: "op05-ulti-look",
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op05-ulti-look",
                },
                bind: "op05-ulti-add",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op05-ulti-add",
                  to: { player: "self", zone: "hand" },
                },
              },
              placeTopOrBottom("op05-ulti-look", "op05-ulti-rest"),
            ],
          },
        },
      },
    ],
    [
      "OP05-050",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 5,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    ["OP05-051", { effect: buryCostAtMost(4, "op05-borsalino-bury") }],
    ["OP05-054", { effect: drawThenBottom(2, "op05-garp-bottom") }],
    [
      "OP05-055",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "op05-drake-look",
            },
            placeTopOrBottom("op05-drake-look", "op05-drake-place"),
          ],
        },
      },
    ],
    [
      // Nested so a replacement keeping the Character on field (Bandai ruling OP05-100 Q2) fails the cost and skips the draw.
      "OP05-056",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              excludeSource: true,
            },
            bind: "op05-barrels-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op05-barrels-cost",
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "self",
                    selector: { zone: "deck", binding: "op05-barrels-cost" },
                    operator: "gte",
                    value: 1,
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
      "OP05-063",
      {
        effect: {
          kind: "if",
          condition: eightFieldDon,
          then: koCostAtMost(3, "op05-robi-ko"),
        },
      },
    ],
    [
      "OP05-064",
      lookAndAdd(5, "op05-killer-look", {
        type: "Kid Pirates",
        excludeName: "Killer",
      }),
    ],
    [
      "OP05-068",
      {
        effect: {
          kind: "if",
          condition: eightFieldDon,
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              color: "Purple",
              type: "Straw Hat Crew",
              maxCurrentPower: 6_000,
              rested: true,
            },
            bind: "op05-chopaemon-stand",
            min: 0,
            max: 1,
            effect: {
              kind: "update",
              binding: "op05-chopaemon-stand",
              rested: false,
            },
          },
        },
      },
    ],
    [
      "OP05-072",
      {
        effect: {
          kind: "if",
          condition: eightFieldDon,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op05-honekichi-debuff",
            min: 0,
            max: 2,
            effect: {
              kind: "modify-power",
              binding: "op05-honekichi-debuff",
              amount: -2_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP05-073",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op05-zala-cost",
            1,
            { kind: "add-don", player: "self", count: 1, rested: true },
          ),
        },
      },
    ],
    [
      // Mandatory effect (CR 8-4-4-1), not a cost: exhaustive bottoms all available trash when <3, whereas min: 3 would skip.
      "OP05-079",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "trash" },
          bind: "op05-viola-bury",
          min: 0,
          max: 3,
          exhaustive: true,
          chooser: "opponent",
          effect: {
            kind: "order-to-bottom",
            binding: "op05-viola-bury",
            to: { player: "opponent", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    ["OP05-085", { effect: { kind: "trash-top", player: "self", count: 1 } }],
    ["OP05-090", { effect: rikuBuff }],
    [
      "OP05-091",
      {
        effect: {
          kind: "sequence",
          effects: [
            blackCharacterFromTrash(3, 7, "op05-rebecca-recover", "Rebecca"),
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                color: "Black",
                maxCost: 3,
              },
              bind: "op05-rebecca-play",
              min: 0,
              max: 1,
              effect: {
                kind: "play",
                binding: "op05-rebecca-play",
                rested: true,
              },
            },
          ],
        },
      },
    ],
    [
      "OP05-093",
      {
        effect: payFromTrash(3, "op05-lucci-cost", {
          kind: "sequence",
          effects: [
            koCostAtMost(2, "op05-lucci-ko-two"),
            koCostAtMost(1, "op05-lucci-ko-one"),
          ],
        }),
      },
    ],
    [
      "OP05-101",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op05-ohm-look", { name: "Holly" }).effect,
            playFromHand({ name: "Holly" }, "op05-ohm-play"),
          ],
        },
      },
    ],
    ["OP05-102", { effect: koCostAtMostOpponentLife("op05-gedatsu-ko") }],
    [
      "OP05-103",
      {
        effect: {
          kind: "if",
          condition: haveNamed("Hotori"),
          then: koCostAtMostOpponentLife("op05-kotori-ko"),
        },
      },
    ],
    [
      "OP05-104",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "stage" },
            bind: "op05-conis-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op05-conis-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                { kind: "draw", player: "self", count: 1 },
                payFromHand(
                  { player: "self", zone: "hand" },
                  "op05-conis-trash",
                  1,
                  {
                    kind: "sequence",
                    effects: [],
                  },
                ),
              ],
            },
          },
        },
      },
    ],
    [
      "OP05-106",
      lookAndAdd(5, "op05-shura-look", {
        type: "Sky Island",
        excludeName: "Shura",
      }),
    ],
    [
      "OP05-111",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand", name: "Kotori" },
            bind: "op05-hotori-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "play", binding: "op05-hotori-cost" },
                opponentCharacterToLife(3, "op05-hotori-target"),
              ],
            },
          },
        },
      },
    ],
    ["OP05-117", lookAndAdd(5, "op05-upper-yard-look", { type: "Sky Island" })],
    [
      "OP05-118",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: { kind: "draw", player: "self", count: 4 },
        },
      },
    ],
    [
      "OP05-119",
      {
        effect: donMinus(10, {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                excludeSource: true,
              },
              bind: "op05-luffy-bury",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "op05-luffy-bury",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
            { kind: "extra-turn", player: "self" },
          ],
        }),
      },
    ],
  ],
  onKo: [
    ["OP05-046", { effect: drawThenBottom(1, "op05-dalmatian-bottom") }],
    ["OP05-090", { effect: rikuBuff }],
    [
      "OP05-112",
      {
        effect: playFromHand(
          { category: "character", type: "Sky Island", minCost: 1, maxCost: 1 },
          "op05-mckinley-play",
        ),
      },
    ],
  ],
};
