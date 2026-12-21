import { type CardSelector, type MechanicEffect } from "../mechanics.js";
import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";

// Single-branch anyOf encodes an AND of two types, since type is singular and anyOf is ANDed with outer fields.
export const ANIMAL_ALABASTA: Omit<CardSelector, "player" | "zone"> = {
  category: "character",
  type: "Animal",
  anyOf: [{ type: "Alabasta" }],
};

const alabastaRush = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: "board",
    category: "character",
    type: "Alabasta",
  },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "grant-keyword",
    binding: bind,
    keyword: "Rush",
    expiresAfterTurns: 0,
  },
});

const trashFiveThousandThenDraw = (
  bind: string,
  payoff: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: payFromHand(
    { player: "self", zone: "hand", category: "character", maxPower: 5_000 },
    bind,
    1,
    {
      kind: "sequence",
      effects: [{ kind: "draw", player: "self", count: 2 }, payoff],
    },
  ),
});

export const op18RedMechanics: SetMechanics = {
  onPlay: [
    [
      "OP18-002",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", type: "Alabasta" },
            "op18-igaram-cost",
            1,
            { kind: "draw", player: "self", count: 2 },
          ),
        },
      },
    ],
    [
      "OP18-008",
      {
        effect: trashFiveThousandThenDraw("op18-chaka-cost", {
          kind: "grant-keyword",
          binding: SOURCE_BINDING,
          keyword: "Banish",
          expiresAfterTurns: 0,
        }),
      },
    ],
    [
      "OP18-013",
      {
        effect: trashFiveThousandThenDraw("op18-pell-cost", {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxPower: 3_000,
          },
          bind: "op18-pell-target",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op18-pell-target",
            to: { player: "owner", zone: "trash" },
          },
        }),
      },
    ],
  ],
  onKo: [
    [
      "OP18-010",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            maxPower: 4_000,
          },
          bind: "op18-chopper-return",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op18-chopper-return",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP18-016",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Alabasta",
            maxPower: 6_000,
          },
          bind: "op18-luffy-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op18-luffy-play" },
        },
      },
    ],
  ],
  activateMain: [
    [
      "OP18-009",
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
                    kind: "field-don",
                    player: "self",
                    operator: "gte",
                    value: 9,
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "hand",
                      category: "character",
                      name: "Karoo",
                    },
                    bind: "op18-duck-troops-play",
                    min: 0,
                    max: 1,
                    effect: { kind: "play", binding: "op18-duck-troops-play" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "OP18-012",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", ...ANIMAL_ALABASTA },
          bind: "op18-pincers-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op18-pincers-buff",
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["OP18-014", { effect: alabastaRush("op18-ace-rush") }],
    ["OP18-017", { effect: alabastaRush("op18-zoro-rush") }],
  ],
  onOpponentAttack: [
    [
      "OP18-015",
      {
        oncePerTurn: false,
        requires: { leaderTypeIncluding: "Alabasta" },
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
                    kind: "leader-has-type",
                    player: "self",
                    type: "Alabasta",
                  },
                  then: {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      includeLeader: true,
                    },
                    bind: "op18-eyelashes-debuff",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "modify-power",
                      binding: "op18-eyelashes-debuff",
                      amount: -3_000,
                      expiresAfterTurns: 0,
                    },
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP18-018",
      {
        cost: 1,
        program: {
          effect: {
            kind: "select",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              type: "Alabasta",
            },
            bind: "op18-lets-go-buff",
            count: "all",
            effect: {
              kind: "modify-power",
              binding: "op18-lets-go-buff",
              amount: 1_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP18-019",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                minPower: 7_000,
              },
              operator: "eq",
              value: 0,
            },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op18-quack-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op18-quack-debuff",
                amount: -3_000,
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
  ],
  counterEvent: [
    ["OP18-019", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      // Cannot pay "trash all of your Life" with 0 Life, so the cost gate requires at least 1 Life card.
      "OP18-020",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "select",
                    selector: { player: "self", zone: "life" },
                    bind: "op18-stop-fighting-life",
                    count: "all",
                    effect: {
                      kind: "move",
                      binding: "op18-stop-fighting-life",
                      to: { player: "self", zone: "hand" },
                    },
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "leader-has-name",
                      player: "self",
                      name: "Nefeltari Vivi",
                    },
                    then: {
                      kind: "select",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        includeLeader: true,
                      },
                      bind: "op18-stop-fighting-debuff",
                      count: "all",
                      effect: {
                        kind: "modify-power",
                        binding: "op18-stop-fighting-debuff",
                        amount: -5_000,
                        expiresAfterTurns: 0,
                      },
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
  trigger: [
    [
      "OP18-018",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", includeLeader: true },
          bind: "op18-lets-go-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op18-lets-go-trigger",
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
  replacement: [
    [
      "OP18-017",
      {
        opponentEffectOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", type: "Alabasta" },
        label: "Leader takes −2000",
        cost: { kind: "leader-power-penalty", amount: -2000 },
      },
    ],
  ],
};
