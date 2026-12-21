import {
  type BattleTargetFilter,
  type CardSelector,
  type MechanicEffect,
} from "../mechanics.js";

// Payoff must nest inside choose: choose skips when candidates < min, so sequencing would grant payoff for free.
export const revealFromHand = (
  match: Omit<CardSelector, "player" | "zone">,
  count: number,
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "choose",
  selector: { ...match, player: "self", zone: "hand" },
  bind,
  min: count,
  max: count,
  effect: {
    kind: "sequence",
    effects: [{ kind: "reveal", binding: bind }, effect],
  },
});

export const playCharacterFromHand = (
  match: Omit<CardSelector, "player" | "zone" | "category">,
  bind: string,
  rested = false,
): MechanicEffect => ({
  kind: "choose",
  selector: { ...match, player: "self", zone: "hand", category: "character" },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "play", binding: bind, ...(rested ? { rested } : {}) },
});

export const fishManOrMerfolkLeader: BattleTargetFilter = {
  isLeader: true,
  anyOfTypes: ["Fish-Man", "Merfolk"],
};

export const anyCharacterPower = (
  bind: string,
  amount: number,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "either", zone: "board", category: "character" },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: bind,
    amount,
    expiresAfterTurns: 0,
  },
});

export const shirahoshiLeaderActive = {
  zone: [],
  includeLeader: true,
  name: "Shirahoshi",
  rested: false,
} as const satisfies Omit<CardSelector, "player">;

export const deckTopToLife = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "deck", position: "top" },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "self", zone: "life", position: "top" },
  },
});
