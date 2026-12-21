import { donMinus, lookAndAdd } from "./shared.js";
import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

const claimTheOnePiece = {
  effect: {
    kind: "if" as const,
    condition: {
      kind: "any-of" as const,
      conditions: [
        {
          kind: "leader-has-type" as const,
          player: "self" as const,
          type: "Animal Kingdom Pirates",
        },
        {
          kind: "leader-has-type" as const,
          player: "self" as const,
          type: "Big Mom Pirates",
        },
      ],
    },
    then: lookAndAdd(5, "op07-claim-look", {
      anyOf: [{ type: "Animal Kingdom Pirates" }, { type: "Big Mom Pirates" }],
    }).effect,
  },
};

export const op17KaidoMechanics: SetMechanics = {
  replacement: [
    [
      "EB04-030",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        label: "Return 1 DON!! card to your DON!! deck",
        cost: { kind: "return-don", count: 1 },
      },
    ],
    [
      "EB04-031",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        label: "Return 1 DON!! card to your DON!! deck",
        cost: { kind: "return-don", count: 1 },
      },
    ],
  ],
  onPlay: [
    [
      "EB04-030",
      {
        effect: donMinus(2, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Animal Kingdom Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Rush",
                expiresAfterTurns: 0,
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 7,
                },
                bind: "eb04-kaido-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "eb04-kaido-rest" },
              },
            ],
          },
        }),
      },
    ],
    [
      "EB04-032",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "hand", type: "Animal Kingdom Pirates" },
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
                  selector: {
                    player: "self",
                    zone: "hand",
                    type: "Animal Kingdom Pirates",
                  },
                  bind: "eb04-queen-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "eb04-queen-cost",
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
  ],
  activateMain: [
    [
      "EB04-031",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Animal Kingdom Pirates",
                },
                {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    category: "character",
                    name: "King",
                  },
                  operator: "lte",
                  value: 1,
                },
              ],
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "add-don", player: "self", count: 1, rested: false },
                { kind: "add-don", player: "self", count: 1, rested: true },
              ],
            },
          },
        },
      },
    ],
    [
      "EB04-032",
      {
        oncePerTurn: true,
        requires: { activeDon: 2 },
        program: {
          effect: {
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
                    type: "Animal Kingdom Pirates",
                  },
                  then: {
                    kind: "add-don",
                    player: "self",
                    count: 1,
                    rested: true,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  eventMain: [["OP07-077", { cost: 1, program: claimTheOnePiece }]],
  trigger: [["OP07-077", claimTheOnePiece]],
};
