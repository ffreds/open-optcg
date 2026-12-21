import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lifeToHandCost, lookAndAdd, payFromHand } from "./shared.js";
import { koCostAtMost, playFromHand, powerDebuff } from "./op08-shared.js";
import {
  addDonActive,
  addDonRested,
  bounceCostAtMost,
  buryCostAtMost,
  cpCard,
  donBehind,
  foxyLeader,
  kujaCard,
  lifeAtMost,
  millTwoThenCostDebuff,
  payFromTrash,
  restCostAtMost,
  twoKujaBodies,
} from "./op07-shared.js";

const buffNamedCard = (name: string, bind: string): MechanicEffect => ({
  kind: "if",
  condition: { kind: "turn-player", player: "self" },
  then: {
    kind: "choose",
    selector: { player: "self", zone: "board", includeLeader: true, name },
    bind,
    min: 0,
    max: 1,
    effect: {
      kind: "modify-power",
      binding: bind,
      amount: 2_000,
      expiresAfterTurns: 0,
    },
  },
});

const playPartnerRested = (
  name: string,
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "hand", name, maxCost },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "play", binding: bind, rested: true },
});

export const op07OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP07-002",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op07-ain-zero",
          min: 0,
          max: 1,
          effect: {
            kind: "set-base-power",
            binding: "op07-ain-zero",
            value: 0,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP07-004",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op07-dadan-cost",
            1,
            lookAndAdd(5, "op07-dadan-look", {
              category: "character",
              maxPower: 2_000,
            }).effect,
          ),
        },
      },
    ],
    ["OP07-005", { effect: powerDebuff(2_000, "op07-carina-debuff") }],
    [
      "OP07-006",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: [],
              includeLeader: true,
              rested: false,
            },
            bind: "op07-sterry-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "op07-sterry-cost",
                  amount: -5_000,
                  expiresAfterTurns: 0,
                },
                { kind: "draw", player: "self", count: 1 },
                payFromHand(
                  { player: "self", zone: "hand" },
                  "op07-sterry-discard",
                  1,
                  { kind: "sequence", effects: [] },
                ),
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-009",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            color: "Red",
            minCost: 1,
            maxCost: 1,
          },
          bind: "op07-dogura-target",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "op07-dogura-target",
            keyword: "Double Attack",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["OP07-012", { effect: powerDebuff(1_000, "op07-porchemy-debuff") }],
    [
      "OP07-013",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Portgas.D.Ace",
          },
          then: lookAndAdd(5, "op07-deuce-look", {
            anyOf: [
              { name: "Portgas.D.Ace" },
              { color: "Red", category: "event" },
            ],
          }).effect,
        },
      },
    ],
    ["OP07-014", { effect: buffNamedCard("Portgas.D.Ace", "op07-moda-buff") }],
    [
      "OP07-015",
      { effect: { kind: "give-rested-don", player: "self", count: 2 } },
    ],
    [
      "OP07-025",
      { effect: playPartnerRested("Caribou", 4, "op07-coribou-play") },
    ],
    [
      "OP07-026",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "character",
              label: "Hold down a rested Character",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  rested: true,
                },
                bind: "op07-bonney-lock",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "op07-bonney-lock",
                  restriction: "cannot-refresh",
                  expiresAfterTurns: 1,
                },
              },
            },
            {
              id: "don",
              label: "Hold down a rested DON!! card",
              effect: {
                kind: "if",
                condition: {
                  kind: "rested-don",
                  player: "opponent",
                  operator: "gte",
                  value: 1,
                },
                then: {
                  kind: "hold-don-from-refresh",
                  player: "opponent",
                  count: 1,
                },
              },
            },
          ],
        },
      },
    ],
    [
      "OP07-032",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "Fish-Man" },
              { kind: "leader-has-type", player: "self", type: "Merfolk" },
            ],
          },
          then: restCostAtMost(6, "op07-tiger-rest"),
        },
      },
    ],
    [
      "OP07-040",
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
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "either",
                  zone: "board",
                  category: "character",
                  maxCost: 2,
                },
                bind: "op07-crocodile-bounce",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op07-crocodile-bounce",
                  to: { player: "owner", zone: "hand" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-041",
      lookAndAdd(5, "op07-gloriosa-look", {
        ...kujaCard,
        excludeName: "Gloriosa (Grandma Nyon)",
      }),
    ],
    ["OP07-043", { effect: buffNamedCard("Boa Hancock", "op07-salome-buff") }],
    ["OP07-044", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP07-045",
      {
        effect: playFromHand(
          {
            category: "character",
            type: "The Seven Warlords of the Sea",
            maxCost: 4,
            excludeName: "Jinbe",
          },
          "op07-jinbe-play",
        ),
      },
    ],
    [
      "OP07-046",
      lookAndAdd(5, "op07-sengoku-look", {
        type: "The Seven Warlords of the Sea",
      }),
    ],
    [
      "OP07-049",
      { effect: playPartnerRested("Edward Weevil", 4, "op07-buckin-play") },
    ],
    [
      "OP07-050",
      {
        effect: {
          kind: "if",
          condition: twoKujaBodies,
          then: bounceCostAtMost(3, "op07-sandersonia-bounce"),
        },
      },
    ],
    [
      "OP07-051",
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
                excludeName: "Monkey.D.Luffy",
              },
              bind: "op07-hancock-lock",
              min: 0,
              max: 1,
              effect: {
                kind: "restrict",
                binding: "op07-hancock-lock",
                restriction: "cannot-attack",
                expiresAfterTurns: 1,
              },
            },
            buryCostAtMost(1, "op07-hancock-bury"),
          ],
        },
      },
    ],
    [
      "OP07-052",
      {
        effect: {
          kind: "if",
          condition: twoKujaBodies,
          then: buryCostAtMost(2, "op07-marigold-bury"),
        },
      },
    ],
    [
      "OP07-053",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op07-ace-back",
              min: 2,
              max: 2,
              effect: {
                kind: "order-to-bottom",
                binding: "op07-ace-back",
                to: { player: "self", zone: "deck", position: "top" },
                alternate: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    ["OP07-054", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      // Cost is paid unconditionally before checking the Leader gate, matching printed order.
      "OP07-061",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-type",
                    player: "self",
                    type: "The Vinsmoke Family",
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
      "OP07-062",
      {
        effect: {
          kind: "if",
          condition: donBehind,
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "The Vinsmoke Family",
              minCost: 1,
              maxCost: 1,
            },
            bind: "op07-reiju-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op07-reiju-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "OP07-063",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "if",
                  condition: foxyLeader,
                  then: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 6,
                    },
                    bind: "op07-capote-lock",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "restrict",
                      binding: "op07-capote-lock",
                      restriction: "cannot-attack",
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
      "OP07-065",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [foxyLeader, donBehind],
          },
          then: addDonActive,
        },
      },
    ],
    [
      "OP07-066",
      { effect: { kind: "if", condition: donBehind, then: addDonRested } },
    ],
    [
      "OP07-070",
      {
        effect: {
          kind: "if",
          condition: donBehind,
          then: playFromHand(
            { type: "Foxy Pirates", maxCost: 4 },
            "op07-bigbun-play",
          ),
        },
      },
    ],
    [
      "OP07-072",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                lookAndAdd(5, "op07-porche-look", { type: "Foxy Pirates" })
                  .effect,
                playFromHand(
                  { category: "character", color: "Purple", maxPower: 4_000 },
                  "op07-porche-play",
                ),
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-080",
      {
        effect: payFromTrash(
          2,
          "op07-kaku-cost",
          {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op07-kaku-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-cost",
              binding: "op07-kaku-debuff",
              amount: -3,
              expiresAfterTurns: 0,
            },
          },
          cpCard,
        ),
      },
    ],
    ["OP07-082", { effect: millTwoThenCostDebuff(1, "op07-john-debuff") }],
    [
      // Bandai OP07-085 ruling 1: Stussy can trash itself to pay its own cost.
      "OP07-085",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
            },
            bind: "op07-stussy-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op07-stussy-cost",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op07-stussy-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op07-stussy-ko" },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP07-086", { effect: millTwoThenCostDebuff(2, "op07-spandam-debuff") }],
    ["OP07-088", { effect: buffNamedCard("Rob Lucci", "op07-hattori-buff") }],
    [
      "OP07-090",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: { player: "opponent", zone: "hand" },
              bind: "op07-morgans-trash",
              chooser: "opponent",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op07-morgans-trash",
                to: { player: "opponent", zone: "trash" },
              },
            },
            {
              kind: "select",
              selector: { player: "opponent", zone: "hand" },
              bind: "op07-morgans-reveal",
              count: "all",
              effect: { kind: "reveal", binding: "op07-morgans-reveal" },
            },
            { kind: "draw", player: "opponent", count: 1 },
          ],
        },
      },
    ],
    [
      "OP07-092",
      {
        effect: payFromTrash(
          2,
          "op07-joseph-cost",
          koCostAtMost(1, "op07-joseph-ko"),
          cpCard,
        ),
      },
    ],
    [
      "OP07-093",
      {
        effect: payFromTrash(3, "op07-lucci-cost", {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: { player: "opponent", zone: "hand" },
              bind: "op07-lucci-discard",
              chooser: "opponent",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op07-lucci-discard",
                to: { player: "opponent", zone: "trash" },
              },
            },
            {
              kind: "choose",
              selector: { player: "opponent", zone: "trash" },
              bind: "op07-lucci-bury",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "op07-lucci-bury",
                to: { player: "opponent", zone: "deck", position: "bottom" },
              },
            },
          ],
        }),
      },
    ],
    [
      "OP07-100",
      {
        effect: {
          kind: "if",
          condition: lifeAtMost(2),
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              payFromHand(
                { player: "self", zone: "hand" },
                "op07-edison-discard",
                2,
                { kind: "sequence", effects: [] },
              ),
            ],
          },
        },
      },
    ],
    ["OP07-110", lifeToHandCost(koCostAtMost(2, "op07-york-ko"))],
    [
      "OP07-111",
      lookAndAdd(5, "op07-lilith-look", {
        type: "Egghead",
        excludeName: "Lilith",
      }),
    ],
    [
      "OP07-118",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op07-sabo-cost",
            1,
            {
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
                  bind: "op07-sabo-ko-five",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op07-sabo-ko-five" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 3,
                    excludeBinding: "op07-sabo-ko-five",
                  },
                  bind: "op07-sabo-ko-three",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op07-sabo-ko-three" },
                },
              ],
            },
          ),
        },
      },
    ],
    [
      "OP07-119",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "optional",
              effect: {
                kind: "select",
                selector: { player: "self", zone: "deck", position: "top" },
                bind: "op07-ace-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "op07-ace-life",
                  to: { player: "self", zone: "life", position: "top" },
                },
              },
            },
            {
              kind: "if",
              condition: lifeAtMost(2),
              then: {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Rush",
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
  ],
};
