import {
  FirstLegalAgent,
  RegistryRulesAgent,
  SeededRandomAgent,
  type Agent,
} from "@one-piece-sim/agents/local";
import { requireSupportedDeck, type FormatDeckId } from "@one-piece-sim/decks";

export type { FormatDeckId };
export type ControllerKind = "human" | "rules" | "first" | "random";

export function createRulesAgent(deckId: string): Agent {
  return new RegistryRulesAgent(requireSupportedDeck(deckId).leader);
}

export function createAgent(
  kind: Exclude<ControllerKind, "human">,
  deckId: FormatDeckId,
  seed: string,
): Agent {
  switch (kind) {
    case "rules":
      return createRulesAgent(deckId);
    case "first":
      return new FirstLegalAgent();
    case "random":
      return new SeededRandomAgent(seed);
  }
}
