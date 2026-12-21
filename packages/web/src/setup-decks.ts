import type { PlayerId } from "@one-piece-sim/protocol";
import type { StorageLike } from "./match-resume.js";

export const SETUP_DECKS_KEY = "open-optcg.setup-decks";

export function rememberedSetupDecks(
  storage: Pick<StorageLike, "getItem">,
  defaults: Record<PlayerId, string>,
  exists: (deckId: string) => boolean,
): Record<PlayerId, string> {
  const decks = { ...defaults };
  try {
    const raw = storage.getItem(SETUP_DECKS_KEY);
    if (!raw) return decks;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return decks;
    for (const seat of ["p1", "p2"] as const) {
      const id = (parsed as Record<string, unknown>)[seat];
      if (typeof id === "string" && exists(id)) decks[seat] = id;
    }
  } catch {
    // Storage unreadable or blocked.
  }
  return decks;
}

export function rememberSetupDecks(
  storage: Pick<StorageLike, "setItem">,
  decks: Record<PlayerId, string>,
): void {
  try {
    storage.setItem(
      SETUP_DECKS_KEY,
      JSON.stringify({ p1: decks.p1, p2: decks.p2 }),
    );
  } catch {
    // Storage full or blocked.
  }
}
