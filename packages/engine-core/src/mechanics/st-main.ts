import { SOURCE_BINDING } from "../mechanics.js";
import { lookAndAdd } from "./shared.js";
import { type SetMechanics } from "./registry.js";

export const stMainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST30-014",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, restedDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    minPower: 6000,
                    maxPower: 6000,
                  },
                  bind: "st30-mr3-gift",
                  min: 0,
                  max: 2,
                  effect: {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 2,
                    target: { binding: "st30-mr3-gift", each: true },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "ST31-005",
      {
        oncePerTurn: false,
        requires: { sourceActive: true, restedDon: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "give-rested-don",
                  player: "self",
                  count: 1,
                  name: "Monkey.D.Luffy",
                },
              ],
            },
          },
        },
      },
    ],
    [
      "ST36-005",
      {
        oncePerTurn: true,
        requires: {
          restedDon: 1,
          lifeCardsMatching: {
            match: { position: "edge", faceUp: false },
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
                zone: "life",
                position: "edge",
                faceUp: false,
              },
              bind: "st36-kid-life",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "update",
                    binding: "st36-kid-life",
                    faceUp: true,
                  },
                  {
                    kind: "attach-don",
                    player: "self",
                    from: "rested",
                    count: 1,
                    target: "leader",
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
  onPlay: [
    ["ST31-005", lookAndAdd(5, "st31-sunny-look", { type: "Straw Hat Crew" })],
  ],
  onOpponentAttack: [
    [
      "ST36-005",
      {
        oncePerTurn: true,
        requires: {
          lifeCardsMatching: {
            match: { position: "edge", faceUp: true },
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
                zone: "life",
                position: "edge",
                faceUp: true,
              },
              bind: "st36-kid-redirect-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "update",
                    binding: "st36-kid-redirect-cost",
                    faceUp: false,
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      includeLeader: true,
                      excludeAttackTarget: true,
                      name: 'Eustass"Captain"Kid',
                      minPower: 5000,
                    },
                    bind: "st36-kid-redirect",
                    min: 1,
                    max: 1,
                    effect: {
                      kind: "redirect-attack",
                      binding: "st36-kid-redirect",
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
};
