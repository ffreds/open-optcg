import { SOURCE_BINDING } from "../mechanics.js";
import {
  absalomRecursion,
  embarrassingLock,
  impactDialKo,
} from "./op15-shared.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd } from "./shared.js";

export const op15TriggerMechanics: SetMechanics = {
  onKo: [
    ["OP15-012", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP15-042",
      {
        effect: {
          kind: "move",
          binding: SOURCE_BINDING,
          to: { player: "self", zone: "hand" },
        },
      },
    ],
    [
      "OP15-044",
      lookAndAdd(3, "op15-koala-look", {
        type: "Dressrosa",
        category: "event",
      }),
    ],
    [
      "OP15-048",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "opponent" },
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            bind: "op15-chinjao-bury",
            min: 1,
            max: 1,
            chooser: "opponent",
            effect: {
              kind: "move",
              binding: "op15-chinjao-bury",
              to: { player: "opponent", zone: "deck", position: "bottom" },
            },
          },
        },
      },
    ],
    [
      "OP15-011",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "East Blue",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 6000,
            },
            bind: "op15-pearl-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op15-pearl-ko" },
          },
        },
      },
    ],
    [
      "OP15-023",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
            rested: true,
          },
          bind: "op15-arlong-lock",
          min: 0,
          max: 2,
          effect: {
            kind: "restrict",
            binding: "op15-arlong-lock",
            restriction: "cannot-refresh",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP15-024",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
            maxCost: 7,
            canRest: true,
          },
          bind: "op15-usopp-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op15-usopp-rest" },
        },
      },
    ],
    ["OP15-041", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP15-079", absalomRecursion],
    [
      "OP15-110",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Shandian Warrior",
          },
          then: {
            kind: "choose",
            selector: { player: "self", zone: "deck", position: "top" },
            bind: "op15-braham-life",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op15-braham-life",
              to: { player: "self", zone: "life", position: "top" },
            },
          },
        },
      },
    ],
    [
      // Oars may be among the 3 cards returned as cost; if so, it leaves trash and is not played (Bandai ruling OP15-080).
      "OP15-080",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "trash" },
                bind: "op15-oars-cost",
                min: 3,
                max: 3,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op15-oars-cost",
                      to: { player: "self", zone: "deck", position: "bottom" },
                    },
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "trash",
                        binding: SOURCE_BINDING,
                      },
                      bind: "op15-oars-self",
                      count: "all",
                      effect: { kind: "play", binding: "op15-oars-self" },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP15-082",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            maxCost: 8,
          },
          bind: "op15-lola-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op15-lola-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP15-084",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 6,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
  ],
  trigger: [
    ["OP15-079", absalomRecursion],
    ["OP15-097", embarrassingLock],
    [
      "OP15-019",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op15-barrier-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op15-barrier-debuff",
            amount: -4000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["OP15-037", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP15-117",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Sky Island",
          },
          then: { kind: "draw", player: "self", count: 2 },
        },
      },
    ],
    ["OP15-056", { effect: { kind: "draw", player: "self", count: 2 } }],
    ["OP15-115", { effect: impactDialKo }],
    [
      "OP15-103",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "if",
              condition: {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "lte",
                value: 2,
              },
              then: { kind: "play", binding: SOURCE_BINDING },
            },
          ],
        },
      },
    ],
    [
      "OP15-104",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op15-conis-trigger-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op15-conis-trigger-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP15-106",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                color: "Yellow",
                anyOf: [{ category: "character" }, { category: "stage" }],
                maxCost: 2,
              },
              bind: "op15-octoballoon-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op15-octoballoon-play" },
            },
          ],
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP15-025",
      {
        effect: {
          kind: "if",
          condition: { kind: "source-played-this-turn" },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              minGivenDon: 3,
            },
            bind: "op15-kuro-lock",
            min: 0,
            max: 1,
            effect: {
              kind: "restrict",
              binding: "op15-kuro-lock",
              restriction: "cannot-refresh",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
  ],
};
