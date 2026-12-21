import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, lookAndAddOrTrash, payFromHand } from "./shared.js";

const myEraBegins: MechanicProgram = lookAndAddOrTrash(3, "op09-my-era", {
  type: "Blackbeard Pirates",
  excludeName: "My Era...Begins!!",
});

// Omit already: "negated" so a replayed copy of Teach can still target Characters whose negation carried over from an earlier turn.
function switchOffCharacter(bind: string): MechanicEffect {
  return {
    kind: "sequence",
    effects: [
      { kind: "negate", binding: bind, expiresAfterTurns: 1 },
      {
        kind: "restrict",
        binding: bind,
        restriction: "cannot-attack",
        expiresAfterTurns: 1,
      },
    ],
  };
}

export const op16TeachMechanics: SetMechanics = {
  activateMain: [
    [
      "OP09-093",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Blackbeard Pirates",
                },
                { kind: "source-played-this-turn" },
              ],
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: [],
                    includeLeader: true,
                  },
                  bind: "op09-teach-leader",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "negate",
                    binding: "op09-teach-leader",
                    expiresAfterTurns: 0,
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op09-teach-character",
                  min: 0,
                  max: 1,
                  effect: switchOffCharacter("op09-teach-character"),
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op09-teach-second-character",
                  min: 0,
                  max: 1,
                  effect: switchOffCharacter("op09-teach-second-character"),
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP09-099",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op09-fullalead-cost",
            1,
            {
              kind: "sequence",
              effects: [
                { kind: "update", binding: SOURCE_BINDING, rested: true },
                lookAndAdd(3, "op09-fullalead-looked", {
                  type: "Blackbeard Pirates",
                }).effect,
              ],
            },
          ),
        },
      },
    ],
  ],
  eventMain: [
    ["OP09-096", { cost: 1, program: myEraBegins }],
    [
      "EB04-059",
      {
        cost: 6,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "top" },
              bind: "eb04-twister-life",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "update",
                    binding: "eb04-twister-life",
                    faceUp: true,
                  },
                  {
                    kind: "if",
                    condition: {
                      kind: "character-count-versus",
                      player: "self",
                      operator: "lt",
                    },
                    then: {
                      kind: "sequence",
                      effects: [
                        {
                          kind: "choose",
                          selector: {
                            player: "opponent",
                            zone: "board",
                            category: "character",
                            maxCost: 6,
                          },
                          bind: "eb04-twister-six",
                          min: 0,
                          max: 1,
                          effect: {
                            kind: "knock-out",
                            binding: "eb04-twister-six",
                          },
                        },
                        {
                          kind: "choose",
                          selector: {
                            player: "opponent",
                            zone: "board",
                            category: "character",
                            maxCost: 5,
                          },
                          bind: "eb04-twister-five",
                          min: 0,
                          max: 1,
                          effect: {
                            kind: "knock-out",
                            binding: "eb04-twister-five",
                          },
                        },
                      ],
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
    ["OP09-096", myEraBegins],
    [
      "EB04-059",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb04-twister-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb04-twister-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
};
