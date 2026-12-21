import { type MechanicEffect } from "../mechanics.js";
import { restOrKoCostAtMost } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const utaLeader = {
  kind: "leader-has-name",
  player: "self",
  name: "Uta",
} as const;

const FILM = "FILM";

const restToBottom = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: "deck", binding: bind },
  bind: `${bind}-rest`,
  count: "all",
  effect: {
    kind: "order-to-bottom",
    binding: `${bind}-rest`,
    to: { player: "self", zone: "deck", position: "bottom" },
  },
});

export const st11Mechanics: SetMechanics = {
  whenAttacking: [
    [
      "ST11-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "look-at",
                  player: "self",
                  count: 1,
                  bind: "st11-uta-dig",
                },
                { kind: "reveal", binding: "st11-uta-dig" },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "deck",
                    binding: "st11-uta-dig",
                    type: FILM,
                  },
                  bind: "st11-uta-dig-add",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "st11-uta-dig-add",
                    to: { player: "self", zone: "hand" },
                  },
                },
                restToBottom("st11-uta-dig"),
              ],
            },
          },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "ST11-002",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "hand", category: "event" },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand", category: "event" },
              bind: "st11-uta-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st11-uta-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      type: FILM,
                      rested: true,
                    },
                    bind: "st11-uta-refresh",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "update",
                      binding: "st11-uta-refresh",
                      rested: false,
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST11-003",
      {
        cost: 2,
        program: {
          effect: {
            kind: "if",
            condition: utaLeader,
            then: restOrKoCostAtMost(5, "st11-backlight"),
          },
        },
      },
    ],
    [
      "ST11-004",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: utaLeader,
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "look-at",
                  player: "self",
                  count: 3,
                  bind: "st11-genesis",
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "deck",
                    binding: "st11-genesis",
                    type: FILM,
                    excludeName: "New Genesis",
                  },
                  bind: "st11-genesis-add",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      { kind: "reveal", binding: "st11-genesis-add" },
                      {
                        kind: "move",
                        binding: "st11-genesis-add",
                        to: { player: "self", zone: "hand" },
                      },
                    ],
                  },
                },
                restToBottom("st11-genesis"),
                { kind: "activate-don", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
    [
      "ST11-005",
      {
        cost: 3,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: [],
              includeLeader: true,
              name: "Uta",
              rested: true,
            },
            bind: "st11-invincible",
            min: 0,
            max: 1,
            effect: {
              kind: "update",
              binding: "st11-invincible",
              rested: false,
            },
          },
        },
      },
    ],
  ],
  trigger: [
    [
      "ST11-005",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", includeLeader: true },
          bind: "st11-invincible-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "st11-invincible-buff",
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
};
