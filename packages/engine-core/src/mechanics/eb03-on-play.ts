import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd, playVanillaBody } from "./shared.js";

export const bankDeckTopOnLife = (bind: string) =>
  ({
    kind: "select",
    selector: { player: "self", zone: "deck", position: "top" },
    bind,
    count: 1,
    effect: {
      kind: "move",
      binding: bind,
      to: { player: "self", zone: "life", position: "top" },
    },
  }) as const;

export const swordAttacksActive = {
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "board",
      includeLeader: true,
      type: "SWORD",
    },
    bind: "eb03-hibari-target",
    min: 0,
    max: 1,
    effect: {
      kind: "grant-attack-active",
      binding: "eb03-hibari-target",
      expiresAfterTurns: 0,
    },
  },
} as const;

export const eb03OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "EB03-003",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-name", player: "self", name: "Uta" },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              playVanillaBody("hand", "eb03-uta-body"),
            ],
          },
        },
      },
    ],
    [
      "EB03-005",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-name", player: "self", name: "Sugar" },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              type: "Donquixote Pirates",
              maxPower: 6_000,
            },
            bind: "eb03-sugar-body",
            min: 0,
            max: 1,
            effect: {
              kind: "play",
              binding: "eb03-sugar-body",
              rested: true,
            },
          },
        },
      },
    ],
    [
      // Must use min:1 choose (not select) so the interpreter skips the nested draw if the Leader is already rested.
      "EB03-006",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              category: "leader",
              rested: false,
            },
            bind: "eb03-nami-leader",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "eb03-nami-leader",
                  amount: -5_000,
                  expiresAfterTurns: 0,
                },
                { kind: "draw", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
    ["EB03-008", swordAttacksActive],
    [
      "EB03-010",
      lookAndAdd(5, "eb03-monet-looked", {
        anyOf: [
          { category: "character", maxPower: 1_000 },
          { category: "event" },
        ],
      }),
    ],
    [
      "EB03-016",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Kouzuki Oden",
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    [
      "EB03-017",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Supernovas",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "activate-don", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 8,
                },
                bind: "eb03-bonney-freeze",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "eb03-bonney-freeze",
                  restriction: "cannot-rest",
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB03-021",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "eb03-alvida-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb03-alvida-cost",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxPower: 4_000,
                  },
                  bind: "eb03-alvida-small",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "eb03-alvida-small",
                    to: { player: "owner", zone: "deck", position: "bottom" },
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "either",
                    zone: "board",
                    category: "character",
                    maxBaseCost: 3,
                  },
                  bind: "eb03-alvida-cheap",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "eb03-alvida-cheap",
                    to: { player: "owner", zone: "deck", position: "bottom" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-022",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 4,
          },
          bind: "eb03-isuka-bury",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "eb03-isuka-bury",
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
    [
      "EB03-023",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "eb03-kaya-looked",
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "eb03-kaya-looked",
              },
              bind: "eb03-kaya-place",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "eb03-kaya-place",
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
    ],
    [
      "EB03-024",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                maxCost: 5,
                anyOf: [{ type: "Alabasta" }, { type: "Straw Hat Crew" }],
              },
              bind: "eb03-vivi-body",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb03-vivi-body" },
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
    ],
    [
      "EB03-025",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: "eb03-hina-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb03-hina-cost",
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "either",
                    zone: "board",
                    category: "character",
                    minPower: 6_000,
                    maxPower: 6_000,
                  },
                  bind: "eb03-hina-bounce",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "eb03-hina-bounce",
                    to: { player: "owner", zone: "hand" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-026",
      {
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
            bind: "eb03-hancock-bury",
            min: 1,
            max: 1,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "eb03-hancock-bury",
              to: { player: "owner", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "EB03-027",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            minPower: 7_000,
            maxPower: 7_000,
          },
          bind: "eb03-marguerite-bounce",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "eb03-marguerite-bounce",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    [
      "EB03-028",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "hand" },
          bind: "eb03-yu-discard",
          min: 1,
          max: 1,
          effect: {
            kind: "move",
            binding: "eb03-yu-discard",
            to: { player: "self", zone: "trash" },
          },
        },
      },
    ],
    [
      "EB03-031",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: { kind: "leader-has-name", player: "self", name: "Sanji" },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "event",
              maxCost: 7,
            },
            bind: "eb03-reiju-event",
            min: 0,
            max: 1,
            effect: {
              kind: "activate-event",
              binding: "eb03-reiju-event",
              mainOnly: true,
            },
          },
        }),
      },
    ],
    [
      "EB03-034",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb03-linlin-stack",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb03-linlin-stack",
                to: { player: "self", zone: "deck", position: "top" },
              },
            },
            { kind: "add-don", player: "self", count: 1, rested: false },
          ],
        },
      },
    ],
    [
      "EB03-036",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxBaseCost: 3,
          },
          bind: "eb03-baby5-ko",
          min: 0,
          max: 2,
          effect: { kind: "knock-out", binding: "eb03-baby5-ko" },
        }),
      },
    ],
    [
      "EB03-037",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 7,
          },
          then: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              type: "ODYSSEY",
            },
            bind: "eb03-lim-buff",
            count: "all",
            effect: {
              kind: "modify-power",
              binding: "eb03-lim-buff",
              amount: 1_000,
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "EB03-039",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Animal Kingdom Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "eb03-ulti-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "eb03-ulti-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
              playVanillaBody("trash", "eb03-ulti-body"),
            ],
          },
        },
      },
    ],
    [
      "EB03-041",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "hand", type: "Navy" },
            bind: "eb03-kujyaku-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb03-kujyaku-cost",
                  to: { player: "self", zone: "trash" },
                },
                { kind: "draw", player: "self", count: 2 },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-043",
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
            bind: "eb03-stussy-cost",
            min: 2,
            max: 2,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "order-to-bottom",
                  binding: "eb03-stussy-cost",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 4,
                  },
                  bind: "eb03-stussy-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "eb03-stussy-ko" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-044",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "eb03-maria-looked", { name: "Onigashima Island" })
              .effect,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                name: "Onigashima Island",
              },
              bind: "eb03-maria-stage",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb03-maria-stage" },
            },
          ],
        },
      },
    ],
    [
      "EB03-045",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "give-rested-don", player: "self", count: 1 },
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
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  type: "Thriller Bark Pirates",
                  maxCost: 2,
                  excludeSource: true,
                },
                bind: "eb03-perona-body",
                min: 0,
                max: 1,
                effect: {
                  kind: "play",
                  binding: "eb03-perona-body",
                  rested: true,
                },
              },
            },
          ],
        },
      },
    ],
    [
      "EB03-046",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              {
                kind: "selector-count",
                player: "either",
                selector: {
                  zone: "board",
                  category: "character",
                  maxCost: 0,
                },
                operator: "gte",
                value: 1,
              },
              {
                kind: "selector-count",
                player: "either",
                selector: {
                  zone: "board",
                  category: "character",
                  minCost: 8,
                },
                operator: "gte",
                value: 1,
              },
            ],
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    ["EB03-047", { effect: { kind: "trash-top", player: "self", count: 3 } }],
    [
      "EB03-048",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "eb03-rebecca-looked", {
              category: "stage",
              type: "Dressrosa",
            }).effect,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "stage",
                type: "Dressrosa",
                minCost: 1,
                maxCost: 1,
              },
              bind: "eb03-rebecca-stage",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb03-rebecca-stage" },
            },
          ],
        },
      },
    ],
    [
      "EB03-050",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Sky Island",
          },
          bind: "eb03-conis-target",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "eb03-conis-target",
            keyword: "Double Attack",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "EB03-051",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "life", faceUp: true },
            operator: "gte",
            value: 1,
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
                  maxCost: 2,
                },
                bind: "eb03-smoothie-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "eb03-smoothie-ko" },
              },
              {
                kind: "select",
                selector: { player: "self", zone: "life" },
                bind: "eb03-smoothie-life",
                count: "all",
                effect: {
                  kind: "update",
                  binding: "eb03-smoothie-life",
                  faceUp: false,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB03-054",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "edge" },
            bind: "eb03-robin-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb03-robin-cost",
                  to: { player: "self", zone: "trash" },
                },
                bankDeckTopOnLife("eb03-robin-bank"),
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-056",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "life",
              position: "edge",
              faceUp: false,
            },
            bind: "eb03-betty-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "update",
                  binding: "eb03-betty-cost",
                  faceUp: true,
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxBaseCost: 3,
                  },
                  bind: "eb03-betty-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "eb03-betty-ko" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-057",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Land of Wano",
          },
          then: {
            kind: "attach-don",
            player: "self",
            from: "rested",
            count: 3,
            target: "leader",
          },
        },
      },
    ],
    [
      // Keep the your-turn gate: Trigger can play this card on the opponent's turn, where On Play must not draw.
      "EB03-058",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "turn-player", player: "self" },
              {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "lte",
                value: 2,
              },
            ],
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    [
      "EB03-059",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "Egghead" },
              {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "gte",
                value: 2,
              },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              hasTrigger: true,
            },
            bind: "eb03-snake-bank",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "eb03-snake-bank",
              to: { player: "self", zone: "life", position: "top" },
              faceUp: true,
            },
          },
        },
      },
    ],
  ],
};
