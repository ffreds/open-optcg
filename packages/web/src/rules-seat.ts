import {
  findDeckManifest,
  SEALED_LEADER,
  type DeckManifest,
} from "@one-piece-sim/decks";

export function rulesSeatLeader(
  deckId: string,
  manifest?: DeckManifest,
): string | null {
  // Sealed policies register under SEALED_LEADER rather than a manifest lookup, so short-circuit SEALED-* IDs.
  if (deckId.startsWith("SEALED-")) return SEALED_LEADER;
  return (manifest ?? findDeckManifest(deckId))?.leader ?? null;
}
