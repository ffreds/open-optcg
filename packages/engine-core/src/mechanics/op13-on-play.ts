import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  addRestedDon,
  anyGivenDon,
  filmOrStrawHatLeader,
  opponentLifeToTheirHand,
  setDonActive,
} from "./op13-shared.js";
import { turnLifeFaceUp } from "./op11-shared.js";
import {
  donMinus,
  lookAndAdd,
  lookAndAddOrTrash,
  payFromHand,
} from "./shared.js";

const giveRestedDonToNamed = (
  name: string,
  count: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "board", includeLeader: true, name },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "attach-don",
    player: "self",
    from: "rested",
    count,
    target: { binding: bind },
  },
});

const playHancock = (maxCost: number, bind: string): MechanicEffect => ({
  kind: "if",
  condition: { kind: "leader-has-name", player: "self", name: "Boa Hancock" },
  then: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "hand",
      category: "character",
      name: "Boa Hancock",
      maxCost,
    },
    bind,
    min: 0,
    max: 1,
    effect: { kind: "play", binding: bind },
  },
});

export const op13OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "OP13-006",
      { effect: giveRestedDonToNamed("Monkey.D.Luffy", 2, "op13-woop-slap") },
    ],
    [
      "OP13-012",
      lookAndAdd(4, "op13-vivi-look", {
        anyOf: [{ type: "Alabasta" }, { type: "Straw Hat Crew" }],
        minCost: 2,
      }),
    ],
    [
      "OP13-013",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 0,
          },
          bind: "op13-higuma-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op13-higuma-ko" },
        },
      },
    ],
    [
      "OP13-023",
      {
        effect: {
          kind: "sequence",
          effects: [
            setDonActive(2),
            {
              kind: "restrict-player",
              player: "self",
              restriction: "cannot-play-characters",
              minBaseCost: 5,
              expiresAfterTurns: 0,
            },
          ],
        },
      },
    ],
    [
      "OP13-024",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              anyOf: [{ type: "Music" }, { type: "FILM" }],
            },
            bind: "op13-gordon-reveal",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "reveal", binding: "op13-gordon-reveal" },
                {
                  kind: "activate-don-at-end-of-turn",
                  player: "self",
                  count: 2,
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP13-025",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "FILM" },
              {
                kind: "leader-has-attribute",
                player: "self",
                attribute: "Strike",
              },
            ],
          },
          then: setDonActive(1),
        },
      },
    ],
    ["OP13-027", { effect: setDonActive(2) }],
    [
      "OP13-028",
      {
        effect: {
          kind: "sequence",
          effects: [
            setDonActive(10),
            {
              kind: "restrict-player",
              player: "self",
              restriction: "cannot-play-from-hand",
              expiresAfterTurns: 0,
            },
          ],
        },
      },
    ],
    ["OP13-030", { effect: setDonActive(2) }],
    [
      "OP13-032",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 8,
          },
          bind: "op13-robin-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "op13-robin-lock",
            restriction: "cannot-rest",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "OP13-034",
      {
        effect: {
          kind: "if",
          condition: filmOrStrawHatLeader,
          then: setDonActive(1),
        },
      },
    ],
    [
      "OP13-037",
      {
        effect: {
          kind: "if",
          condition: filmOrStrawHatLeader,
          then: setDonActive(2),
        },
      },
    ],
    ["OP13-041", { effect: { kind: "draw", player: "self", count: 2 } }],
    [
      "OP13-043",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op13-otama-trash",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op13-otama-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
            ],
          },
        },
      },
    ],
    ["OP13-050", { effect: playHancock(3, "op13-sandersonia-play") }],
    ["OP13-052", { effect: playHancock(6, "op13-marigold-play") }],
    [
      "OP13-061",
      {
        effect: {
          kind: "if",
          condition: anyGivenDon,
          then: {
            kind: "sequence",
            effects: [
              addRestedDon,
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 1,
                },
                bind: "op13-inuarashi-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op13-inuarashi-ko" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP13-062",
      {
        effect: {
          kind: "if",
          condition: anyGivenDon,
          then: { kind: "add-don", player: "self", count: 1, rested: false },
        },
      },
    ],
    [
      "OP13-063",
      { effect: { kind: "if", condition: anyGivenDon, then: addRestedDon } },
    ],
    [
      "OP13-064",
      {
        effect: donMinus(3, {
          kind: "sequence",
          effects: [
            {
              kind: "select",
              selector: { player: "self", zone: [], includeLeader: true },
              bind: "op13-roger-leader",
              count: "all",
              effect: {
                kind: "modify-power",
                binding: "op13-roger-leader",
                amount: 2_000,
                expiresAfterTurns: 1,
              },
            },
            {
              kind: "select",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op13-roger-debuff",
              count: "all",
              effect: {
                kind: "modify-power",
                binding: "op13-roger-debuff",
                amount: -2_000,
                expiresAfterTurns: 1,
              },
            },
          ],
        }),
      },
    ],
    [
      "OP13-065",
      lookAndAdd(5, "op13-shanks-look", {
        typeIncluding: "Roger Pirates",
        excludeName: "Shanks",
      }),
    ],
    [
      "OP13-066",
      {
        effect: {
          kind: "if",
          condition: anyGivenDon,
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                  canRest: true,
                },
                bind: "op13-rayleigh-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op13-rayleigh-rest" },
              },
              { kind: "add-don-at-end-of-turn", player: "self", count: 1 },
            ],
          },
        },
      },
    ],
    [
      "OP13-067",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-type-including",
            player: "self",
            text: "Roger Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op13-gaban-trash",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op13-gaban-trash",
                  to: { player: "self", zone: "trash" },
                },
              },
              addRestedDon,
            ],
          },
        },
      },
    ],
    [
      "OP13-068",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-type-including",
            player: "self",
            text: "Roger Pirates",
          },
          then: addRestedDon,
        },
      },
    ],
    [
      "OP13-069",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "stage",
            maxCost: 3,
          },
          bind: "op13-tom-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op13-tom-recur",
            to: { player: "self", zone: "hand" },
          },
        }),
      },
    ],
    [
      "OP13-071",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 8,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 3_000,
            },
            bind: "op13-nekomamushi-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op13-nekomamushi-ko" },
          },
        },
      },
    ],
    [
      "OP13-072",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-type-including",
                player: "self",
                text: "Roger Pirates",
              },
              anyGivenDon,
            ],
          },
          then: addRestedDon,
        },
      },
    ],
    [
      "OP13-074",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            type: "Homies",
            maxPower: 3_000,
          },
          bind: "op13-hera-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op13-hera-play" },
        },
      },
    ],
    ["OP13-083", lookAndAdd(5, "op13-saturn-look", { type: "Five Elders" })],
    [
      "OP13-086",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAddOrTrash(3, "op13-shalria-look", {
              type: "Celestial Dragons",
              excludeName: "Saint Shalria",
            }).effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op13-shalria-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op13-shalria-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    ["OP13-087", { effect: { kind: "trash-top", player: "self", count: 1 } }],
    [
      "OP13-091",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op13-mars-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                maxBaseCost: 5,
              },
              bind: "op13-mars-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op13-mars-ko" },
            },
          ),
        },
      },
    ],
    [
      "OP13-092",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "stage",
              type: "Mary Geoise",
              minBaseCost: 1,
              maxBaseCost: 1,
            },
            bind: "op13-mjosgard-stage",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op13-mjosgard-stage" },
          },
        },
      },
    ],
    [
      "OP13-093",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op13-morgans-trash",
              min: 2,
              max: 2,
              effect: {
                kind: "move",
                binding: "op13-morgans-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP13-094",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Celestial Dragons",
          },
          bind: "op13-york-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op13-york-buff",
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP13-095",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op13-rosward-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "every-character-matches",
                player: "self",
                selector: { zone: "board", type: "Celestial Dragons" },
              },
              then: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxBaseCost: 3,
                },
                bind: "op13-rosward-ko",
                min: 0,
                max: 2,
                effect: { kind: "knock-out", binding: "op13-rosward-ko" },
              },
            },
          ),
        },
      },
    ],
    [
      "OP13-105",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "op13-momonosuke",
              zone: "life",
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "life",
                binding: "op13-momonosuke",
              },
              bind: "op13-momonosuke-bottom",
              min: 0,
              max: 5,
              effect: {
                kind: "move",
                binding: "op13-momonosuke-bottom",
                to: { player: "self", zone: "life", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      // Per Bandai OP13-108 Q&A (1), opponent Life-to-hand is gated inside the {Egghead} Leader check, not unconditional.
      "OP13-108",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Egghead",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "grant-keyword",
                binding: SOURCE_BINDING,
                keyword: "Rush",
                expiresAfterTurns: 0,
              },
              opponentLifeToTheirHand("op13-bonney-life"),
            ],
          },
        },
      },
    ],
    [
      "OP13-110",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Egghead",
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              maxCost: 5,
              hasTrigger: true,
            },
            bind: "op13-stussy-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op13-stussy-play" },
          },
        },
      },
    ],
    [
      "OP13-113",
      lookAndAdd(4, "op13-lilith-look", {
        hasTrigger: true,
        excludeName: "Lilith",
      }),
    ],
    [
      "OP13-114",
      turnLifeFaceUp("op13-snake-cost", {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
        },
        bind: "op13-snake-debuff",
        min: 0,
        max: 1,
        effect: {
          kind: "modify-power",
          binding: "op13-snake-debuff",
          amount: -2_000,
          expiresAfterTurns: 0,
        },
      }),
    ],
    [
      "OP13-118",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-multicolored", player: "self" },
          then: {
            kind: "sequence",
            effects: [
              setDonActive(4),
              {
                kind: "restrict-player",
                player: "self",
                restriction: "cannot-play-characters",
                minBaseCost: 5,
                expiresAfterTurns: 0,
              },
            ],
          },
        },
      },
    ],
    [
      "OP13-119",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "attach-don",
              player: "self",
              from: "rested",
              count: 1,
              target: "leader",
            },
            {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 5,
                },
                bind: "op13-ace-bounce",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op13-ace-bounce",
                      to: { player: "owner", zone: "hand" },
                    },
                    // Per Bandai OP13-119 Q&A (2), the opponent's play only triggers if the bounced Character reached hand (not replaced).
                    {
                      kind: "if",
                      condition: {
                        kind: "selector-count",
                        player: "opponent",
                        selector: { zone: "hand", binding: "op13-ace-bounce" },
                        operator: "gte",
                        value: 1,
                      },
                      then: {
                        kind: "choose",
                        selector: {
                          player: "opponent",
                          zone: "hand",
                          category: "character",
                          maxCost: 4,
                        },
                        chooser: "opponent",
                        bind: "op13-ace-their-play",
                        min: 0,
                        max: 1,
                        effect: {
                          kind: "play",
                          binding: "op13-ace-their-play",
                          player: "opponent",
                        },
                      },
                    },
                  ],
                },
              },
            },
          ],
        },
      },
    ],
  ],
};

export { giveRestedDonToNamed };
