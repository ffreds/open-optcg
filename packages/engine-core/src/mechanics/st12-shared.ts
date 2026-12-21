import { type MechanicEffect } from "../mechanics.js";
import { revealTopThen } from "./shared.js";

export const revealAndPlayCostTwo = (
  bind: string,
  rested = false,
): MechanicEffect =>
  revealTopThen(bind, {
    kind: "choose",
    selector: {
      player: "self",
      zone: "deck",
      binding: bind,
      category: "character",
      minCost: 2,
      maxCost: 2,
    },
    bind: `${bind}-play`,
    min: 0,
    max: 1,
    effect: {
      kind: "play",
      binding: `${bind}-play`,
      ...(rested ? { rested } : {}),
    },
  });
