import type { MechanicEffect, MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { powerDebuff } from "./op08-shared.js";
import { BAROQUE_LEADER } from "./st38-shared.js";

const drawOneTrashOne = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 1 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: bind,
        to: { player: "self", zone: "trash" },
      },
    },
  ],
});

const st38BounceTwo: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "either",
      zone: "board",
      category: "character",
      maxCost: 2,
    },
    bind: "st38-004-bounce",
    min: 0,
    max: 1,
    effect: {
      kind: "move",
      binding: "st38-004-bounce",
      to: { player: "owner", zone: "hand" },
    },
  },
};

const st38ScryAndCycle: MechanicProgram = {
  effect: {
    kind: "sequence",
    effects: [
      {
        kind: "look-at",
        player: "self",
        count: 3,
        bind: "st38-005-look",
      },
      {
        kind: "select",
        selector: {
          player: "self",
          zone: "deck",
          binding: "st38-005-look",
        },
        bind: "st38-005-place",
        count: "all",
        effect: {
          kind: "order-to-bottom",
          binding: "st38-005-place",
          to: { player: "self", zone: "deck", position: "bottom" },
          alternate: { player: "self", zone: "deck", position: "top" },
        },
      },
      drawOneTrashOne("st38-005-trash"),
    ],
  },
};

const st38CrocodileModal: MechanicProgram = {
  effect: {
    kind: "choice",
    branches: [
      {
        id: "play-from-trash",
        label:
          "Play up to 1 cost 5 or less {Baroque Works} Character from trash",
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "Baroque Works",
            maxCost: 5,
          },
          bind: "st38-008-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st38-008-play" },
        },
      },
      {
        id: "ko-opponent",
        label: "K.O. up to 1 opponent Character with cost 5 or less",
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 5,
          },
          bind: "st38-008-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st38-008-ko" },
        },
      },
    ],
  },
};

export const st38OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "ST38-003",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "hand" },
          chooser: "opponent",
          bind: "st38-003-opp-trash",
          min: 1,
          max: 1,
          effect: {
            kind: "move",
            binding: "st38-003-opp-trash",
            to: { player: "owner", zone: "trash" },
          },
        },
      },
    ],
    ["ST38-004", st38BounceTwo],
    ["ST38-005", st38ScryAndCycle],
    ["ST38-008", st38CrocodileModal],
    ["ST38-011", { effect: drawOneTrashOne("st38-011-trash") }],
    [
      "ST38-013",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              BAROQUE_LEADER,
              {
                kind: "selector-count",
                player: "opponent",
                selector: {
                  zone: "board",
                  category: "character",
                  minBaseCost: 4,
                },
                operator: "gte",
                value: 2,
              },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
            },
            bind: "st38-013-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "st38-013-ko" },
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "ST38-003",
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
                type: "Baroque Works",
                maxCost: 5,
                excludeName: "Ms. All Sunday",
              },
              bind: "st38-003-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "st38-003-play" },
            },
            powerDebuff(2_000, "st38-003-debuff"),
          ],
        },
      },
    ],
    ["ST38-004", st38BounceTwo],
    ["ST38-005", st38ScryAndCycle],
    [
      "ST38-006",
      {
        effect: {
          kind: "if",
          condition: BAROQUE_LEADER,
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    [
      "ST38-007",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 4,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    ["ST38-008", st38CrocodileModal],
    [
      "ST38-010",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Baroque Works",
            maxCost: 5,
          },
          bind: "st38-010-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st38-010-play" },
        },
      },
    ],
    [
      "ST38-011",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "st38-011-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st38-011-ko" },
        },
      },
    ],
    [
      "ST38-013",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "hand",
            operator: "gte",
            value: 6,
          },
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            chooser: "opponent",
            bind: "st38-013-opp-trash",
            min: 2,
            max: 2,
            effect: {
              kind: "move",
              binding: "st38-013-opp-trash",
              to: { player: "owner", zone: "trash" },
            },
          },
        },
      },
    ],
  ],
};
