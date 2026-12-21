import { describe, expect, it } from "vitest";
import { deckManifests, deckShelf, loadDeck } from "@one-piece-sim/decks";

const LIST = "(Blue) Rocks.D.Xebec - TCG Match Making EB05 2026-11-12 #1";

describe("the TCG Match Making EB05 Xebec list", () => {
  it("is a legal 50 under the OP17-039 Leader, shelved under Community", () => {
    expect(loadDeck(LIST)).toHaveLength(50);
    expect(deckManifests[LIST]?.leader).toBe("OP17-039");
    expect(deckShelf(LIST)).toBe("tournament");
  });
});
