import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, trashFromOpponentHandBlind } from "./shared.js";

export const op12RosinanteMechanics: SetMechanics = {
  eventMain: [
    [
      // Approximated as [Unblockable]; valid while nothing grants/removes [Blocker] mid-attack or checks [Unblockable] specifically.
      "OP12-077",
      {
        cost: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              name: "Trafalgar Law",
            },
            bind: "silencing-target",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "silencing-target",
                  amount: 2_000,
                  expiresAfterTurns: 0,
                },
                {
                  kind: "grant-keyword",
                  binding: "silencing-target",
                  keyword: "Unblockable",
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "OP12-115",
      {
        cost: 1,
        power: 2_000,
        program: {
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
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                name: "Trafalgar Law",
              },
              bind: "i-love-you-target",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "i-love-you-target",
                to: { player: "self", zone: "hand" },
              },
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "OP14-061",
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
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "vergo-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "vergo-target",
                    amount: -2_000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  activateMain: [
    [
      // handCardsMatching prunes a strictly losing DON!! -1 with no Law to play (intentional restriction beyond printed text).
      "OP12-061",
      {
        oncePerTurn: true,
        requires: {
          fieldDon: 1,
          handCardsMatching: {
            // Must stay minBaseCost (not minCost) to match playCostFromHand's printed-cost check, or the gate offers an undiscountable Law.
            match: {
              category: "character",
              name: "Trafalgar Law",
              minBaseCost: 4,
            },
            count: 1,
          },
        },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "return-don", player: "self", count: 1 },
              {
                kind: "discount-next-play",
                player: "self",
                name: "Trafalgar Law",
                minCost: 4,
                amount: 2,
              },
            ],
          },
        },
      },
    ],
    [
      "OP10-065",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              { kind: "rest", binding: SOURCE_BINDING },
              lookAndAdd(5, "sugar-looked", { type: "Donquixote Pirates" })
                .effect,
            ],
          },
        },
      },
    ],
    [
      "EB03-062",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "law-discard",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "law-discard",
                  to: { player: "self", zone: "trash" },
                },
              },
              {
                kind: "move",
                binding: SOURCE_BINDING,
                to: { player: "self", zone: "trash" },
              },
              {
                kind: "select",
                selector: { player: "self", zone: "deck", position: "top" },
                bind: "law-life",
                count: 1,
                effect: {
                  kind: "move",
                  binding: "law-life",
                  to: { player: "self", zone: "life", position: "top" },
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  name: "Trafalgar Law",
                  maxCost: 7,
                },
                bind: "law-cheat",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "law-cheat" },
              },
            ],
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "OP09-069",
      lookAndAdd(4, "op09-law-looked", {
        anyOf: [{ type: "Straw Hat Crew" }, { type: "Heart Pirates" }],
        minCost: 2,
      }),
    ],
    ["OP12-108", lookAndAdd(5, "op12-rosi-looked", { name: "Trafalgar Law" })],
    [
      "OP12-073",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don-versus",
            player: "self",
            operator: "lte",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "add-don",
                player: "self",
                count: 1,
                rested: false,
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  anyOf: [
                    { name: "Donquixote Rosinante" },
                    { type: "Heart Pirates" },
                  ],
                },
                bind: "op12-073-buff",
                count: "all",
                effect: {
                  kind: "modify-power",
                  binding: "op12-073-buff",
                  amount: 1_000,
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    [
      // "Then" continues the catch-up "If" clause per Bandai OP14-078/OP14-112 rulings, so the DON!! arrives only when not ahead.
      "EB04-038",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don-versus",
            player: "self",
            operator: "lte",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              { kind: "add-don", player: "self", count: 1, rested: false },
            ],
          },
        },
      },
    ],
    [
      // Gated before DON!! -1 so paying never yields nothing; controller picks 2 face-down cards from opponent's hand (Bandai ST10-010 Q&A).
      "ST10-010",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "hand",
            operator: "gte",
            value: 7,
          },
          then: {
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
                  trashFromOpponentHandBlind(2, "law-hand-trash"),
                ],
              },
            },
          },
        },
      },
    ],
  ],
  trigger: [
    [
      "OP12-112",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-multicolored", player: "self" },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    ["OP12-077", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
};
