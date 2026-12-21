import { type MechanicEffect, type MechanicCondition } from "../mechanics.js";

export const BROTHERS = ["Sabo", "Portgas.D.Ace", "Monkey.D.Luffy"] as const;

export const hasLife: MechanicCondition = {
  kind: "zone-count",
  player: "self",
  zone: "life",
  operator: "gte",
  value: 1,
};

export const restBackIntoLife = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: "life", binding: bind },
  bind: `${bind}-back`,
  count: "all",
  effect: {
    kind: "order-to-bottom",
    binding: `${bind}-back`,
    to: { player: "self", zone: "life", position: "bottom" },
  },
});

export const readLifeAndBankOne = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "look-at", player: "self", count: "all", bind, zone: "life" },
    {
      kind: "choose",
      selector: { player: "self", zone: "life", binding: bind },
      bind: `${bind}-deck`,
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: `${bind}-deck`,
        to: { player: "self", zone: "deck", position: "top" },
      },
    },
    restBackIntoLife(bind),
  ],
});

export const revealLifeAndPlayBrother = (
  name: string,
  bind: string,
  sourceBinding: string,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "sequence",
    effects: [
      {
        kind: "move",
        binding: sourceBinding,
        to: { player: "owner", zone: "trash" },
      },
      { kind: "look-at", player: "self", count: 1, bind, zone: "life" },
      { kind: "reveal", binding: bind },
      {
        kind: "if",
        condition: {
          kind: "selector-count",
          player: "self",
          selector: {
            zone: "life",
            binding: bind,
            name,
            minCost: 5,
            maxCost: 5,
          },
          operator: "gte",
          value: 1,
        },
        then: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "play", binding: bind },
              {
                kind: "choose",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: `${bind}-buff`,
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: `${bind}-buff`,
                  amount: 2_000,
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
  },
});

export const digForABrother = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "look-at", player: "self", count: 5, bind },
    {
      kind: "choose",
      selector: {
        player: "self",
        zone: "deck",
        binding: bind,
        maxCost: 5,
        anyOf: BROTHERS.map((name) => ({ name })),
      },
      bind: `${bind}-add`,
      min: 0,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          { kind: "reveal", binding: `${bind}-add` },
          {
            kind: "move",
            binding: `${bind}-add`,
            to: { player: "self", zone: "hand" },
          },
        ],
      },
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
});

export const trashLifeFor = (
  bind: string,
  payoff: MechanicEffect,
): MechanicEffect => ({
  kind: "if",
  condition: hasLife,
  then: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", zone: "life", position: "edge" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "move",
            binding: bind,
            to: { player: "self", zone: "trash" },
          },
          payoff,
        ],
      },
    },
  },
});

export const swapTopOfLife = (bind: string): MechanicEffect => ({
  kind: "if",
  condition: hasLife,
  then: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", zone: "life", position: "edge" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "move",
            binding: bind,
            to: { player: "self", zone: "hand" },
          },
          {
            kind: "choose",
            selector: { player: "self", zone: "hand" },
            bind: `${bind}-bank`,
            min: 0,
            max: 1,
            effect: {
              kind: "move",
              binding: `${bind}-bank`,
              to: { player: "self", zone: "life", position: "top" },
            },
          },
        ],
      },
    },
  },
});
