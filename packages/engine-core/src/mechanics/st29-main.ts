import { type SetMechanics } from "./registry.js";
import { payFromHand } from "./shared.js";

export const st29MainMechanics: SetMechanics = {
  activateMain: [
    [
      "ST29-012",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            name: "Monkey.D.Luffy",
          },
        },
      },
    ],
    [
      "ST29-014",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: { match: { hasTrigger: true }, count: 1 },
          restedDon: 1,
        },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand", hasTrigger: true },
              "st29-zoro-cost",
              1,
              {
                kind: "sequence",
                effects: [
                  { kind: "draw", player: "self", count: 1 },
                  { kind: "give-rested-don", player: "self", count: 1 },
                ],
              },
            ),
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "ST29-016",
      {
        cost: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-name",
              player: "self",
              name: "Monkey.D.Luffy",
            },
            then: {
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "st29-kizaru-leader",
              count: 1,
              effect: {
                kind: "grant-keyword",
                binding: "st29-kizaru-leader",
                keyword: "Unblockable",
                expiresAfterTurns: 0,
              },
            },
          },
        },
      },
    ],
  ],
};
