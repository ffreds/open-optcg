import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  grantAttackActive,
  opponentPlacesAtBottom,
  placeAtTopOrBottom,
  turnLifeFaceDown,
} from "./op11-shared.js";
import {
  donMinus,
  haveNamed,
  lookAndAdd,
  lookAndAddOrTrash,
  paidToHand,
  payFromHand,
} from "./shared.js";

const restOpponentUpToCost = (cost: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost: cost,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

const fishManOrMerfolkLeader = {
  kind: "any-of",
  conditions: [
    { kind: "leader-has-type", player: "self", type: "Fish-Man" },
    { kind: "leader-has-type", player: "self", type: "Merfolk" },
  ],
} as const;

export const op11OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP11-002",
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
              },
              bind: "op11-ain-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op11-ain-debuff",
                amount: -1_000,
                expiresAfterTurns: 0,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCurrentPower: 0,
              },
              bind: "op11-ain-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op11-ain-ko" },
            },
          ],
        },
      },
    ],
    [
      "OP11-004",
      lookAndAdd(5, "op11-kujyaku-look", {
        type: "Navy",
        excludeName: "Kujyaku",
      }),
    ],
    [
      "OP11-008",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op11-doll-cost",
            1,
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
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "op11-doll-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op11-doll-debuff",
                  amount: -6_000,
                  expiresAfterTurns: 0,
                },
              },
            },
          ),
        },
      },
    ],
    [
      "OP11-010",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op11-hibari-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op11-hibari-debuff",
            amount: -2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP11-028",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
          },
          bind: "op11-lord-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op11-lord-lock",
            restriction: "cannot-refresh",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    ["OP11-029", { effect: restOpponentUpToCost(1, "op11-praline-rest") }],
    [
      "OP11-031",
      {
        effect: {
          kind: "if",
          condition: fishManOrMerfolkLeader,
          then: restOpponentUpToCost(5, "op11-jinbe-rest"),
        },
      },
    ],
    [
      "OP11-035",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            canRest: true,
          },
          bind: "op11-tiger-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op11-tiger-rest" },
        },
      },
    ],
    [
      "OP11-036",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Shirahoshi",
          },
          then: lookAndAdd(5, "op11-spotted-look", {
            anyOf: [{ type: "Neptunian" }, { name: "Shirahoshi" }],
          }).effect,
        },
      },
    ],
    [
      "OP11-042",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            {
              player: "self",
              zone: "hand",
              type: "Firetank Pirates",
            },
            "op11-vito-cost",
            1,
            {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush",
              expiresAfterTurns: 0,
            },
          ),
        },
      },
    ],
    [
      "OP11-047",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "The Vinsmoke Family",
          },
          then: lookAndAddOrTrash(5, "op11-reiju-look", {
            typeIncluding: "GERMA",
          }).effect,
        },
      },
    ],
    [
      "OP11-048",
      lookAndAdd(4, "op11-bege-look", {
        anyOf: [{ type: "Firetank Pirates" }, { type: "Straw Hat Crew" }],
        minCost: 2,
      }),
    ],
    [
      "OP11-049",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "look-at", player: "self", count: 3, bind: "op11-carrot" },
            placeAtTopOrBottom("op11-carrot", "op11-carrot-place"),
          ],
        },
      },
    ],
    [
      "OP11-051",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxPower: 5_000,
          },
          bind: "op11-sanji-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op11-sanji-bounce",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP11-054",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-multicolored", player: "self" },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 3 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op11-nami-back",
                min: 2,
                max: 2,
                effect: {
                  kind: "order-to-bottom",
                  binding: "op11-nami-back",
                  to: { player: "self", zone: "deck", position: "top" },
                  alternate: {
                    player: "self",
                    zone: "deck",
                    position: "bottom",
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP11-056",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            minBaseCost: 1,
            maxBaseCost: 1,
          },
          bind: "op11-brook-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op11-brook-bury",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "OP11-063",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Impel Down",
          },
          then: restOpponentUpToCost(3, "op11-sadi-rest"),
        }),
      },
    ],
    [
      "OP11-069",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "top" },
            bind: "op11-brulee-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op11-brulee-cost",
                  to: { player: "self", zone: "hand" },
                },
                paidToHand("op11-brulee-cost", [
                  {
                    kind: "if",
                    condition: {
                      kind: "leader-has-type",
                      player: "self",
                      type: "Big Mom Pirates",
                    },
                    then: {
                      kind: "add-don",
                      player: "self",
                      count: 1,
                      rested: false,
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
      "OP11-070",
      lookAndAdd(5, "op11-pudding-look", {
        type: "Big Mom Pirates",
        minCost: 2,
      }),
    ],
    [
      "OP11-075",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-name",
                player: "self",
                name: "Nico Robin",
              },
              { kind: "field-don", player: "self", operator: "gte", value: 7 },
            ],
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP11-076",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Impel Down",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              type: "Impel Down",
              maxCost: 3,
            },
            bind: "op11-hannyabal-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op11-hannyabal-play" },
          },
        },
      },
    ],
    [
      "OP11-083",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand" },
          bind: "op11-caribou-trash",
          // Bandai OP11-083 Q&A 1: mandatory count with no "up to" uses min: 0 + exhaustive: true so a 1-card hand still trashes 1.
          min: 0,
          max: 2,
          exhaustive: true,
          effect: {
            kind: "move",
            binding: "op11-caribou-trash",
            to: { player: "self", zone: "trash" },
          },
        },
      },
    ],
    ["OP11-084", { effect: { kind: "trash-top", player: "self", count: 3 } }],
    [
      "OP11-085",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            type: "SMILE",
            maxCost: 5,
          },
          bind: "op11-orochi-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op11-orochi-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP11-086",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand" },
          bind: "op11-coribou-trash",
          min: 1,
          max: 1,
          effect: {
            kind: "move",
            binding: "op11-coribou-trash",
            to: { player: "self", zone: "trash" },
          },
        },
      },
    ],
    [
      "OP11-091",
      {
        effect: opponentPlacesAtBottom(
          { zone: "trash", category: "event" },
          3,
          "op11-berry-good",
        ),
      },
    ],
    [
      "OP11-092",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op11-helmeppo-cost",
            1,
            {
              kind: "sequence",
              effects: [
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "trash",
                    category: "character",
                    type: "SWORD",
                    maxCost: 8,
                    excludeName: "Helmeppo",
                  },
                  bind: "op11-helmeppo-play",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      { kind: "play", binding: "op11-helmeppo-play" },
                      {
                        kind: "at-end-of-turn",
                        binding: "op11-helmeppo-play",
                        action: "bury",
                      },
                    ],
                  },
                },
              ],
            },
          ),
        },
      },
    ],
    [
      "OP11-095",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "trash", type: "Navy" },
            bind: "op11-garp-cost",
            min: 3,
            max: 3,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op11-garp-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "attach-don",
                  player: "self",
                  from: "rested",
                  count: 1,
                  target: "leader",
                },
                {
                  kind: "if",
                  condition: {
                    kind: "selector-count",
                    player: "either",
                    selector: {
                      zone: "board",
                      category: "character",
                      minCost: 9,
                    },
                    operator: "gte",
                    value: 1,
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 7,
                    },
                    bind: "op11-garp-ko",
                    min: 0,
                    max: 1,
                    effect: { kind: "knock-out", binding: "op11-garp-ko" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP11-100",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Shirahoshi",
          },
          then: turnLifeFaceDown("op11-otohime-cost", {
            kind: "draw",
            player: "self",
            count: 1,
          }).effect,
        },
      },
    ],
    [
      "OP11-104",
      turnLifeFaceDown("op11-shirley-cost", {
        kind: "sequence",
        effects: [
          { kind: "look-at", player: "self", count: 3, bind: "op11-shirley" },
          {
            kind: "choose",
            selector: {
              player: "self",
              zone: "deck",
              binding: "op11-shirley",
              type: "Fish-Man Island",
            },
            bind: "op11-shirley-add",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op11-shirley-add",
              to: { player: "self", zone: "hand" },
            },
          },
          placeAtTopOrBottom("op11-shirley", "op11-shirley-rest"),
        ],
      }),
    ],
    [
      "OP11-108",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Shirahoshi",
          },
          then: turnLifeFaceDown("op11-neptune-cost", {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op11-neptune-trash",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op11-neptune-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          }).effect,
        },
      },
    ],
    [
      "OP11-109",
      {
        effect: {
          kind: "if",
          condition: haveNamed("Camie"),
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op11-pappag-trash",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op11-pappag-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    ["OP11-119", { effect: grantAttackActive("op11-koby-target") }],
    [
      "OP11-110",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choice",
            branches: [
              {
                id: "top",
                label: "Add the top card of your Life cards to your hand",
                effect: fukaboshi("top"),
              },
              {
                id: "bottom",
                label: "Add the bottom card of your Life cards to your hand",
                effect: fukaboshi("bottom"),
              },
            ],
          },
        },
      },
    ],
  ],
};

function fukaboshi(position: "top" | "bottom"): MechanicEffect {
  return {
    kind: "choose",
    selector: { player: "self", zone: "life", position },
    bind: "op11-fukaboshi-cost",
    min: 1,
    max: 1,
    effect: {
      kind: "sequence",
      effects: [
        {
          kind: "move",
          binding: "op11-fukaboshi-cost",
          to: { player: "self", zone: "hand" },
        },
        paidToHand("op11-fukaboshi-cost", [
          {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 1,
            },
            bind: "op11-fukaboshi-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op11-fukaboshi-ko" },
          },
        ]),
      ],
    },
  };
}
