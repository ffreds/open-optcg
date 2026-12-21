import {
  SOURCE_BINDING,
  type CardSelector,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

export const donBehind: MechanicCondition = {
  kind: "field-don-versus",
  player: "self",
  operator: "lte",
};

export const foxyLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Foxy Pirates",
};

export const warlordLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "The Seven Warlords of the Sea",
};

export const twoKujaBodies: MechanicCondition = {
  kind: "selector-count",
  player: "self",
  selector: {
    zone: "board",
    category: "character",
    anyOf: [{ type: "Amazon Lily" }, { type: "Kuja Pirates" }],
  },
  operator: "gte",
  value: 2,
};

export const kujaCard: Omit<CardSelector, "player" | "zone"> = {
  anyOf: [{ type: "Amazon Lily" }, { type: "Kuja Pirates" }],
};

export const lifeAtMost = (value: number): MechanicCondition => ({
  kind: "zone-count",
  player: "self",
  zone: "life",
  operator: "lte",
  value,
});

export const trashAtLeastTen: MechanicCondition = {
  kind: "zone-count",
  player: "self",
  zone: "trash",
  operator: "gte",
  value: 10,
};

export const bounceCostAtMost = (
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
    to: { player: "owner", zone: "hand" },
  },
});

export const buryCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "either",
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

export const restCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

export const buffOwnCardForTurn = (
  amount: number,
  bind: string,
  expiresAfterTurns = 0,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "board", includeLeader: true },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount,
    expiresAfterTurns,
  },
});

// Nest effect inside choose: a choose whose zone cannot meet min is skipped instead of aborting.
export const payFromTrash = (
  count: number,
  bind: string,
  effect: MechanicEffect,
  match: Omit<CardSelector, "player" | "zone"> = {},
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "choose",
    selector: { ...match, player: "self", zone: "trash" },
    bind,
    min: count,
    max: count,
    effect: {
      kind: "sequence",
      effects: [
        {
          kind: "order-to-bottom",
          binding: bind,
          to: { player: "self", zone: "deck", position: "bottom" },
        },
        effect,
      ],
    },
  },
});

export const cpCard: Omit<CardSelector, "player" | "zone"> = {
  typeIncluding: "CP",
};

export const millTwoThenCostDebuff = (
  amount: number,
  bind: string,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "trash-top", player: "self", count: 2 },
    {
      kind: "choose",
      selector: { player: "opponent", zone: "board", category: "character" },
      bind,
      min: 0,
      max: 1,
      effect: {
        kind: "modify-cost",
        binding: bind,
        amount: -amount,
        expiresAfterTurns: 0,
      },
    },
  ],
});

export { addDonActive, addDonRested } from "./shared.js";

export const playSelfBehindVegapunk: MechanicEffect = {
  kind: "if",
  condition: { kind: "leader-has-name", player: "self", name: "Vegapunk" },
  then: { kind: "play", binding: SOURCE_BINDING },
};

export const blazeSlice: MechanicProgram = {
  effect: {
    kind: "sequence",
    effects: [
      buffOwnCardForTurn(1_000, "op07-blaze-buff"),
      {
        kind: "if",
        condition: {
          kind: "zone-count",
          player: "opponent",
          zone: "life",
          operator: "lte",
          value: 2,
        },
        then: restCostAtMost(4, "op07-blaze-rest"),
      },
    ],
  },
};
