import { describe, expect, it } from "vitest";
import {
  deckBuildsFor,
  deckDisplayName,
  deckManifests,
  findDeckManifest,
  recommendedDeckFor,
  SELECTABLE_DECK_IDS,
} from "@one-piece-sim/decks";
import {
  deckGroups,
  pickerDeckLabel,
  deckPickerDialog,
  leaderTitle,
} from "../packages/web/src/deck-select.js";
import { escapeHtml } from "../packages/web/src/card-text.js";
import type { SavedDeck } from "../packages/web/src/deck-labels.js";

const LUFFY_ST31 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const KID_ST36 = "(Yellow) Eustass Kid - Starter Deck 36";

const savedDecks: Record<string, SavedDeck> = {
  "CUSTOM-1": { name: "MyST31", deck: deckManifests[LUFFY_ST31]! },
};

const leaders = [
  ...new Set(SELECTABLE_DECK_IDS.map((id) => deckManifests[id]!.leader)),
];

const leaderTiles = (html: string): string[] =>
  [...html.matchAll(/data-pick-deck="p1"[^>]*data-leader="([^"]+)"/g)].map(
    (match) => match[1]!,
  );

describe("deck labels", () => {
  it("names a shipped deck by its Leader and colours", () => {
    expect(pickerDeckLabel({}, LUFFY_ST31)).toBe("Monkey.D.Luffy (Red)");
    for (const deckId of SELECTABLE_DECK_IDS) {
      expect(pickerDeckLabel({}, deckId)).toBe(deckDisplayName(deckId));
    }
  });

  it("names a build by its Leader alone", () => {
    const build = deckBuildsFor("OP18-079")[0]!;
    expect(pickerDeckLabel({}, build.id)).toBe(leaderTitle("OP18-079"));
  });

  it("names a Leader by its printed name, nickname and all", () => {
    expect(pickerDeckLabel({}, KID_ST36)).toBe('Eustass"Captain"Kid (Yellow)');
  });

  it("still names the Leader for a deck whose own name does not", () => {
    expect(pickerDeckLabel(savedDecks, "CUSTOM-1")).toBe(
      "MyST31 · Monkey.D.Luffy",
    );
  });

  it("labels a deck it cannot resolve by its id alone", () => {
    expect(pickerDeckLabel({}, "CUSTOM-gone")).toBe("CUSTOM-gone");
  });
});

describe("the picker's two sections", () => {
  it("puts the builder slot and the player's decks above the Leaders", () => {
    const html = deckPickerDialog(savedDecks, "p1", "Your deck", LUFFY_ST31);
    const leadersAt = html.indexOf("<h3>Leaders</h3>");
    expect(html.indexOf("<h3>Your decks</h3>")).toBeLessThan(
      html.indexOf("deck-tile-builder"),
    );
    expect(html.indexOf('data-deck-id="CUSTOM-1"')).toBeLessThan(leadersAt);
    expect(html).not.toContain('role="tab"');
  });

  it("shows every Leader once, whatever shelf its lists came from", () => {
    const html = deckPickerDialog({}, "p1", "Your deck", LUFFY_ST31);
    const tiles = leaderTiles(html);
    expect(new Set(tiles).size).toBe(tiles.length);
    expect([...tiles].sort()).toEqual([...leaders].sort());
  });

  it("deals each Leader's first build from its tile", () => {
    const [, group] = deckGroups([], null);
    for (const deckId of group!.deckIds) {
      expect(findDeckManifest(deckId)).toBeDefined();
    }
    const luffy = deckManifests[LUFFY_ST31]!.leader;
    expect(group!.deckIds).toContain(recommendedDeckFor(luffy));
    expect(group!.deckIds).not.toContain(LUFFY_ST31);
  });

  it("orders the Leaders by their first build's model win rate", () => {
    const [, plain] = deckGroups([], null);
    const last = plain!.deckIds.at(-1)!;
    const [, ranked] = deckGroups([], {
      model: "test",
      decks: {},
      builds: { [last]: { winRate: 0.7, games: 100 } },
    });
    expect(ranked!.deckIds[0]).toBe(last);
    expect(ranked!.deckIds.slice(1)).toEqual(plain!.deckIds.slice(0, -1));
  });

  it("marks the Leader the seat plays, whichever of its lists that is", () => {
    const build = deckBuildsFor("OP18-079")[0]!;
    const html = deckPickerDialog({}, "p1", "Your deck", build.id);
    expect(html).toMatch(
      /class="deck-tile picked"[^>]*data-leader="OP18-079" aria-pressed="true"/,
    );
  });

  it("gives every Leader the builds icon and no editor gear", () => {
    const html = deckPickerDialog(savedDecks, "p1", "Your deck", LUFFY_ST31);
    for (const leader of leaders) {
      expect(html).toContain(
        `data-builds-deck="p1" data-leader="${escapeHtml(leader)}"`,
      );
    }
    expect(html.match(/deck-tile-edit/g)).toHaveLength(1);
    expect(html).toContain('data-edit-deck="p1" data-deck-id="CUSTOM-1"');
    expect(html).toContain('data-delete-deck="CUSTOM-1"');
    expect(html).not.toContain(`data-delete-deck="${LUFFY_ST31}"`);
  });

  it("filters on the Leader's colour and number as well as the label", () => {
    const html = deckPickerDialog(savedDecks, "p1", "Your deck", LUFFY_ST31);
    const at = html.indexOf('data-deck-filter="myst31');
    expect(at).toBeGreaterThan(-1);
    const text = html.slice(at, html.indexOf('">', at));
    expect(text).toContain("red");
    expect(text).toContain(deckManifests[LUFFY_ST31]!.leader.toLowerCase());
    expect(html.match(/data-deck-filter-input/g)).toHaveLength(1);
  });
});
