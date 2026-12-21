import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { payFromHand } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const buffLeader = (
  bind: string,
  amount: number,
  expiresAfterTurns: number,
): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: [], includeLeader: true },
  bind,
  count: 1,
  effect: { kind: "modify-power", binding: bind, amount, expiresAfterTurns },
});

export const st23Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST23-002",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Red-Haired Pirates",
              },
              { kind: "leader-has-name", player: "self", name: "Uta" },
            ],
          },
          then: buffLeader("st23-shanks-leader", 2000, 1),
        },
      },
    ],
    [
      "ST23-003",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "st23-beckman-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "leader-has-type",
                player: "self",
                type: "Red-Haired Pirates",
              },
              then: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxPower: 4000,
                },
                bind: "st23-beckman-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "st23-beckman-ko" },
              },
            },
          ),
        },
      },
    ],
  ],
  activateMain: [
    [
      "ST23-004",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, activeDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 1 },
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "st23-luffy-debuff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "st23-luffy-debuff",
                    amount: -1000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "ST23-005",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
  ],
};
