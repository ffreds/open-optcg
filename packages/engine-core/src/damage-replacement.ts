import type { PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, GameState } from "./model.js";
import { effectsNegated } from "./static-abilities.js";

export interface DamageReplacementProgram {
  cost: "trash-self";
}

let registry: ReadonlyMap<string, DamageReplacementProgram> = new Map();

export function registerDamageReplacements(
  programs: ReadonlyMap<string, DamageReplacementProgram>,
): void {
  registry = programs;
}

export function damageReplacementProtectors(
  state: GameState,
  playerId: PlayerId,
): BoardCard[] {
  return state.players[playerId].board.filter(
    (card) =>
      registry.has(card.cardNumber) && !effectsNegated(state, card.instanceId),
  );
}

export const damageReplacementOption = (instanceId: string): string =>
  `replace:${instanceId}`;

export function damageReplacementCards(): ReadonlySet<string> {
  return new Set(registry.keys());
}
