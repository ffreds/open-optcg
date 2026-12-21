import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { anyGivenDon, addRestedDon, trashAtLeast } from "./op13-shared.js";
import { turnLifeFaceUp } from "./op11-shared.js";
import { lookAndAdd, lookAndAddOrTrash } from "./shared.js";

const imuLeader = {
  kind: "leader-has-name",
  player: "self",
  name: "Imu",
} as const;

const buffNamed = (
  name: string,
  amount: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "board", includeLeader: true, name },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount,
    expiresAfterTurns: 0,
  },
});

export const op13EventPrograms: Record<string, MechanicProgram> = {
  "OP13-020": {
    effect: {
      kind: "choose",
      selector: { player: "opponent", zone: "board", category: "character" },
      bind: "op13-meteor-debuff",
      min: 0,
      max: 1,
      effect: {
        kind: "modify-power",
        binding: "op13-meteor-debuff",
        amount: -5_000,
        expiresAfterTurns: 0,
      },
    },
  },
  "OP13-096": lookAndAddOrTrash(3, "op13-elders-look", {
    type: "Celestial Dragons",
    excludeName: "The Five Elders Are at Your Service!!!",
  }),
  "OP13-116": lookAndAdd(5, "op13-pirate-king-look", {
    type: "Supernovas",
    category: "character",
  }),
};

export const op13MainMechanics: SetMechanics = {
  activateMain: [
    [
      "OP13-081",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "trash" },
              bind: "op13-koala-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op13-koala-cost",
                    to: { player: "self", zone: "deck", position: "bottom" },
                  },
                  { kind: "give-rested-don", player: "self", count: 1 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP13-015",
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
                buffNamed("Monkey.D.Luffy", 2_000, "op13-makino-buff"),
              ],
            },
          },
        },
      },
    ],
    [
      "OP13-022",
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
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    maxPower: 2_000,
                  },
                  bind: "op13-windmill-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op13-windmill-buff",
                    amount: 1_000,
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
      "OP13-026",
      {
        oncePerTurn: true,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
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
    ],
    [
      "OP13-079",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: ["board", "hand"],
                anyOf: [
                  { zone: "board", type: "Celestial Dragons" },
                  { zone: "hand" },
                ],
              },
              bind: "op13-imu-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op13-imu-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  { kind: "draw", player: "self", count: 1 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP13-082",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, handCards: 1 },
        program: {
          effect: {
            kind: "if",
            condition: imuLeader,
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op13-elders-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest-don", player: "self", count: 1 },
                    {
                      kind: "move",
                      binding: "op13-elders-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "board",
                        category: "character",
                      },
                      bind: "op13-elders-wipe",
                      count: "all",
                      effect: {
                        kind: "move",
                        binding: "op13-elders-wipe",
                        to: { player: "self", zone: "trash" },
                      },
                    },
                    {
                      kind: "choose",
                      selector: {
                        player: "self",
                        zone: "trash",
                        category: "character",
                        type: "Five Elders",
                        minPower: 5_000,
                        maxPower: 5_000,
                      },
                      bind: "op13-elders-revive",
                      min: 0,
                      max: 5,
                      distinctNames: true,
                      effect: { kind: "play", binding: "op13-elders-revive" },
                    },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "OP13-099",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, activeDon: 3 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                { kind: "rest-don", player: "self", count: 3 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    color: "Black",
                    type: "Five Elders",
                    maxCostFromFieldDon: "self",
                  },
                  bind: "op13-throne-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op13-throne-play" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Bandai OP13-102#1 Q&A: failing the Life check skips both the draw and the subsequent rest.
      "OP13-102",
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
                  kind: "if",
                  condition: {
                    kind: "life-versus",
                    player: "self",
                    operator: "lte",
                  },
                  then: {
                    kind: "sequence",
                    effects: [
                      { kind: "draw", player: "self", count: 1 },
                      restOpponentUpToCost(3, "op13-edison-rest"),
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP13-120",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                },
                bind: "op13-sabo-cost",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-cost",
                  binding: "op13-sabo-cost",
                  amount: 2,
                  expiresAfterTurns: 1,
                },
              },
              {
                kind: "attach-don",
                player: "self",
                from: "rested",
                count: 1,
                target: "leader",
              },
            ],
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP13-019",
      {
        cost: 1,
        restDon: 4,
        program: {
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
                bind: "op13-ace-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op13-ace-debuff",
                  amount: -3000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCurrentPower: 3000,
                },
                bind: "op13-ace-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op13-ace-ko" },
              },
            ],
          },
        },
      },
    ],
    [
      // Uses give-rested-don so Leader can be chosen; attach-don binding lookup only searches the board.
      "OP13-021",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "give-rested-don",
                player: "self",
                count: 1,
                name: "Monkey.D.Luffy",
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "op13-gatling-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op13-gatling-debuff",
                  amount: -2000,
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP13-040",
      {
        cost: 1,
        restDon: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 7,
            },
            bind: "op13-all-out",
            min: 0,
            max: 2,
            effect: {
              kind: "restrict",
              binding: "op13-all-out",
              restriction: "cannot-refresh",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    ["OP13-116", { cost: 1, program: op13EventPrograms["OP13-116"]! }],
    ["OP13-020", { cost: 3, program: op13EventPrograms["OP13-020"]! }],
    [
      "OP13-038",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              restOpponentUpToCost(5, "op13-elephant-rest"),
              { kind: "activate-don-at-end-of-turn", player: "self", count: 2 },
            ],
          },
        },
      },
    ],
    [
      "OP13-057",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 1,
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "op13-bowed-leader",
              count: "all",
              effect: {
                kind: "grant-keyword",
                binding: "op13-bowed-leader",
                keyword: "Unblockable",
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
    [
      "OP13-058",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 3_000,
            },
            bind: "op13-pyreapple-bury",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op13-pyreapple-bury",
              to: { player: "owner", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "OP13-059",
      {
        cost: 4,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
              },
              bind: "op13-punk-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op13-punk-cost",
                    to: { player: "owner", zone: "hand" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "either",
                      zone: "board",
                      category: "character",
                      maxCost: 6,
                    },
                    bind: "op13-punk-bounce",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op13-punk-bounce",
                      to: { player: "owner", zone: "hand" },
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
      "OP13-075",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "leader-has-name",
                  player: "self",
                  name: "Gol.D.Roger",
                },
                anyGivenDon,
              ],
            },
            then: addRestedDon,
          },
        },
      },
    ],
    [
      "OP13-077",
      {
        cost: 1,
        restDon: 3,
        program: {
          effect: {
            kind: "if",
            condition: anyGivenDon,
            then: {
              kind: "sequence",
              effects: [
                koOpponentMaxPower(4_000, "op13-top-ko-four"),
                koOpponentMaxPower(3_000, "op13-top-ko-three"),
              ],
            },
          },
        },
      },
    ],
    ["OP13-096", { cost: 1, program: op13EventPrograms["OP13-096"]! }],
    [
      "OP13-097",
      {
        cost: 1,
        restDon: 5,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "every-character-matches",
              player: "self",
              selector: { zone: "board", type: "Celestial Dragons" },
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxBaseCost: 6,
              },
              bind: "op13-equilibrium-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op13-equilibrium-ko" },
            },
          },
        },
      },
    ],
    [
      "OP13-098",
      {
        cost: 1,
        restDon: 1,
        program: {
          effect: {
            kind: "if",
            condition: imuLeader,
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "stage",
                minBaseCost: 7,
                maxBaseCost: 7,
              },
              bind: "op13-never-existed",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op13-never-existed" },
            },
          },
        },
      },
    ],
    [
      "OP13-117",
      {
        cost: 5,
        program: turnLifeFaceUp("op13-dawn-stamp-cost", {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxBaseCost: 6,
          },
          bind: "op13-dawn-stamp-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op13-dawn-stamp-ko" },
        }),
      },
    ],
  ],
};

function restOpponentUpToCost(cost: number, bind: string): MechanicEffect {
  return {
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
  };
}

function koOpponentMaxPower(power: number, bind: string): MechanicEffect {
  return {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      maxPower: power,
    },
    bind,
    min: 0,
    max: 1,
    effect: { kind: "knock-out", binding: bind },
  };
}

export { koOpponentMaxPower, restOpponentUpToCost, trashAtLeast };
