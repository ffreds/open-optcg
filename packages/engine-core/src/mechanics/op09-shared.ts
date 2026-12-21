import { type MechanicCondition } from "../mechanics.js";

// Do not replace with rested-cards, which also counts Leader, Stage, and rested DON!!.
export const restedCharacters = (value: number): MechanicCondition => ({
  kind: "selector-count",
  player: "self",
  selector: { zone: "board", category: "character", rested: true },
  operator: "gte",
  value,
});

export const twoRestedCharacters = restedCharacters(2);
export const threeRestedCharacters = restedCharacters(3);
