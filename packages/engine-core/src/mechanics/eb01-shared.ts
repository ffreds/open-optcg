import { type MechanicCondition, type MechanicEffect } from "../mechanics.js";

export const baroqueWorksLeader: MechanicCondition = {
  kind: "leader-type-including",
  player: "self",
  text: "Baroque Works",
};

export const waterSevenLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Water Seven",
};

export const impelDownLeader: MechanicCondition = {
  kind: "leader-has-type",
  player: "self",
  type: "Impel Down",
};

export const addActiveDon = (count: number): MechanicEffect => ({
  kind: "add-don",
  player: "self",
  count,
  rested: false,
});

export { koCostAtMost } from "./shared.js";

export const debuffOpponentCharacter = (
  amount: number,
  bind: string,
): MechanicEffect => ({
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
