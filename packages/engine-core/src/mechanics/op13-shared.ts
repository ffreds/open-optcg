import { type MechanicCondition, type MechanicEffect } from "../mechanics.js";

export const anyGivenDon: MechanicCondition = {
  kind: "given-don",
  player: "self",
  operator: "gte",
  value: 1,
};

export const filmOrStrawHatLeader: MechanicCondition = {
  kind: "any-of",
  conditions: [
    { kind: "leader-has-type", player: "self", type: "FILM" },
    { kind: "leader-has-type", player: "self", type: "Straw Hat Crew" },
  ],
};

export const trashAtLeast = (count: number): MechanicCondition => ({
  kind: "zone-count",
  player: "self",
  zone: "trash",
  operator: "gte",
  value: count,
});

export const setDonActive = (count: number): MechanicEffect => ({
  kind: "activate-don",
  player: "self",
  count,
});

export const opponentLifeToTheirHand = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "opponent", zone: "life", position: "top" },
  bind,
  count: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "owner", zone: "hand" },
  },
});

export { addDonRested as addRestedDon } from "./shared.js";
