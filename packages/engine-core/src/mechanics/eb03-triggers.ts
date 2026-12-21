import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus } from "./shared.js";
import { bankDeckTopOnLife } from "./eb03-on-play.js";
import { playVanillaBody } from "./shared.js";
import { namiServantSearch, shrinkOne } from "./eb03-main.js";

export const eb03TriggerMechanics: SetMechanics = {
  trigger: [
    ["EB03-060", namiServantSearch],
    ["EB03-011", { effect: shrinkOne(2_000, "eb03-011-trigger-shrink") }],
    [
      "EB03-020",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            rested: true,
          },
          bind: "eb03-020-refresh",
          min: 0,
          max: 1,
          effect: {
            kind: "update",
            binding: "eb03-020-refresh",
            rested: false,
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
            selector: { player: "self", zone: "hand" },
            bind: "eb03-054-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb03-054-cost",
                  to: { player: "self", zone: "trash" },
                },
                { kind: "play", binding: SOURCE_BINDING },
              ],
            },
          },
        },
      },
    ],
    [
      "EB03-058",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Vegapunk",
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "EB03-059",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 6,
            excludeName: "Monkey.D.Luffy",
          },
          bind: "eb03-059-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "eb03-059-lock",
            restriction: "cannot-attack",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
  onKo: [
    ["EB03-007", { effect: playVanillaBody("hand", "eb03-baccarat-body") }],
    [
      "EB03-034",
      { effect: donMinus(1, bankDeckTopOnLife("eb03-linlin-bank")) },
    ],
    [
      "EB03-042",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "opponent" },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: ["hand", "trash"],
              category: "character",
              maxCost: 6,
              excludeName: "Koala",
              anyOf: [{ type: "Revolutionary Army" }, { name: "Nico Robin" }],
            },
            bind: "eb03-koala-body",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "eb03-koala-body" },
          },
        },
      },
    ],
    ["EB03-046", { effect: { kind: "trash-top", player: "self", count: 2 } }],
    ["EB03-047", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "EB03-057",
      {
        effect: {
          kind: "select",
          selector: { player: "opponent", zone: "life", position: "top" },
          bind: "eb03-yamato-life",
          count: 1,
          effect: {
            kind: "move",
            binding: "eb03-yamato-life",
            to: { player: "owner", zone: "trash" },
          },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      // if guard is required because rest-don is a no-op when no active DON!! exists and would otherwise grant the restand for free.
      "EB03-018",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "active-don",
                player: "self",
                operator: "gte",
                value: 1,
              },
              {
                kind: "zone-count",
                player: "self",
                zone: "hand",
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
                { kind: "rest-don", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "eb03-tashigi-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "eb03-tashigi-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                { kind: "update", binding: SOURCE_BINDING, rested: false },
              ],
            },
          },
        },
      },
    ],
    [
      // if guard is required because rest-don is a no-op when no active DON!! exists.
      "EB03-061",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    type: "FILM",
                    rested: true,
                  },
                  bind: "eb03-uta-refresh",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "update",
                    binding: "eb03-uta-refresh",
                    rested: false,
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
