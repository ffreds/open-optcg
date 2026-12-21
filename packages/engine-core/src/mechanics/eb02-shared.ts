import type { MechanicCondition, MechanicProgram } from "../mechanics.js";
import { lookAndAdd } from "./shared.js";

export const musicSearch: MechanicProgram = lookAndAdd(4, "eb02-music", {
  minCost: 4,
});

export const donParity: MechanicCondition = {
  kind: "field-don-versus",
  player: "self",
  operator: "lte",
};

export const strawHatLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Straw Hat Crew",
};
