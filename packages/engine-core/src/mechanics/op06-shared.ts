import {
  SOURCE_BINDING,
  type CardSelector,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import type { ActivateMainProgram } from "./types.js";
import { lookAndAdd } from "./shared.js";

export const filmLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "FILM",
};

export const filmCard: Omit<CardSelector, "player" | "zone"> = {
  type: "FILM",
};

export const newFishManLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "New Fish-Man Pirates",
};

export const thrillerBarkLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Thriller Bark Pirates",
};

export const germaLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "GERMA 66",
};

export const lifeTopToHand: MechanicEffect = {
  kind: "select",
  selector: { player: "self", zone: "life", position: "top" },
  bind: "op06-life-tail",
  count: 1,
  effect: {
    kind: "move",
    binding: "op06-life-tail",
    to: { player: "self", zone: "hand" },
  },
};

export const lookAndPlay = (
  count: number,
  bind: string,
  match: Omit<CardSelector, "player" | "zone" | "binding">,
  rested = false,
): MechanicProgram => ({
  effect: {
    kind: "sequence",
    effects: [
      { kind: "look-at", player: "self", count, bind },
      {
        kind: "choose",
        selector: { ...match, player: "self", zone: "deck", binding: bind },
        bind: `${bind}-play`,
        min: 0,
        max: 1,
        effect: { kind: "play", binding: `${bind}-play`, rested },
      },
      {
        kind: "select",
        selector: { player: "self", zone: "deck", binding: bind },
        bind: `${bind}-rest`,
        count: "all",
        effect: {
          kind: "order-to-bottom",
          binding: `${bind}-rest`,
          to: { player: "self", zone: "deck", position: "bottom" },
        },
      },
    ],
  },
});

// Nest payoff in choose.then: an unfillable choose skips without aborting a sequence, which would grant the payoff unpaid.
export const payWithStage = (
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "choose",
    selector: { player: "either", zone: "stage", maxCost: 1 },
    bind,
    min: 1,
    max: 1,
    effect: {
      kind: "sequence",
      effects: [
        {
          kind: "move",
          binding: bind,
          to: { player: "owner", zone: "deck", position: "bottom" },
        },
        effect,
      ],
    },
  },
});

export const playSelfWhenOpponentBehind: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "zone-count",
      player: "opponent",
      zone: "life",
      operator: "lte",
      value: 3,
    },
    then: { kind: "play", binding: SOURCE_BINDING },
  },
};

export const playSelfWhenBehind: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "zone-count",
      player: "self",
      zone: "life",
      operator: "lte",
      value: 2,
    },
    then: { kind: "play", binding: SOURCE_BINDING },
  },
};

export const germaSwapUp = (
  name: string,
  cost: number,
  bind: string,
): ActivateMainProgram => ({
  oncePerTurn: false,
  requires: { fieldDon: 1 },
  program: {
    effect: {
      kind: "if",
      condition: {
        kind: "field-don",
        player: "self",
        operator: "gte",
        value: 1,
      },
      then: {
        kind: "optional",
        effect: {
          kind: "sequence",
          effects: [
            { kind: "return-don", player: "self", count: 1 },
            {
              kind: "move",
              binding: SOURCE_BINDING,
              to: { player: "self", zone: "trash" },
            },
            {
              kind: "if",
              condition: germaLeader,
              then: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: ["hand", "trash"],
                  name,
                  minCost: cost,
                  maxCost: cost,
                },
                bind,
                min: 0,
                max: 1,
                effect: { kind: "play", binding: bind },
              },
            },
          ],
        },
      },
    },
  },
});

export { koPowerAtMost, koRestedCostAtMost } from "./shared.js";

export const buryOpponentCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "owner", zone: "deck", position: "bottom" },
  },
});

export const trashFromHand = (count: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "hand" },
  bind,
  min: count,
  max: count,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "self", zone: "trash" },
  },
});

export const filmSearch: MechanicProgram = lookAndAdd(3, "op06-film-look", {
  type: "FILM",
});
