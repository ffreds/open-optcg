import { type MechanicEffect, type MechanicCondition } from "../mechanics.js";
import { costDebuff } from "./op08-shared.js";
import { type SetMechanics } from "./registry.js";

const NAVY = "Navy";

const blackNavyInHand = {
  player: "self",
  zone: "hand",
  color: "Black",
  type: NAVY,
} as const;

const blackNavyInHandAtLeast = (count: number): MechanicCondition => ({
  kind: "selector-count",
  player: "self",
  selector: { zone: "hand", color: "Black", type: NAVY },
  operator: "gte",
  value: count,
});

const payFromTrash = (
  bind: string,
  payoff: MechanicEffect,
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "zone-count",
    player: "self",
    zone: "trash",
    operator: "gte",
    value: 1,
  },
  then: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", zone: "trash" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "move",
            binding: bind,
            to: { player: "self", zone: "deck", position: "bottom" },
          },
          payoff,
        ],
      },
    },
  },
});

export const st19Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST19-001",
      {
        effect: {
          kind: "if",
          condition: blackNavyInHandAtLeast(1),
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: blackNavyInHand,
              bind: "st19-smoker-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st19-smoker-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "opponent",
                      zone: "board",
                      category: "character",
                      maxCost: 4,
                    },
                    bind: "st19-smoker-lock",
                    min: 0,
                    max: 2,
                    effect: {
                      kind: "restrict",
                      binding: "st19-smoker-lock",
                      restriction: "cannot-attack",
                      expiresAfterTurns: 1,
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
      "ST19-002",
      {
        effect: {
          kind: "if",
          condition: blackNavyInHandAtLeast(2),
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: blackNavyInHand,
              bind: "st19-sengoku-cost",
              min: 2,
              max: 2,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st19-sengoku-cost",
                    to: { player: "self", zone: "trash" },
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "leader-has-type",
                      player: "self",
                      type: NAVY,
                    },
                    then: { kind: "draw", player: "self", count: 3 },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "ST19-003",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Smoker",
          },
          then: costDebuff(4, "st19-tashigi-debuff"),
        },
      },
    ],
  ],
  activateMain: [
    [
      "ST19-003",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "source-played-this-turn" },
            then: {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCost: 0,
              },
              bind: "st19-tashigi-trash",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "st19-tashigi-trash",
                to: { player: "owner", zone: "trash" },
              },
            },
          },
        },
      },
    ],
    [
      "ST19-004",
      {
        oncePerTurn: true,
        program: {
          effect: payFromTrash("st19-hina-cost", {
            kind: "give-rested-don",
            player: "self",
            count: 1,
          }),
        },
      },
    ],
    [
      "ST19-005",
      {
        oncePerTurn: true,
        program: {
          effect: payFromTrash(
            "st19-garp-cost",
            costDebuff(1, "st19-garp-debuff"),
          ),
        },
      },
    ],
  ],
};
