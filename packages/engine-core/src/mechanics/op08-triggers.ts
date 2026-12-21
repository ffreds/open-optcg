import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { asOnPlayTrigger, paidToHand, payFromHand } from "./shared.js";
import {
  donMinusOne,
  koCostAtMost,
  playFromHand,
  rampActive,
  rampRested,
  snakeAttackLock,
} from "./op08-shared.js";
import { imperialFlame } from "./op08-main.js";
import { op08OnPlayMechanics } from "./op08-on-play.js";

const onPlayProgram = (cardNumber: string) =>
  (op08OnPlayMechanics.onPlay ?? []).find(
    ([number]) => number === cardNumber,
  )![1];

const drawOne = { effect: { kind: "draw", player: "self", count: 1 } } as const;

export const drawTwoTrashOne: MechanicEffect = {
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 2 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind: "op08-draw-two-trash",
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: "op08-draw-two-trash",
        to: { player: "self", zone: "trash" },
      },
    },
  ],
};

// Keep the Life check inside payFromHand: the cost is still payable at 3+ Life for no effect, and nesting blocks unpayable hands.
export const seraphimTrigger = (bind: string, then?: MechanicEffect) => ({
  effect: {
    kind: "optional" as const,
    effect: payFromHand({ player: "self", zone: "hand" }, bind, 1, {
      kind: "if",
      condition: {
        kind: "zone-count",
        player: "self",
        zone: "life",
        operator: "lte",
        value: 2,
      },
      then: then
        ? {
            kind: "sequence",
            effects: [{ kind: "play", binding: SOURCE_BINDING }, then],
          }
        : { kind: "play", binding: SOURCE_BINDING },
    }),
  },
});

const fetchFromDeck = (
  name: string,
  maxCost: number,
  bind: string,
): MechanicEffect =>
  donMinusOne({
    kind: "sequence",
    effects: [
      {
        kind: "choose",
        selector: {
          player: "self",
          zone: "deck",
          category: "character",
          name,
          maxCost,
        },
        bind,
        min: 0,
        max: 1,
        effect: { kind: "play", binding: bind },
      },
      { kind: "shuffle-deck", player: "self" },
    ],
  });

const onOpponentTurn = (effect: MechanicEffect): MechanicEffect => ({
  kind: "if",
  condition: { kind: "turn-player", player: "opponent" },
  then: effect,
});

export const op08TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "OP08-017",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", includeLeader: true },
          bind: "op08-never-shoot-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op08-never-shoot-trigger",
            amount: 1_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP08-018",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "board", includeLeader: true },
          bind: "op08-cloven-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op08-cloven-trigger",
            amount: -3_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP08-019",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 5_000,
          },
          bind: "op08-munch-trigger",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op08-munch-trigger" },
        },
      },
    ],
    ["OP08-037", drawOne],
    ["OP08-053", drawOne],
    [
      "OP08-038",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 3,
            canRest: true,
            rested: false,
          },
          bind: "op08-comrade-trigger",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op08-comrade-trigger" },
        },
      },
    ],
    ["OP08-056", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP08-068",
      { effect: donMinusOne({ kind: "play", binding: SOURCE_BINDING }) },
    ],
    ["OP08-075", { effect: rampActive }],
    ["OP08-076", { effect: rampActive }],
    ["OP08-091", { effect: koCostAtMost(3, "op08-whoswho-trigger") }],
    ["OP08-097", { effect: koCostAtMost(3, "op08-helice-trigger") }],
    ["OP08-094", { effect: imperialFlame }],
    [
      "OP08-095",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "board", includeLeader: true },
          bind: "op08-iron-body-trigger",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op08-iron-body-trigger",
            amount: 2_000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP08-096",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            color: "Black",
            maxCost: 3,
          },
          bind: "op08-dreams-trigger",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op08-dreams-trigger" },
        },
      },
    ],
    [
      "OP08-104",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op08-poire-cost",
            1,
            {
              kind: "sequence",
              effects: [
                { kind: "play", binding: SOURCE_BINDING },
                { kind: "draw", player: "self", count: 1 },
              ],
            },
          ),
        },
      },
    ],
    ["OP08-105", { effect: drawTwoTrashOne }],
    ["OP08-115", { effect: drawTwoTrashOne }],
    ["OP08-106", asOnPlayTrigger(onPlayProgram("OP08-106"))],
    ["OP08-111", seraphimTrigger("op08-shark-trigger")],
    ["OP08-114", seraphimTrigger("op08-hawk-trigger")],
    [
      "OP08-113",
      seraphimTrigger("op08-bear-trigger", koCostAtMost(3, "op08-bear-ko")),
    ],
    ["OP08-112", asOnPlayTrigger(snakeAttackLock)],
    [
      "OP08-117",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: { player: "self", zone: "life", position: "top" },
            bind: "op08-burn-blade-trigger",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "op08-burn-blade-trigger",
                  to: { player: "self", zone: "hand" },
                },
                paidToHand("op08-burn-blade-trigger", [
                  {
                    kind: "choose",
                    selector: { player: "self", zone: "hand" },
                    bind: "op08-burn-blade-stack",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op08-burn-blade-stack",
                      to: { player: "self", zone: "life", position: "top" },
                    },
                  },
                ]),
              ],
            },
          },
        },
      },
    ],
  ],
  onKo: [
    [
      "OP08-030",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "rest-don",
              label: "Rest 1 of their DON!! cards",
              effect: { kind: "rest-don", player: "opponent", count: 1 },
            },
            {
              id: "ko",
              label: "K.O. 1 of their rested Characters (cost 6 or less)",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  rested: true,
                  maxCost: 6,
                },
                bind: "op08-pedro-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op08-pedro-ko" },
              },
            },
          ],
        },
      },
    ],
    ["OP08-066", { effect: rampRested }],
    ["OP08-068", { effect: rampRested }],
    [
      "OP08-070",
      {
        effect: donMinusOne(
          playFromHand(
            { name: "Viscount Hiyoko", maxCost: 5 },
            "op08-tamago-hiyoko",
          ),
        ),
      },
    ],
    [
      "OP08-071",
      {
        effect: onOpponentTurn(
          fetchFromDeck("Baron Tamago", 4, "op08-niwatori-fetch"),
        ),
      },
    ],
    [
      "OP08-073",
      {
        effect: onOpponentTurn(
          fetchFromDeck("Count Niwatori", 6, "op08-hiyoko-fetch"),
        ),
      },
    ],
  ],
};
