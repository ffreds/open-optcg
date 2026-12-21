import { SOURCE_BINDING, restableCards } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { elbaphGiantOut, lifeToHandCost, lookAndAdd } from "./shared.js";

export const op17MainMechanics: SetMechanics = {
  eventMain: [
    [
      "OP17-097",
      {
        cost: 1,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op17-rage-all",
            count: "all",
            effect: {
              kind: "modify-cost",
              binding: "op17-rage-all",
              amount: -1,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-098",
      {
        cost: 1,
        restDon: 6,
        program: {
          effect: {
            kind: "if",
            condition: elbaphGiantOut,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 6,
              },
              bind: "op17-kong-ko",
              min: 0,
              max: 2,
              effect: { kind: "knock-out", binding: "op17-kong-ko" },
            },
          },
        },
      },
    ],
    [
      "OP17-078",
      {
        cost: 2,
        restDon: 2,
        trashFromHand: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-bagua-cost",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op17-bagua-cost",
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
                  count: 3,
                  rested: true,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-115",
      {
        cost: 1,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              category: "leader",
              name: "Charlotte Linlin",
            },
            bind: "op17-honour-leader",
            count: 1,
            effect: {
              kind: "grant-keyword",
              binding: "op17-honour-leader",
              keyword: "Unblockable",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-019",
      {
        cost: 1,
        program: lookAndAdd(5, "op17-019-look", {
          typeIncluding: "Whitebeard Pirates",
        }),
      },
    ],
    [
      "OP17-037",
      {
        cost: 1,
        program: lookAndAdd(5, "op17-037-look", {
          typeIncluding: "Red-Haired Pirates",
        }),
      },
    ],
    [
      "OP17-038",
      {
        cost: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: restableCards("self"),
              operator: "gte",
              value: 4,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "choose",
                    selector: restableCards("self"),
                    bind: "op17-038-cost",
                    min: 4,
                    max: 4,
                    effect: { kind: "rest", binding: "op17-038-cost" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      canRest: true,
                    },
                    bind: "op17-038-target",
                    min: 0,
                    max: 1,
                    effect: { kind: "rest", binding: "op17-038-target" },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP17-077",
      {
        cost: 1,
        restDon: 3,
        trashFromHand: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-077-cost",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op17-077-cost",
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
                  count: 3,
                  rested: true,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-036",
      {
        cost: 1,
        restDon: 6,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "opponent", zone: "board" },
                bind: "op17-036-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op17-036-rest" },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  rested: true,
                  maxCost: 6,
                },
                bind: "op17-036-ko",
                min: 0,
                max: 2,
                effect: { kind: "knock-out", binding: "op17-036-ko" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-055",
      {
        cost: 0,
        restDon: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              name: "Rocks.D.Xebec",
            },
            bind: "op17-055-target",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-keyword",
              binding: "op17-055-target",
              keyword: "Unblockable",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-056",
      {
        cost: 0,
        restDon: 5,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 6,
            },
            bind: "op17-056-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op17-056-bounce",
              to: { player: "opponent", zone: "hand" },
            },
          },
        },
      },
    ],
    [
      "OP17-018",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "choose",
            selector: { player: "opponent", zone: "stage" },
            bind: "op17-018-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op17-018-ko" },
          },
        },
      },
    ],
    [
      "OP17-116",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "choose",
            selector: { player: "opponent", zone: "stage" },
            bind: "op17-116-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op17-116-ko" },
          },
        },
      },
    ],
  ],
  activateMain: [
    [
      // Keep each branch's if-gate: rest-don rests 0 when none are active, so an ungated choice branch would pay nothing and still resolve.
      "OP17-020",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choice",
              branches: [
                {
                  id: "hand",
                  label: "Trash 1 from hand",
                  effect: {
                    kind: "if",
                    condition: {
                      kind: "zone-count",
                      player: "self",
                      zone: "hand",
                      operator: "gte",
                      value: 1,
                    },
                    then: {
                      kind: "sequence",
                      effects: [
                        {
                          kind: "choose",
                          selector: { player: "self", zone: "hand" },
                          bind: "op17-shanks020-hand",
                          min: 1,
                          max: 1,
                          effect: {
                            kind: "move",
                            binding: "op17-shanks020-hand",
                            to: { player: "self", zone: "trash" },
                          },
                        },
                        {
                          kind: "choose",
                          selector: {
                            player: "opponent",
                            zone: "board",
                            category: "character",
                            rested: true,
                          },
                          bind: "op17-shanks020-target-hand",
                          min: 0,
                          max: 1,
                          effect: {
                            kind: "restrict",
                            binding: "op17-shanks020-target-hand",
                            restriction: "cannot-refresh",
                            expiresAfterTurns: 1,
                          },
                        },
                      ],
                    },
                  },
                },
                {
                  id: "don",
                  label: "Rest 1 DON!!",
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
                            player: "opponent",
                            zone: "board",
                            category: "character",
                            rested: true,
                          },
                          bind: "op17-shanks020-target-don",
                          min: 0,
                          max: 1,
                          effect: {
                            kind: "restrict",
                            binding: "op17-shanks020-target-don",
                            restriction: "cannot-refresh",
                            expiresAfterTurns: 1,
                          },
                        },
                      ],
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
      "OP17-044",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                { kind: "draw", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op17-captainjohn-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-captainjohn-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Bandai OP-17 Q&A: omit category so a Leader treated as having all card names counts as another [Fossa].
      "OP17-010",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: {
                zone: "board",
                category: "character",
                minCurrentPower: 10_000,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: "board",
                  includeLeader: true,
                  name: "Fossa",
                  excludeSource: true,
                },
                operator: "eq",
                value: 0,
              },
              then: {
                kind: "sequence",
                effects: [
                  {
                    kind: "grant-keyword",
                    binding: SOURCE_BINDING,
                    keyword: "Blocker",
                    expiresAfterTurns: 1,
                  },
                  {
                    kind: "modify-power",
                    binding: SOURCE_BINDING,
                    amount: 2_000,
                    expiresAfterTurns: 1,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP17-030",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "hand",
              operator: "lte",
              value: 5,
            },
            then: { kind: "activate-don", player: "self", count: 1 },
          },
        },
      },
    ],
    [
      "OP17-053",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op17-barbell-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op17-barbell-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "modify-power",
                    binding: SOURCE_BINDING,
                    amount: 3_000,
                    expiresAfterTurns: 0,
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP17-101",
      {
        oncePerTurn: true,
        program: lifeToHandCost(
          {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op17-caribou-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-caribou-debuff",
              amount: -3_000,
              expiresAfterTurns: 0,
            },
          },
          "top",
        ),
      },
    ],
    [
      "OP17-034",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-power",
              player: "opponent",
              operator: "gte",
              value: 6_000,
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "activate-don", player: "self", count: 1 },
                {
                  kind: "if",
                  condition: {
                    kind: "leader-has-type",
                    player: "self",
                    type: "Red-Haired Pirates",
                  },
                  then: {
                    kind: "set-leader-base-power",
                    player: "self",
                    value: 6_000,
                    expiresAfterTurns: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Gate on fieldDon (not activeDon): DON!! -1 returns rested DON!! first, and a 10-cost play leaves DON!! rested.
      "OP17-063",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "return-don", player: "self", count: 1 },
              {
                kind: "if",
                condition: { kind: "source-played-this-turn" },
                then: {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 6,
                  },
                  bind: "op17-kaido063-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "negate",
                        binding: "op17-kaido063-target",
                        expiresAfterTurns: 0,
                      },
                      { kind: "knock-out", binding: "op17-kaido063-target" },
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-025",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Shanks",
            },
            then: {
              kind: "attach-don",
              player: "self",
              from: "rested",
              count: 1,
              target: "leader",
            },
          },
        },
      },
    ],
    [
      "OP17-054",
      {
        oncePerTurn: false,
        requires: { activeDon: 3 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 3 },
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: { player: "opponent", zone: "board" },
                  bind: "op17-stussy-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "restrict",
                    binding: "op17-stussy-target",
                    restriction: "cannot-attack",
                    expiresAfterTurns: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-061",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    anyOf: [
                      { name: "King" },
                      { name: "Queen" },
                      { name: "Jack" },
                    ],
                  },
                  bind: "op17-lead-performers-play",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "play",
                    binding: "op17-lead-performers-play",
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
};
