import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { haveNamed, lookAndAdd, payFromHand, revealTopThen } from "./shared.js";
import {
  chopperDig,
  deckTopToLife,
  donMinusOne,
  koCostAtMost,
  playFromHand,
  powerDebuff,
  rampActive,
  restLock,
  revealTwoWhitebeard,
  snakeAttackLock,
  whitebeardLeader,
} from "./op08-shared.js";

const hasNamed = (name: string) =>
  ({
    kind: "selector-count",
    player: "self",
    selector: { zone: "board", category: "character", name },
    operator: "gte",
    value: 1,
  }) as const;

export const playRevealedWhitebeard = (
  maxCost: number,
  bind: string,
): MechanicEffect =>
  revealTopThen(bind, {
    kind: "choose",
    selector: {
      player: "self",
      zone: "deck",
      binding: bind,
      category: "character",
      typeIncluding: "Whitebeard Pirates",
      maxCost,
    },
    bind: `${bind}-play`,
    min: 0,
    max: 1,
    effect: { kind: "play", binding: `${bind}-play` },
  });

export const op08OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP08-004",
      {
        effect: {
          kind: "if",
          condition: haveNamed("Chess"),
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCurrentPower: 3_000,
            },
            bind: "op08-kuromarimo-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op08-kuromarimo-ko" },
          },
        },
      },
    ],
    [
      "OP08-005",
      {
        effect: {
          kind: "sequence",
          effects: [
            powerDebuff(2_000, "op08-chess-debuff"),
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: {
                  zone: "board",
                  category: "character",
                  name: "Kuromarimo",
                },
                operator: "eq",
                value: 0,
              },
              then: playFromHand(
                { name: "Kuromarimo" },
                "op08-chess-kuromarimo",
              ),
            },
          ],
        },
      },
    ],
    [
      // [Your Turn] guard in chopperDig is load-bearing here: [On Play] can fire on opponent's turn via Counter or Trigger.
      "OP08-007",
      chopperDig,
    ],
    ["OP08-008", { effect: powerDebuff(1_000, "op08-dalton-debuff") }],
    [
      "OP08-015",
      lookAndAdd(4, "op08-kureha-looked", {
        anyOf: [{ name: "Tony Tony.Chopper" }, { type: "Drum Kingdom" }],
        excludeName: "Dr.Kureha",
      }),
    ],
    [
      "OP08-022",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-type", player: "self", type: "Minks" },
          then: restLock(5, "op08-inuarashi-lock", 2),
        },
      },
    ],
    ["OP08-025", { effect: restLock(3, "op08-shishilian-lock") }],
    [
      "OP08-028",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "rested-cards",
            player: "opponent",
            operator: "gte",
            value: 7,
          },
          then: {
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP08-031",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Minks",
            maxCost: 2,
            rested: true,
          },
          bind: "op08-miyagi-active",
          min: 0,
          max: 1,
          effect: {
            kind: "update",
            binding: "op08-miyagi-active",
            rested: false,
          },
        },
      },
    ],
    [
      "OP08-033",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "Minks" },
              {
                kind: "rested-cards",
                player: "opponent",
                operator: "gte",
                value: 7,
              },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 2,
            },
            bind: "op08-roddy-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op08-roddy-ko" },
          },
        },
      },
    ],
    [
      "OP08-034",
      lookAndAdd(5, "op08-wanda-looked", {
        type: "Minks",
        excludeName: "Wanda",
      }),
    ],
    [
      // Leader gate stays inside revealTwoWhitebeard so the reveal/bottom-order still resolves when the gate fails.
      "OP08-040",
      {
        effect: revealTwoWhitebeard("op08-atmos-reveal", {
          kind: "if",
          condition: whitebeardLeader,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 4,
            },
            bind: "op08-atmos-bounce",
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: "op08-atmos-bounce",
              to: { player: "owner", zone: "hand" },
            },
          },
        }),
      },
    ],
    [
      "OP08-043",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              whitebeardLeader,
              {
                kind: "zone-count",
                player: "self",
                zone: "life",
                operator: "lte",
                value: 2,
              },
            ],
          },
          then: {
            kind: "select",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op08-newgate-tax",
            count: "all",
            effect: {
              kind: "restrict",
              binding: "op08-newgate-tax",
              restriction: "attack-taxed",
              handTrashCost: 2,
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "OP08-047",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
              excludeSource: true,
            },
            bind: "op08-jozu-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op08-jozu-cost",
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "either",
                    zone: "board",
                    category: "character",
                    maxCost: 6,
                  },
                  bind: "op08-jozu-bounce",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op08-jozu-bounce",
                    to: { player: "owner", zone: "hand" },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP08-049",
      {
        effect: revealTopThen("op08-jil-top", {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "deck",
              binding: "op08-jil-top",
              typeIncluding: "Whitebeard Pirates",
            },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
    [
      "OP08-050",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op08-namule-back",
              min: 2,
              max: 2,
              effect: {
                kind: "order-to-bottom",
                binding: "op08-namule-back",
                to: { player: "self", zone: "deck", position: "top" },
                alternate: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    ["OP08-052", { effect: playRevealedWhitebeard(4, "op08-ace-top") }],
    [
      "OP08-060",
      {
        effect: donMinusOne({
          kind: "if",
          condition: {
            kind: "field-don",
            player: "opponent",
            operator: "gte",
            value: 5,
          },
          then: {
            kind: "grant-keyword",
            binding: SOURCE_BINDING,
            keyword: "Rush",
            expiresAfterTurns: 0,
          },
        }),
      },
    ],
    [
      "OP08-063",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "life",
              position: "top",
              faceUp: true,
            },
            bind: "op08-katakuri-life",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "update",
                  binding: "op08-katakuri-life",
                  faceUp: false,
                },
                rampActive,
              ],
            },
          },
        },
      },
    ],
    [
      "OP08-069",
      {
        effect: donMinusOne(
          payFromHand({ player: "self", zone: "hand" }, "op08-linlin-cost", 1, {
            kind: "sequence",
            effects: [
              deckTopToLife("op08-linlin-life"),
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 6,
                },
                bind: "op08-linlin-bury",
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
                        binding: "op08-linlin-bury",
                        to: { player: "owner", zone: "life", position: "top" },
                        faceUp: true,
                      },
                    },
                    {
                      id: "bottom",
                      label: "Add it to the bottom of their Life cards",
                      effect: {
                        kind: "move",
                        binding: "op08-linlin-bury",
                        to: {
                          player: "owner",
                          zone: "life",
                          position: "bottom",
                        },
                        faceUp: true,
                      },
                    },
                  ],
                },
              },
            ],
          }),
        ),
      },
    ],
    [
      "OP08-080",
      lookAndAdd(5, "op08-queen-looked", {
        type: "Animal Kingdom Pirates",
        excludeName: "Queen",
      }),
    ],
    [
      "OP08-086",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "opponent",
            selector: { zone: "board", category: "character", maxCost: 0 },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op08-ginrummy-trash",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op08-ginrummy-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP08-088",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", category: "character" },
          bind: "op08-duval-cost",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-cost",
            binding: "op08-duval-cost",
            amount: 1,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP08-090",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            type: "SMILE",
            maxCost: 2,
          },
          bind: "op08-hamlet-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op08-hamlet-play" },
        },
      },
    ],
    [
      "OP08-091",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op08-whoswho-cost",
            1,
            koCostAtMost(3, "op08-whoswho-ko"),
          ),
        },
      },
    ],
    [
      "OP08-092",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            name: "Ulti",
            maxCost: 4,
          },
          bind: "op08-page-one-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op08-page-one-play" },
        },
      },
    ],
    [
      "OP08-100",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 7,
              bind: "op08-south-bird",
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op08-south-bird",
                name: "Upper Yard",
              },
              bind: "op08-south-bird-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op08-south-bird-play" },
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op08-south-bird",
              },
              bind: "op08-south-bird-rest",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "op08-south-bird-rest",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP08-102",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op08-opera-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCostFromZoneCount: { player: "self", zone: "life" },
              },
              bind: "op08-opera-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op08-opera-ko" },
            },
          ),
        },
      },
    ],
    [
      "OP08-106",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", hasTrigger: true },
            "op08-nami-cost",
            1,
            {
              kind: "sequence",
              effects: [
                koCostAtMost(5, "op08-nami-ko"),
                {
                  kind: "if",
                  condition: {
                    kind: "zone-count",
                    player: "self",
                    zone: "hand",
                    operator: "lte",
                    value: 3,
                  },
                  then: { kind: "draw", player: "self", count: 1 },
                },
              ],
            },
          ),
        },
      },
    ],
    [
      "OP08-109",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Shandian Warrior",
              },
              hasNamed("Kalgara"),
            ],
          },
          then: deckTopToLife("op08-noland-life"),
        },
      },
    ],
    [
      "OP08-110",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op08-wyper-looked", { name: "Upper Yard" }).effect,
            playFromHand({ name: "Upper Yard" }, "op08-wyper-stage"),
          ],
        },
      },
    ],
    ["OP08-112", snakeAttackLock],
    [
      "OP08-118",
      {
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
              bind: "op08-rayleigh-big",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op08-rayleigh-big",
                amount: -3_000,
                expiresAfterTurns: 1,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                excludeBinding: "op08-rayleigh-big",
              },
              bind: "op08-rayleigh-small",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op08-rayleigh-small",
                amount: -2_000,
                expiresAfterTurns: 1,
              },
            },
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxCurrentPower: 3_000,
              },
              bind: "op08-rayleigh-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op08-rayleigh-ko" },
            },
          ],
        },
      },
    ],
  ],
};
