import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { powerEightThousand } from "./op16-shared.js";
import { type SetMechanics } from "./registry.js";
import { haveNamed, trashForBattlePower } from "./shared.js";

const impelDownPair = (partner: string, bind: string): MechanicEffect => ({
  kind: "if",
  condition: haveNamed(partner),
  then: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "hand",
      category: "character",
      maxCost: 2,
    },
    bind,
    min: 0,
    max: 1,
    effect: { kind: "play", binding: bind },
  },
});

export const op16BattleMechanics: SetMechanics = {
  whenAttacking: [
    ["OP16-025", { effect: impelDownPair("Antlerkov", "op16-bunkov-play") }],
    ["OP16-029", { effect: impelDownPair("Bunkov", "op16-antlerkov-play") }],
    [
      "OP16-011",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 2000,
            },
            bind: "op16-vista-ko",
            min: 0,
            max: 2,
            effect: { kind: "knock-out", binding: "op16-vista-ko" },
          },
        },
      },
    ],
    [
      "OP16-068",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Donquixote Pirates",
          },
          then: {
            kind: "modify-power",
            binding: SOURCE_BINDING,
            amount: 3000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP16-069",
      { effect: { kind: "add-don", player: "self", count: 1, rested: false } },
    ],
    [
      "OP16-104",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "op16-devon-mirror",
          min: 0,
          max: 1,
          effect: {
            kind: "copy-power",
            from: "op16-devon-mirror",
            to: SOURCE_BINDING,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP16-053",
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
  onOpponentAttack: [
    [
      "OP16-080",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: { match: { hasTrigger: true }, count: 1 },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand", hasTrigger: true },
              bind: "op16-teach-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op16-teach-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      includeLeader: true,
                      excludeAttackTarget: true,
                      anyOf: [
                        { name: "Marshall.D.Teach" },
                        { type: "Blackbeard Pirates" },
                      ],
                    },
                    bind: "op16-teach-redirect",
                    min: 1,
                    max: 1,
                    effect: {
                      kind: "redirect-attack",
                      binding: "op16-teach-redirect",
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
      "OP16-015",
      {
        oncePerTurn: false,
        requires: {
          handCardsMatching: { match: powerEightThousand, count: 1 },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    ...powerEightThousand,
                    player: "self",
                    zone: "hand",
                  },
                  bind: "op16-luffy015-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "op16-luffy015-cost",
                        to: { player: "self", zone: "trash" },
                      },
                      {
                        kind: "set-leader-base-power",
                        player: "self",
                        value: 7000,
                        expiresAfterTurns: 0,
                      },
                      {
                        kind: "set-base-power",
                        binding: SOURCE_BINDING,
                        value: 7000,
                        expiresAfterTurns: 0,
                      },
                    ],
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
      "OP16-020",
      {
        cost: 0,
        power: 0,
        program: trashForBattlePower(3000, "op16-goodbye-counter"),
      },
    ],
    ["OP16-038", { cost: 1, power: 3_000, target: { isLeader: true } }],
    ["OP16-040", { cost: 1, power: 3000, target: { isLeader: true } }],
    ["OP16-100", { cost: 1, power: 3000, target: { isLeader: true } }],
    [
      "OP16-076",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                type: "Admiral",
              },
              operator: "gte",
              value: 1,
            },
            then: { kind: "battle-power", player: "self", amount: 4000 },
          },
        },
      },
    ],
    ["OP16-099", { cost: 1, power: 3000, target: { isLeader: true } }],
    [
      "OP16-057",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: haveNamed("Prisoner of Impel Down", 2),
            then: { kind: "battle-power", player: "self", amount: 4000 },
          },
        },
      },
    ],
    ["OP16-058", { cost: 1, power: 4000, target: { name: "Buggy" } }],
    ["OP16-059", { cost: 1, power: 3000, target: { isLeader: true } }],
  ],
};
