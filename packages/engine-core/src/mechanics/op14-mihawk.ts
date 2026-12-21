import { type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, payFromHand } from "./shared.js";

// Use canRest, not rested: false, so "cannot be rested" Characters cannot pay the cost and grant the effect for free.
const restOwnCharacters = (
  count: number,
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "board",
      category: "character",
      canRest: true,
    },
    bind,
    min: count,
    max: count,
    effect: {
      kind: "sequence",
      // Use the rest node, not update, so "when this Character becomes rested" triggers fire on payment.
      effects: [{ kind: "rest", binding: bind }, effect],
    },
  },
});

export const op14MihawkMechanics: SetMechanics = {
  onPlay: [
    [
      "OP07-022",
      lookAndAdd(5, "op07-otama", {
        color: "Green",
        type: "Land of Wano",
        excludeName: "Otama",
      }),
    ],
    [
      "OP12-034",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-attribute",
            player: "self",
            attribute: "Slash",
          },
          then: lookAndAdd(5, "op12-perona", {
            anyOf: [
              { attribute: "Slash" },
              { color: "Green", category: "event" },
            ],
          }).effect,
        },
      },
    ],
    [
      // ST24-004#1: omit canRest so already-rested Characters remain legal picks for the cannot-refresh lock.
      "ST24-004",
      {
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
              bind: "st24-lawbepo-rest",
              min: 0,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: "st24-lawbepo-rest" },
                  {
                    kind: "restrict",
                    binding: "st24-lawbepo-rest",
                    restriction: "cannot-refresh",
                    expiresAfterTurns: 1,
                  },
                ],
              },
            },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "opponent",
                selector: {
                  zone: "board",
                  category: "character",
                  rested: true,
                },
                operator: "gte",
                value: 2,
              },
              then: {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "st24-lawbepo-leader",
                count: "all",
                effect: {
                  kind: "modify-power",
                  binding: "st24-lawbepo-leader",
                  amount: 2000,
                  expiresAfterTurns: 1,
                },
              },
            },
          ],
        },
      },
    ],
    [
      // zone: ["hand", "stage"] assumes no {Fish-Man} Stage other than The Ark Noah exists; split into a choice if another is added.
      "OP06-033",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: ["hand", "stage"],
                  anyOf: [{ type: "Fish-Man" }, { name: "The Ark Noah" }],
                },
                operator: "gte",
                value: 1,
              },
              {
                kind: "selector-count",
                player: "opponent",
                selector: {
                  zone: "board",
                  category: "character",
                  rested: true,
                },
                operator: "gte",
                value: 1,
              },
            ],
          },
          then: {
            kind: "optional",
            effect: payFromHand(
              {
                player: "self",
                zone: ["hand", "stage"],
                anyOf: [{ type: "Fish-Man" }, { name: "The Ark Noah" }],
              },
              "op06-decken-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  rested: true,
                },
                bind: "op06-decken-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op06-decken-ko" },
              },
            ),
          },
        },
      },
    ],
    [
      "OP06-035",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "rest-opponent-cards", player: "opponent", count: 2 },
            {
              kind: "select",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "op06-hody-life",
              count: 1,
              effect: {
                kind: "move",
                binding: "op06-hody-life",
                to: { player: "self", zone: "hand" },
              },
            },
          ],
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP01-055",
      {
        cost: 1,
        program: {
          effect: restOwnCharacters(2, "op01-samurai-cost", {
            kind: "draw",
            player: "self",
            count: 2,
          }),
        },
      },
    ],
    [
      "OP08-036",
      {
        cost: 3,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 7,
            },
            bind: "op08-luna-lock",
            count: "all",
            effect: {
              kind: "restrict",
              binding: "op08-luna-lock",
              restriction: "cannot-refresh",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "OP06-038",
      {
        cost: 1,
        power: 2000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "rested-cards",
              player: "self",
              operator: "gte",
              value: 8,
            },
            then: { kind: "battle-power", player: "self", amount: 2000 },
          },
        },
      },
    ],
  ],
  trigger: [
    [
      "OP06-038",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 3,
          },
          bind: "op06-trichiliocosm-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op06-trichiliocosm-ko" },
        },
      },
    ],
    [
      "OP08-036",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            canRest: true,
          },
          bind: "op08-luna-trigger",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op08-luna-trigger" },
        },
      },
    ],
  ],
};
