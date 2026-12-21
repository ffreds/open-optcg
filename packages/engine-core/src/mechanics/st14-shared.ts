import {
  type CardSelector,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

export const ownBodyAtCost = (minimum: number): MechanicCondition => ({
  kind: "selector-count",
  player: "self",
  selector: { zone: "board", category: "character", minCost: minimum },
  operator: "gte",
  value: 1,
});

export const blackStrawHat: CardSelector = {
  player: "self",
  zone: "board",
  category: "character",
  color: "Black",
  type: "Straw Hat Crew",
};

export const raiseStrawHatCost = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: blackStrawHat,
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-cost",
    binding: bind,
    amount: 2,
    expiresAfterTurns: 1,
  },
});

export const robinCostDrop: MechanicProgram = {
  effect: {
    kind: "if",
    condition: ownBodyAtCost(8),
    then: {
      kind: "choose",
      selector: { player: "opponent", zone: "board", category: "character" },
      bind: "st14-robin-drop",
      min: 0,
      max: 1,
      effect: {
        kind: "modify-cost",
        binding: "st14-robin-drop",
        amount: -5,
        expiresAfterTurns: 0,
      },
    },
  },
};
