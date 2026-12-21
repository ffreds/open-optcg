import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd, payFromHand } from "./shared.js";

const digExcludingSelf = (type: string, name: string, bind: string) =>
  lookAndAdd(5, bind, { type, excludeName: name });

export const prb02OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "PRB02-003",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            {
              player: "self",
              zone: "hand",
              category: "character",
              minPower: 6_000,
            },
            "prb02-roux-cost",
            1,
            { kind: "draw", player: "self", count: 2 },
          ),
        },
      },
    ],
    [
      "PRB02-005",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "turn-player", player: "self" },
              { kind: "leader-multicolored", player: "self" },
              {
                kind: "field-don",
                player: "opponent",
                operator: "lte",
                value: 7,
              },
            ],
          },
          then: {
            kind: "rest-don-at-next-main",
            player: "opponent",
            count: 1,
          },
        },
      },
    ],
    [
      "PRB02-007",
      digExcludingSelf("The Seven Warlords of the Sea", "Jinbe", "prb02-jinbe"),
    ],
    [
      "PRB02-010",
      {
        effect: donMinus(2, {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Big Mom Pirates",
              },
              {
                kind: "field-don",
                player: "opponent",
                operator: "gte",
                value: 6,
              },
            ],
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  type: "Big Mom Pirates",
                  minPower: 6_000,
                  maxPower: 8_000,
                },
                bind: "prb02-pudding-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "prb02-pudding-play" },
              },
            ],
          },
        }),
      },
    ],
    [
      "PRB02-011",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-multicolored", player: "self" },
          then: { kind: "add-don", player: "self", count: 1, rested: true },
        },
      },
    ],
    ["PRB02-012", digExcludingSelf("Straw Hat Crew", "Nami", "prb02-nami")],
    [
      "PRB02-013",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Thriller Bark Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  maxCost: 4,
                  excludeSource: true,
                },
                bind: "prb02-moria-play",
                min: 0,
                max: 1,
                effect: {
                  kind: "play",
                  binding: "prb02-moria-play",
                  rested: true,
                },
              },
              { kind: "give-rested-don", player: "self", count: 1 },
            ],
          },
        },
      },
    ],
    [
      "PRB02-017",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", hasTrigger: true },
            "prb02-hancock-cost",
            1,
            {
              kind: "choice",
              branches: [
                {
                  id: "leader",
                  label: "Lock your opponent's rested Leader",
                  effect: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: [],
                      includeLeader: true,
                      rested: true,
                    },
                    bind: "prb02-hancock-leader",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "restrict",
                      binding: "prb02-hancock-leader",
                      restriction: "cannot-attack",
                      expiresAfterTurns: 1,
                    },
                  },
                },
                {
                  id: "character",
                  label: "Lock 1 of your opponent's Characters",
                  effect: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      excludeName: "Monkey.D.Luffy",
                    },
                    bind: "prb02-hancock-character",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "restrict",
                      binding: "prb02-hancock-character",
                      restriction: "cannot-attack",
                      expiresAfterTurns: 1,
                    },
                  },
                },
              ],
            },
          ),
        },
      },
    ],
    [
      "PRB02-018",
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
            kind: "choose",
            selector: {
              player: "self",
              zone: ["hand", "trash"],
              minCost: 2,
              maxCost: 2,
              anyOf: [
                { name: "Sabo" },
                { name: "Portgas.D.Ace" },
                { name: "Monkey.D.Luffy" },
              ],
            },
            bind: "prb02-ace-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "prb02-ace-play" },
          },
        },
      },
    ],
  ],
};
