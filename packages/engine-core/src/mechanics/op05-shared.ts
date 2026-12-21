import {
  SOURCE_BINDING,
  type CardSelector,
  type MechanicCondition,
  type MechanicEffect,
} from "../mechanics.js";

export const revolutionaryArmyLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Revolutionary Army",
};

export const sourceAtLeast7000: MechanicCondition = {
  kind: "source-current-power",
  operator: "gte",
  value: 7_000,
};

export const sourceHasDon: MechanicCondition = {
  kind: "source-attached-don",
  operator: "gte",
  value: 1,
};

export const eightFieldDon: MechanicCondition = {
  kind: "field-don",
  player: "self",
  operator: "gte",
  value: 8,
};

export const donBehindStrict: MechanicCondition = {
  kind: "field-don-versus",
  player: "self",
  operator: "lt",
};

export const multicoloredLeader: MechanicCondition = {
  kind: "leader-multicolored",
  player: "self",
};

export const debuffLeaderOrCharacter = (
  amount: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "opponent", zone: "board", includeLeader: true },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount: -amount,
    expiresAfterTurns: 0,
  },
});

export { koPowerAtMost, koRestedCostAtMost } from "./shared.js";

export const koCostAtMostOpponentLife = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCostFromZoneCount: { player: "opponent", zone: "life" },
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: bind },
});

export const bounceEitherCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "either", zone: "board", category: "character", maxCost },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "owner", zone: "hand" },
  },
});

export const revolutionaryArmyBody: Omit<CardSelector, "player" | "zone"> = {
  category: "character",
  type: "Revolutionary Army",
  maxPower: 5_000,
};

// Outermost if reverses printed order intentionally so triggerProgramCanAct does not offer the Trigger under a mono-color Leader.
export const trashToPlaySelfBehindMulticolor = (
  bind: string,
): MechanicEffect => ({
  kind: "if",
  condition: multicoloredLeader,
  then: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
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
          { kind: "play", binding: SOURCE_BINDING },
        ],
      },
    },
  },
});

export const opponentCharacterToLife = (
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
    kind: "choice",
    branches: [
      {
        id: "life-top",
        label: "Place it at the top of their Life cards face-up",
        effect: {
          kind: "move",
          binding: bind,
          to: { player: "owner", zone: "life", position: "top" },
          faceUp: true,
        },
      },
      {
        id: "life-bottom",
        label: "Place it at the bottom of their Life cards face-up",
        effect: {
          kind: "move",
          binding: bind,
          to: { player: "owner", zone: "life", position: "bottom" },
          faceUp: true,
        },
      },
    ],
  },
});

export const restAndBuryTwoFromTrash = (
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "zone-count",
    player: "self",
    zone: "trash",
    operator: "gte",
    value: 2,
  },
  then: {
    kind: "sequence",
    effects: [
      { kind: "rest", binding: SOURCE_BINDING },
      {
        kind: "choose",
        selector: { player: "self", zone: "trash" },
        bind,
        min: 2,
        max: 2,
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
    ],
  },
});

export const blackCharacterFromTrash = (
  minCost: number,
  maxCost: number,
  bind: string,
  excludeName?: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: "trash",
    category: "character",
    color: "Black",
    minCost,
    maxCost,
    ...(excludeName ? { excludeName } : {}),
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "move", binding: bind, to: { player: "self", zone: "hand" } },
});
