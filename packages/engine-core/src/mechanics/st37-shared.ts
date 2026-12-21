import type { MechanicCondition } from "../mechanics.js";

export const ALABASTA_LEADER: MechanicCondition = {
  kind: "leader-type-including",
  player: "self",
  text: "Alabasta",
};

export const ONLY_ALABASTA_CHARACTERS: MechanicCondition = {
  kind: "every-character-matches",
  player: "self",
  selector: { zone: "board", type: "Alabasta" },
};
