import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, payFromHand } from "./shared.js";

const leaderPlusTwoThousand: MechanicEffect = {
  kind: "select",
  selector: { player: "self", zone: [], includeLeader: true },
  bind: "eb04-leader-buff",
  count: "all",
  effect: {
    kind: "modify-power",
    binding: "eb04-leader-buff",
    amount: 2000,
    expiresAfterTurns: 1,
  },
};

const deckTopToLife = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: "deck", position: "top" },
  bind,
  count: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "self", zone: "life", position: "top" },
    faceUp: false,
  },
});

const opponentLifeToTheirHand = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "opponent", zone: "life", position: "top" },
  bind,
  count: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "opponent", zone: "hand" },
  },
});

export const eb04BonneyMechanics: SetMechanics = {
  activateMain: [
    [
      // Use position: "edge" rather than "top" for Life-to-hand so a 1-card Life stack resolves instead of returning nothing.
      "EB04-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "eb04-001-debuff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "eb04-001-debuff",
                  amount: -1000,
                  expiresAfterTurns: 0,
                },
              },
              {
                kind: "if",
                condition: {
                  kind: "zone-count",
                  player: "self",
                  zone: "life",
                  operator: "gte",
                  value: 2,
                },
                then: {
                  kind: "optional",
                  effect: {
                    kind: "select",
                    selector: {
                      player: "self",
                      zone: "life",
                      position: "edge",
                    },
                    bind: "eb04-001-life",
                    count: 1,
                    effect: {
                      kind: "move",
                      binding: "eb04-001-life",
                      to: { player: "self", zone: "hand" },
                    },
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB04-007",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: {
                zone: "board",
                category: "character",
                minCurrentPower: 8000,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "grant-keyword",
              binding: SOURCE_BINDING,
              keyword: "Rush: Character",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
  ],
  onPlay: [
    ["EB04-007", { effect: leaderPlusTwoThousand }],
    [
      "EB04-054",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: deckTopToLife("eb04-054-life"),
        },
      },
    ],
    [
      "EB04-061",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "eb04-061-cost",
            1,
            {
              kind: "sequence",
              effects: [
                leaderPlusTwoThousand,
                {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Blocker",
                  expiresAfterTurns: 1,
                },
              ],
            },
          ),
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "EB04-052",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: { player: "opponent", zone: [], includeLeader: true },
              bind: "eb04-052-leader",
              count: "all",
              effect: {
                kind: "copy-power",
                from: "eb04-052-leader",
                to: SOURCE_BINDING,
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
  ],
  onKo: [
    [
      "EB04-052",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              color: "Yellow",
              maxPower: 6000,
            },
            bind: "eb04-052-free-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "eb04-052-free-play" },
          },
        },
      },
    ],
    ["EB04-054", { effect: opponentLifeToTheirHand("eb04-054-opponent-life") }],
  ],
  eventMain: [
    [
      "OP07-114",
      {
        cost: 1,
        program: lookAndAdd(5, "op07-114-look", {
          type: "Egghead",
          excludeName: "He Possesses the World's Most Brilliant Mind",
        }),
      },
    ],
  ],
  trigger: [
    [
      "OP07-107",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "if",
              condition: {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "lte",
                value: 1,
              },
              then: { kind: "play", binding: SOURCE_BINDING },
            },
          ],
        },
      },
    ],
    ["OP07-114", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
};
