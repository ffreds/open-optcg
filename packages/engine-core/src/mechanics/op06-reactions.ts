import type { ReactionRule } from "../reaction-rules.js";
import { zeffMill } from "./reaction-shared.js";

export const op06ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP06-042",
    controller: "leader",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
  {
    cardNumber: "OP06-076",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCost: 2,
        },
        bind: "op06-kamazo",
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: "op06-kamazo" },
      },
    },
  },
  {
    cardNumber: "OP06-044",
    controller: "board",
    signal: { kind: "event-activated", activatedBy: "opponent" },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "choose",
        selector: { player: "opponent", zone: "hand" },
        bind: "op06-gion",
        chooser: "opponent",
        min: 1,
        max: 1,
        effect: {
          kind: "order-to-bottom",
          binding: "op06-gion",
          to: { player: "owner", zone: "deck", position: "bottom" },
        },
      },
    },
  },
  {
    cardNumber: "OP06-048",
    controller: "board",
    signal: { kind: "blocker-activated", activatedBy: "opponent" },
    ownTurn: true,
    oncePerTurn: false,
    program: { effect: zeffMill },
  },
  {
    cardNumber: "OP06-048",
    controller: "board",
    signal: { kind: "event-activated", activatedBy: "opponent" },
    ownTurn: true,
    oncePerTurn: false,
    program: { effect: zeffMill },
  },
];
