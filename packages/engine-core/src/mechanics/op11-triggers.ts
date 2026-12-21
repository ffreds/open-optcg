import { type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { op11EventPrograms } from "./op11-main.js";
import { op11OnPlayMechanics } from "./op11-on-play.js";
import { playFromHand } from "./op08-shared.js";
import { lookAndPlay } from "./op06-shared.js";
import { asOnPlayTrigger, payFromHand } from "./shared.js";
import { placeAtTopOrBottom } from "./op11-shared.js";

const restOpponentUpToCost = (cost: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost: cost,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

const ownLeaderOrCharacterBuff = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "board", includeLeader: true },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount: 1_000,
    expiresAfterTurns: 0,
  },
});

const saulOnPlay = (op11OnPlayMechanics.onPlay ?? []).find(
  ([cardNumber]) => cardNumber === "OP11-075",
)![1];

const fishManOrMerfolk = (maxCost: number) => ({
  category: "character" as const,
  anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
  maxCost,
});

const hasActiveDon = {
  kind: "active-don",
  player: "self",
  operator: "gte",
  value: 1,
} as const;

export const op11TriggerMechanics: SetMechanics = {
  onStartOfYourTurn: [
    [
      // [Start of Your Turn] fires before Refresh Phase returns given DON!!, so DON!! still attached from last turn count.
      "OP11-040",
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
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "look-at",
                  player: "self",
                  count: 5,
                  bind: "op11-luffy-leader-look",
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "deck",
                    binding: "op11-luffy-leader-look",
                    type: "Straw Hat Crew",
                  },
                  bind: "op11-luffy-leader-add",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op11-luffy-leader-add",
                    to: { player: "self", zone: "hand" },
                  },
                },
                placeAtTopOrBottom(
                  "op11-luffy-leader-look",
                  "op11-luffy-leader-rest",
                ),
              ],
            },
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "OP11-051",
      {
        opponentEffectOnly: true,
        program: lookAndPlay(5, "op11-sanji-look", {
          category: "character",
          type: "Straw Hat Crew",
          maxCost: 5,
        }),
      },
    ],
    [
      "OP11-024",
      {
        opponentEffectOnly: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                hasActiveDon,
                {
                  kind: "zone-count",
                  player: "self",
                  zone: "hand",
                  operator: "gte",
                  value: 1,
                },
              ],
            },
            then: {
              kind: "optional",
              effect: payFromHand(
                { player: "self", zone: "hand" },
                "op11-aladine-cost",
                1,
                {
                  kind: "sequence",
                  effects: [
                    { kind: "rest-don", player: "self", count: 1 },
                    playFromHand(fishManOrMerfolk(6), "op11-aladine-play"),
                  ],
                },
              ),
            },
          },
        },
      },
    ],
    [
      "OP11-035",
      {
        opponentEffectOnly: true,
        program: {
          effect: {
            kind: "if",
            condition: hasActiveDon,
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 1 },
                  playFromHand(fishManOrMerfolk(4), "op11-tiger-play"),
                ],
              },
            },
          },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP11-021",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "lte",
            value: 6,
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  anyOf: [{ type: "Fish-Man" }, { type: "Merfolk" }],
                  rested: true,
                },
                bind: "op11-jinbe-leader-active",
                min: 0,
                max: 1,
                effect: {
                  kind: "update",
                  binding: "op11-jinbe-leader-active",
                  rested: false,
                },
              },
              { kind: "activate-don", player: "self", count: 1 },
            ],
          },
        },
      },
    ],
    [
      "OP11-067",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                type: "Big Mom Pirates",
                minCost: 3,
                rested: true,
              },
              bind: "op11-katakuri-active",
              min: 0,
              max: 2,
              effect: {
                kind: "update",
                binding: "op11-katakuri-active",
                rested: false,
              },
            },
            { kind: "add-don", player: "self", count: 1, rested: true },
          ],
        },
      },
    ],
  ],
  trigger: [
    [
      "OP11-018",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 6_000,
          },
          bind: "op11-honesty-trigger-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op11-honesty-trigger-ko" },
        },
      },
    ],
    ["OP11-019", { effect: ownLeaderOrCharacterBuff("op11-glorp-trigger") }],
    ["OP11-020", { effect: ownLeaderOrCharacterBuff("op11-calibur-trigger") }],
    ["OP11-023", { effect: restOpponentUpToCost(4, "op11-arlong-trigger") }],
    [
      "OP11-028",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 3,
          },
          bind: "op11-lord-trigger-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op11-lord-trigger-ko" },
        },
      },
    ],
    ["OP11-037", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP11-039", { effect: restOpponentUpToCost(4, "op11-vagabond-trigger") }],
    [
      "OP11-059",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "either",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op11-cobra-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op11-cobra-trigger",
            to: { player: "owner", zone: "hand" },
          },
        },
      },
    ],
    ["OP11-060", op11EventPrograms["OP11-060"]!],
    ["OP11-075", asOnPlayTrigger(saulOnPlay)],
    [
      "OP11-098",
      { effect: ownLeaderOrCharacterBuff("op11-blue-hole-trigger") },
    ],
    ["OP11-099", op11EventPrograms["OP11-099"]!],
    [
      "OP11-115",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 2,
          },
          bind: "op11-not-my-type-trigger",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op11-not-my-type-trigger" },
        },
      },
    ],
    [
      "OP11-116",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 4,
          },
          bind: "op11-ultramarine-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "choice",
            branches: [
              {
                id: "top",
                label: "Add it to the top of the owner's Life cards",
                effect: {
                  kind: "move",
                  binding: "op11-ultramarine-trigger",
                  to: { player: "owner", zone: "life", position: "top" },
                  faceUp: true,
                },
              },
              {
                id: "bottom",
                label: "Add it to the bottom of the owner's Life cards",
                effect: {
                  kind: "move",
                  binding: "op11-ultramarine-trigger",
                  to: { player: "owner", zone: "life", position: "bottom" },
                  faceUp: true,
                },
              },
            ],
          },
        },
      },
    ],
  ],
};
