import {
  SOURCE_BINDING,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus } from "./shared.js";

const OWN_STAGE_UP_TO_FIVE = {
  player: "self" as const,
  zone: "stage" as const,
  maxCost: 5,
};

const haveStageUpToFive: MechanicCondition = {
  kind: "selector-count",
  player: "self",
  selector: { zone: "stage", maxCost: 5 },
  operator: "gte",
  value: 1,
};

const koOwnStage = (bind: string, effect: MechanicEffect): MechanicEffect => ({
  kind: "choose",
  selector: OWN_STAGE_UP_TO_FIVE,
  bind,
  min: 1,
  max: 1,
  effect: {
    kind: "sequence",
    effects: [{ kind: "knock-out", binding: bind }, effect],
  },
});

const stageArrival: MechanicProgram = {
  effect: {
    kind: "sequence",
    effects: [
      { kind: "draw", player: "self", count: 1 },
      { kind: "add-don", player: "self", count: 1, rested: true },
    ],
  },
};

const stagesFromTrash = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "trash", category: "stage" },
  bind,
  min: 0,
  max: 2,
  effect: { kind: "move", binding: bind, to: { player: "self", zone: "hand" } },
});

export const op18PurpleMechanics: SetMechanics = {
  onPlay: [
    [
      "OP18-061",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "look-at", player: "self", count: 5, bind: "op18-061" },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op18-061",
                anyOf: [{ category: "stage" }, { type: "Water Seven" }],
              },
              bind: "op18-061-add",
              min: 0,
              max: 2,
              effect: {
                kind: "move",
                binding: "op18-061-add",
                to: { player: "self", zone: "hand" },
              },
            },
            {
              kind: "select",
              selector: { player: "self", zone: "deck", binding: "op18-061" },
              bind: "op18-061-rest",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "op18-061-rest",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP18-063",
      {
        effect: {
          kind: "if",
          condition: haveStageUpToFive,
          then: {
            kind: "optional",
            effect: koOwnStage("op18-063-cost", {
              kind: "add-don",
              player: "self",
              count: 1,
              rested: true,
            }),
          },
        },
      },
    ],
    [
      "OP18-064",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: donMinus(1, {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxPower: 7000,
                },
                bind: "op18-064-big",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "op18-064-big",
                  restriction: "cannot-attack",
                  expiresAfterTurns: 1,
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxPower: 5000,
                  excludeBinding: "op18-064-big",
                },
                bind: "op18-064-small",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "op18-064-small",
                  restriction: "cannot-attack",
                  expiresAfterTurns: 1,
                },
              },
            ],
          }),
        },
      },
    ],
    [
      "OP18-065",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "Celestial Dragons",
            maxPower: 6000,
          },
          bind: "op18-065-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op18-065-play" },
        }),
      },
    ],
    [
      "OP18-067",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "hand", type: "Big Mom Pirates" },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                type: "Big Mom Pirates",
              },
              bind: "op18-067-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op18-067-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  { kind: "draw", player: "self", count: 2 },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP18-068",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 7,
          },
          bind: "op18-068-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op18-068-lock",
            restriction: "cannot-rest",
            expiresAfterTurns: 1,
          },
        }),
      },
    ],
    [
      // Gate both DON!! -1 and hand trash upfront so donMinus cannot fire with an empty hand.
      "OP18-070",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "field-don",
                player: "self",
                operator: "gte",
                value: 1,
              },
              {
                kind: "selector-count",
                player: "self",
                selector: { zone: "hand" },
                operator: "gte",
                value: 1,
              },
            ],
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op18-070-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "op18-070-cost",
                        to: { player: "self", zone: "trash" },
                      },
                      stagesFromTrash("op18-070-add"),
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP18-075", stageArrival],
    ["OP18-076", stageArrival],
    ["OP18-077", stageArrival],
    ["OP18-078", stageArrival],
  ],
  onKo: [
    [
      "OP18-064",
      { effect: donMinus(1, { kind: "play", binding: SOURCE_BINDING }) },
    ],
  ],
  activateMain: [
    [
      "OP18-060",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                minPower: 8000,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op18-060-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op18-060-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  { kind: "add-don", player: "self", count: 1, rested: false },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP18-066",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: haveStageUpToFive,
            then: koOwnStage("op18-066-cost", {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush",
              expiresAfterTurns: 0,
            }),
          },
        },
      },
    ],
    [
      "OP18-072",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                haveStageUpToFive,
                { kind: "source-played-this-turn" },
              ],
            },
            then: koOwnStage("op18-072-cost", {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op18-072-target",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op18-072-target",
                amount: -3000,
                expiresAfterTurns: 0,
              },
            }),
          },
        },
      },
    ],
    [
      "OP18-075",
      {
        oncePerTurn: false,
        requires: { fieldDon: 2, sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "return-don", player: "self", count: 2 },
              { kind: "update", binding: SOURCE_BINDING, rested: true },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Straw Hat Crew",
                  maxCurrentPower: 7000,
                  rested: true,
                },
                bind: "op18-075-stand",
                min: 0,
                max: 1,
                effect: {
                  kind: "update",
                  binding: "op18-075-stand",
                  rested: false,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP18-077",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "update", binding: SOURCE_BINDING, rested: true },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Straw Hat Crew",
                },
                bind: "op18-077-rush",
                min: 0,
                max: 1,
                effect: {
                  kind: "grant-keyword",
                  binding: "op18-077-rush",
                  keyword: "Rush: Character",
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
    [
      // Omit category on the selector: setting category: 'character' would drop the Leader despite includeLeader.
      "OP18-078",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, restedDon: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "update", binding: SOURCE_BINDING, rested: true },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  includeLeader: true,
                },
                bind: "op18-078-don",
                min: 0,
                max: 4,
                effect: {
                  kind: "attach-don",
                  player: "self",
                  from: "rested",
                  count: 1,
                  target: { binding: "op18-078-don", each: true },
                },
              },
            ],
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP18-076",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "update", binding: SOURCE_BINDING, rested: true },
                {
                  kind: "select",
                  selector: {
                    player: "self",
                    zone: [],
                    includeLeader: true,
                    maxCurrentPower: 5000,
                  },
                  bind: "op18-076-leader",
                  count: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op18-076-leader",
                    amount: 1000,
                    expiresAfterTurns: 0,
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op18-076-characters",
                  min: 0,
                  max: 2,
                  effect: {
                    kind: "modify-power",
                    binding: "op18-076-characters",
                    amount: 1000,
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
  counterEvent: [
    [
      "OP18-074",
      {
        cost: 1,
        power: 4000,
        powerWhen: {
          kind: "selector-count",
          player: "self",
          selector: { zone: "stage", minCost: 5 },
          operator: "gte",
          value: 1,
        },
      },
    ],
  ],
  trigger: [
    ["OP18-074", { effect: donMinus(1, stagesFromTrash("op18-074-add")) }],
  ],
  replacement: [
    [
      "OP18-068",
      {
        opponentEffectOnly: false,
        oncePerTurn: true,
        label: "Return 1 DON!! card to your DON!! deck",
        cost: { kind: "return-don", count: 1 },
      },
    ],
    [
      "OP18-069",
      {
        opponentEffectOnly: false,
        oncePerTurn: false,
        protects: { category: "character", type: "The Franky Family" },
        label: "Return 1 DON!! card and rest this Character",
        cost: { kind: "return-don", count: 1, restsSelf: true },
      },
    ],
    [
      "OP18-071",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", type: "Donquixote Pirates" },
        label: "Return 1 DON!! card to your DON!! deck",
        cost: { kind: "return-don", count: 1 },
      },
    ],
  ],
};
