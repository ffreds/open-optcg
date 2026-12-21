import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { op12EventPrograms, koOpponentUpToCost } from "./op12-main.js";
import { revealTwoEvents } from "./op12-shared.js";
import { donMinus } from "./shared.js";

const revolutionaryArmyLeader = {
  kind: "leader-has-type",
  player: "self",
  type: "Revolutionary Army",
} as const;

const deckTopToLife = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: "deck", position: "top" },
  bind,
  count: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "self", zone: "life", position: "top" },
  },
});

const koAndKeep = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    koOpponentUpToCost(1, bind),
    {
      kind: "move",
      binding: SOURCE_BINDING,
      to: { player: "self", zone: "hand" },
    },
  ],
});

export const op12TriggerMechanics: SetMechanics = {
  onKo: [
    [
      "OP12-003",
      revealTwoEvents("op12-crocus-reveal", {
        kind: "choose",
        selector: {
          player: "self",
          zone: "hand",
          category: "character",
          color: "Red",
          maxPower: 3_000,
        },
        bind: "op12-crocus-play",
        min: 0,
        max: 1,
        effect: { kind: "play", binding: "op12-crocus-play" },
      }),
    ],
    [
      "OP12-065",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "trash", category: "event" },
          bind: "op12-ivankov-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op12-ivankov-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP12-089",
      {
        effect: {
          kind: "if",
          condition: revolutionaryArmyLeader,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxBaseCost: 4,
            },
            bind: "op12-hack-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op12-hack-ko" },
          },
        },
      },
    ],
    [
      "OP12-107",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "opponent" },
          then: deckTopToLife("op12-doflamingo-life"),
        },
      },
    ],
    [
      "OP12-119",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "opponent" },
          then: deckTopToLife("op12-kuma-ko-life"),
        },
      },
    ],
  ],
  trigger: [
    ["OP12-058", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP12-075",
      { effect: donMinus(1, { kind: "play", binding: SOURCE_BINDING }) },
    ],
    ["OP12-080", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "OP12-096",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            { kind: "trash-top", player: "self", count: 1 },
          ],
        },
      },
    ],
    ["OP12-097", op12EventPrograms["OP12-097"]!],
    [
      "OP12-101",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Supernovas",
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    ["OP12-104", { effect: koOpponentUpToCost(4, "op12-sentomaru-ko") }],
    ["OP12-109", { effect: koAndKeep("op12-pacifista-ko") }],
    ["OP12-116", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
};

export { koAndKeep };
