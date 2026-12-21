import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { revealTwoWhitebeard, whitebeardLeader } from "./op08-shared.js";
import { lifeToHandCost } from "./shared.js";
import { revealTopWhitebeard } from "./st22-shared.js";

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

export const st22MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST22-001",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: {
            match: { typeIncluding: "Whitebeard Pirates" },
            count: 1,
          },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                typeIncluding: "Whitebeard Pirates",
              },
              bind: "st22-leader-reveal",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "reveal", binding: "st22-leader-reveal" },
                  { kind: "draw", player: "self", count: 1 },
                  {
                    kind: "move",
                    binding: "st22-leader-reveal",
                    to: { player: "self", zone: "deck", position: "top" },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "ST22-005",
      {
        oncePerTurn: true,
        requires: { activeDon: 3, sourceRested: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                excludeSource: true,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  excludeSource: true,
                },
                bind: "st22-oden-return",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest-don", player: "self", count: 3 },
                    {
                      kind: "move",
                      binding: "st22-oden-return",
                      to: { player: "owner", zone: "hand" },
                    },
                    {
                      kind: "update",
                      binding: SOURCE_BINDING,
                      rested: false,
                    },
                  ],
                },
              },
            },
          },
        },
      },
    ],
    [
      "ST22-007",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: revealTopWhitebeard("st22-squard-top", {
            kind: "give-rested-don",
            player: "self",
            count: 1,
          }),
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST22-015",
      {
        cost: 8,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "if",
                condition: whitebeardLeader,
                then: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    name: "Edward.Newgate",
                  },
                  bind: "st22-whitebeard-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "st22-whitebeard-play" },
                },
              },
              lifeToHandCost(buffLeader("st22-whitebeard-buff", 2_000, 1))
                .effect,
            ],
          },
        },
      },
    ],
    [
      "ST22-017",
      {
        cost: 5,
        program: {
          effect: revealTwoWhitebeard("st22-fire-fist-reveal", {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "either",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                },
                bind: "st22-fire-fist-bury",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "st22-fire-fist-bury",
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
              },
            ],
          }),
        },
      },
    ],
  ],
};
