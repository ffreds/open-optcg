import { donMinus } from "./shared.js";
import {
  type CardSelector,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

export const restLock = (
  maxCost: number,
  bind: string,
  max = 1,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    rested: true,
    maxCost,
  },
  bind,
  min: 0,
  max,
  effect: {
    kind: "restrict",
    binding: bind,
    restriction: "cannot-refresh",
    expiresAfterTurns: 1,
  },
});

export {
  addDonActive as rampActive,
  addDonRested as rampRested,
} from "./shared.js";

export const whitebeardLeader: MechanicCondition = {
  kind: "leader-type-including",
  player: "self",
  text: "Whitebeard Pirates",
};

// Payoff must stay nested inside choose: if min cannot be filled, choose skips silently, so sequence would grant it unpaid.
export const revealTwoWhitebeard = (
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "hand",
      typeIncluding: "Whitebeard Pirates",
    },
    bind,
    min: 2,
    max: 2,
    effect: {
      kind: "sequence",
      effects: [{ kind: "reveal", binding: bind }, effect],
    },
  },
});

export { koCostAtMost } from "./shared.js";

export const costDebuff = (amount: number, bind: string): MechanicEffect => ({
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
});

export const powerDebuff = (amount: number, bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "opponent", zone: "board", category: "character" },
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

export const playFromHand = (
  selector: Omit<CardSelector, "player" | "zone">,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: { ...selector, player: "self", zone: "hand" },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "play", binding: bind },
});

export const deckTopToLife = (bind: string): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "select",
    selector: { player: "self", zone: "deck", position: "top" },
    bind,
    count: 1,
    effect: {
      kind: "move",
      binding: bind,
      to: { player: "self", zone: "life", position: "top" },
    },
  },
});

export const chopperDig: MechanicProgram = {
  effect: {
    kind: "if",
    condition: { kind: "turn-player", player: "self" },
    then: {
      kind: "sequence",
      effects: [
        { kind: "look-at", player: "self", count: 5, bind: "op08-chopper-dig" },
        {
          kind: "choose",
          selector: {
            player: "self",
            zone: "deck",
            binding: "op08-chopper-dig",
            category: "character",
            type: "Animal",
            maxPower: 4_000,
          },
          bind: "op08-chopper-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op08-chopper-play", rested: true },
        },
        {
          kind: "select",
          selector: {
            player: "self",
            zone: "deck",
            binding: "op08-chopper-dig",
          },
          bind: "op08-chopper-rest",
          count: "all",
          effect: {
            kind: "order-to-bottom",
            binding: "op08-chopper-rest",
            to: { player: "self", zone: "deck", position: "bottom" },
          },
        },
      ],
    },
  },
};

export const snakeAttackLock: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      maxCost: 6,
      excludeName: "Monkey.D.Luffy",
    },
    bind: "op08-snake-lock",
    min: 0,
    max: 1,
    effect: {
      kind: "restrict",
      binding: "op08-snake-lock",
      restriction: "cannot-attack",
      expiresAfterTurns: 1,
    },
  },
};

export const donMinusOne = (effect: MechanicEffect): MechanicEffect =>
  donMinus(1, effect);
