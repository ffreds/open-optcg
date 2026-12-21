import { type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  donMinus,
  drawAndDiscard,
  lookAndAdd,
  payFromHand,
  restCostAtMost,
} from "./shared.js";
import {
  deckTopToLife,
  playCharacterFromHand,
  revealFromHand,
} from "./eb05-shared.js";

export const atlasSearch: MechanicProgram = lookAndAdd(4, "eb05-050-look", {
  attribute: "Wisdom",
});

export const eb05OnPlayMechanics: SetMechanics = {
  onPlay: [
    [
      "EB05-001",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Supernovas",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 2 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "character",
                  maxPower: 2000,
                },
                bind: "eb05-001-play",
                min: 0,
                max: 2,
                effect: { kind: "play", binding: "eb05-001-play" },
              },
            ],
          },
        },
      },
    ],
    [
      "EB05-002",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "eb05-002-look", { type: "Navy", minCost: 2 }, 2)
              .effect,
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "eb05-002-trash",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb05-002-trash",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "EB05-004",
      {
        effect: {
          kind: "optional",
          effect: revealFromHand({ category: "event" }, 2, "eb05-004-reveal", {
            kind: "draw",
            player: "self",
            count: 2,
          }),
        },
      },
    ],
    [
      "EB05-005",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Revolutionary Army",
            hasTrigger: true,
          },
          bind: "eb05-005-buff",
          min: 0,
          max: 3,
          effect: {
            kind: "modify-power",
            binding: "eb05-005-buff",
            amount: 2000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "EB05-007",
      {
        effect: {
          kind: "optional",
          effect: revealFromHand(
            { anyOf: [{ category: "event" }, { type: "Punk Hazard" }] },
            3,
            "eb05-007-reveal",
            { kind: "draw", player: "self", count: 1 },
          ),
        },
      },
    ],
    [
      "EB05-011",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "leader-has-name", player: "self", name: "Shirahoshi" },
              {
                kind: "selector-count",
                player: "self",
                selector: { zone: "life", position: "top", faceUp: true },
                operator: "gte",
                value: 1,
              },
            ],
          },
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "life",
                position: "top",
                faceUp: true,
              },
              bind: "eb05-011-life",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "update", binding: "eb05-011-life", faceUp: false },
                  restCostAtMost(5, "eb05-011-rest"),
                ],
              },
            },
          },
        },
      },
    ],
    ["EB05-012", { effect: restCostAtMost(6, "eb05-012-rest") }],
    [
      "EB05-014",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "eb05-014-look",
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "eb05-014-look",
                anyOf: [{ name: "Megalo" }, { type: "Neptunian" }],
              },
              bind: "eb05-014-add",
              min: 0,
              max: 2,
              effect: {
                kind: "move",
                binding: "eb05-014-add",
                to: { player: "self", zone: "hand" },
              },
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "eb05-014-look",
              },
              bind: "eb05-014-rest",
              count: "all",
              effect: {
                kind: "move",
                binding: "eb05-014-rest",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "EB05-016",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: playCharacterFromHand(
            { maxCost: 5, attribute: "Wisdom" },
            "eb05-016-play",
          ),
        },
      },
    ],
    [
      "EB05-018",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 6,
          },
          bind: "eb05-018-lock",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "eb05-018-lock",
            restriction: "cannot-refresh",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    [
      "EB05-061",
      {
        effect: playCharacterFromHand(
          { color: "Red", maxCost: 2 },
          "eb05-061-play",
        ),
      },
    ],
    [
      // Lock goes after the free play so it allows the play itself yet blocks follow-up [On Play] plays queued behind it (EB05-021 ruling 1).
      "EB05-021",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                type: "Cross Guild",
                maxCost: 8,
              },
              bind: "eb05-021-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb05-021-play" },
            },
            {
              kind: "restrict-player",
              player: "self",
              restriction: "cannot-play-characters",
              expiresAfterTurns: 0,
            },
          ],
        },
      },
    ],
    [
      "EB05-023",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", category: "event" },
            "eb05-023-cost",
            2,
            { kind: "draw", player: "self", count: 3 },
          ),
        },
      },
    ],
    ["EB05-025", lookAndAdd(3, "eb05-025-look", { type: "Impel Down" })],
    [
      "EB05-027",
      {
        effect: {
          kind: "sequence",
          effects: [
            drawAndDiscard(3, 2, "eb05-027-trash"),
            {
              kind: "choose",
              selector: {
                player: "either",
                zone: "board",
                category: "character",
                maxCost: 2,
              },
              bind: "eb05-027-bury",
              min: 0,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb05-027-bury",
                to: { player: "owner", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "EB05-028",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "hand",
            operator: "gte",
            value: 9,
          },
          then: {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            chooser: "opponent",
            bind: "eb05-028-discard",
            min: 4,
            max: 4,
            effect: {
              kind: "move",
              binding: "eb05-028-discard",
              to: { player: "owner", zone: "trash" },
            },
          },
        },
      },
    ],
    [
      // Leader gate intentionally sits inside donMinus (printed order): returning a DON!! under another Leader is still a legal line.
      "EB05-031",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "The Vinsmoke Family",
          },
          then: { kind: "trash-top", player: "self", count: 10 },
        }),
      },
    ],
    [
      "EB05-033",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-has-type",
                player: "self",
                type: "Straw Hat Crew",
              },
              {
                kind: "field-don-versus",
                player: "self",
                operator: "lt",
                by: 6,
              },
            ],
          },
          then: {
            kind: "sequence",
            effects: [
              drawAndDiscard(3, 2, "eb05-033-trash"),
              { kind: "add-don", player: "self", count: 4, rested: true },
            ],
          },
        },
      },
    ],
    [
      // Field DON!! count intentionally evaluates inside donMinus after returning 2 DON!!, so 7-8 before paying fails the check (EB05-034 ruling 1).
      "EB05-034",
      {
        effect: donMinus(2, {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "self",
            operator: "gte",
            value: 7,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "eb05-034-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "eb05-034-debuff",
              amount: -4_000,
              expiresAfterTurns: 0,
            },
          },
        }),
      },
    ],
    [
      "EB05-035",
      {
        effect: donMinus(1, {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "eb05-035-look", { type: "SMILE" }, 2).effect,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                type: "SMILE",
                maxPower: 5_000,
              },
              bind: "eb05-035-play",
              min: 0,
              max: 2,
              effect: { kind: "play", binding: "eb05-035-play" },
            },
          ],
        }),
      },
    ],
    [
      "EB05-036",
      {
        effect: {
          kind: "if",
          condition: { kind: "leader-has-type", player: "self", type: "Navy" },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              { kind: "add-don", player: "self", count: 1, rested: true },
            ],
          },
        },
      },
    ],
    [
      "EB05-037",
      lookAndAdd(3, "eb05-037-look", { type: "Animal Kingdom Pirates" }),
    ],
    [
      "EB05-038",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            name: "Senor Pink",
          },
          bind: "eb05-038-buff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "eb05-038-buff",
            amount: 3_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    ["EB05-042", { effect: drawAndDiscard(2, 2, "eb05-042-trash") }],
    [
      "EB05-044",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              {
                kind: "leader-type-including",
                player: "self",
                text: "Baroque Works",
              },
              {
                kind: "selector-count",
                player: "opponent",
                selector: { zone: "board", category: "character", maxCost: 0 },
                operator: "gte",
                value: 1,
              },
            ],
          },
          then: {
            kind: "select",
            selector: { player: "opponent", zone: [], includeLeader: true },
            bind: "eb05-044-leader",
            count: "all",
            effect: {
              kind: "modify-power",
              binding: "eb05-044-leader",
              amount: -1_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      // Omits excludeSource intentionally: EB05-045 may K.O. herself (Bandai ruling EB05-045#1).
      "EB05-045",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            typeIncluding: "Baroque Works",
          },
          bind: "eb05-045-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "eb05-045-ko" },
        },
      },
    ],
    [
      "EB05-047",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "eb05-047-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                maxCost: 2,
              },
              bind: "eb05-047-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb05-047-play" },
            },
          ),
        },
      },
    ],
    ["EB05-050", atlasSearch],
    [
      "EB05-051",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCostFromZoneCount: { player: "either", zone: "life" },
            canRest: true,
          },
          bind: "eb05-051-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "eb05-051-rest" },
        },
      },
    ],
    [
      "EB05-055",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "turn-player", player: "self" },
              {
                kind: "leader-has-attribute",
                player: "self",
                attribute: "Wisdom",
              },
            ],
          },
          then: deckTopToLife("eb05-055-life"),
        },
      },
    ],
    [
      "EB05-056",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand", hasTrigger: true },
            "eb05-056-cost",
            1,
            {
              kind: "if",
              condition: {
                kind: "leader-has-name",
                player: "self",
                name: "Nico Robin",
              },
              then: { kind: "draw", player: "self", count: 2 },
            },
          ),
        },
      },
    ],
  ],
};
