import { type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

export const formatMechanics: SetMechanics = {
  onPlay: [
    [
      "ST35-002",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "board" },
          bind: "power-target",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "power-target",
            amount: -3000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ...(["ST35-004", "ST35-005"] as const).map(
      (cardNumber): [string, MechanicProgram] => [
        cardNumber,
        {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "optional",
                effect: {
                  kind: "attach-don",
                  player: "self",
                  from: "rested",
                  count: 1,
                  target: "leader",
                },
              },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: ["hand", "trash"],
                  category: "character",
                  type: "Revolutionary Army",
                  maxCurrentPower: 4000,
                  excludeSource: true,
                },
                bind: "free-play",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "free-play" },
              },
            ],
          },
        },
      ],
    ),
    [
      "OP13-005",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "attach-don",
            player: "self",
            from: "rested",
            count: 1,
            target: "leader",
          },
        },
      },
    ],
    [
      "EB04-026",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 1,
          },
          bind: "bottom-deck-target",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "bottom-deck-target",
            to: { player: "opponent", zone: "deck", position: "bottom" },
          },
        },
      },
    ],
  ],
  trigger: [
    [
      // Bandai ST36-003 Q&A 1: Leader gate applies only to base power (not draw); uses base-power setter per CR 4-9-2-1.
      "ST36-003",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Supernovas",
              },
              then: {
                kind: "set-leader-base-power",
                player: "self",
                value: 7000,
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
    [
      "OP12-098",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "select",
              selector: { player: "self", zone: "deck", position: "top" },
              bind: "top-deck",
              count: 1,
              effect: {
                kind: "move",
                binding: "top-deck",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
};
