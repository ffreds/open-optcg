import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { paidToHand, payFromHand } from "./shared.js";
import { frankyRamp } from "./eb02-on-play.js";

export const eb02BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "EB02-030",
      {
        cost: 2,
        power: 0,
        program: {
          effect: {
            kind: "install-replacement",
            player: "self",
            cardNumber: "EB02-030",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      // EB02-059#1: "yellow" and the cost ceiling qualify both {Straw Hat Crew} and [Sanji] branches.
      "EB02-059",
      {
        cost: 4,
        power: 1_000,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "self",
              zone: "life",
              operator: "lte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                maxCost: 5,
                anyOf: [
                  { color: "Yellow", type: "Straw Hat Crew" },
                  { color: "Yellow", name: "Sanji" },
                ],
              },
              bind: "eb02-059-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb02-059-play" },
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    ["EB02-037", frankyRamp],
    [
      // EB02-052#1: "1 or less Life" gates both the heal and +1000, evaluated before the Life card is added.
      "EB02-052",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "eb02-052-cost",
              1,
              {
                kind: "if",
                condition: {
                  kind: "zone-count",
                  player: "self",
                  zone: "life",
                  operator: "lte",
                  value: 1,
                },
                then: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "select",
                      selector: {
                        player: "self",
                        zone: "deck",
                        position: "top",
                      },
                      bind: "eb02-052-bank",
                      count: 1,
                      effect: {
                        kind: "move",
                        binding: "eb02-052-bank",
                        to: { player: "self", zone: "life", position: "top" },
                      },
                    },
                    {
                      kind: "modify-power",
                      binding: SOURCE_BINDING,
                      amount: 1_000,
                      expiresAfterTurns: 0,
                    },
                  ],
                },
              },
            ),
          },
        },
      },
    ],
    [
      "EB02-057",
      {
        oncePerTurn: false,
        requires: {
          lifeCardsMatching: { match: { position: "edge" }, count: 1 },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "life", position: "edge" },
              bind: "eb02-057-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "eb02-057-cost",
                    to: { player: "self", zone: "hand" },
                  },
                  paidToHand("eb02-057-cost", [
                    {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        maxCost: 3,
                      },
                      bind: "eb02-057-target",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "choice",
                        branches: [
                          {
                            id: "top",
                            label: "Add it to the top of their Life cards",
                            effect: {
                              kind: "move",
                              binding: "eb02-057-target",
                              to: {
                                player: "opponent",
                                zone: "life",
                                position: "top",
                              },
                              faceUp: true,
                            },
                          },
                          {
                            id: "bottom",
                            label: "Add it to the bottom of their Life cards",
                            effect: {
                              kind: "move",
                              binding: "eb02-057-target",
                              to: {
                                player: "opponent",
                                zone: "life",
                                position: "bottom",
                              },
                              faceUp: true,
                            },
                          },
                        ],
                      },
                    },
                  ]),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "EB02-061",
      {
        oncePerTurn: true,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "return-don",
                  player: "self",
                  count: 2,
                  from: "active",
                },
                { kind: "update", binding: SOURCE_BINDING, rested: false },
                {
                  kind: "select",
                  selector: { player: "self", zone: "life", position: "top" },
                  bind: "eb02-061-life",
                  count: 1,
                  effect: {
                    kind: "move",
                    binding: "eb02-061-life",
                    to: { player: "self", zone: "hand" },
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
