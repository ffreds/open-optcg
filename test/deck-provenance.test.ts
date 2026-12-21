import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { printedText, cardBlockIcons } from "@one-piece-sim/cards";
import {
  COMMUNITY_DECK_IDS,
  FORMAT_DECK_IDS,
  SECONDARY_SOURCE_ONLY,
  communityDeckCardRows,
  deckCardRows,
  deckFormatReport,
  formatDeckCardRows,
  recommendedDeckFor,
  requireSupportedDeck,
  SELECTABLE_DECK_IDS,
  validateDeckCardRows,
  type DeckCardRow,
} from "@one-piece-sim/decks";

const sha256 = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

describe("deck provenance rows", () => {
  it("covers every ST31-ST36 manifest identity", () => {
    expect(formatDeckCardRows).toHaveLength(90);
    expect(new Set(formatDeckCardRows.map((row) => row.deckId))).toEqual(
      new Set(FORMAT_DECK_IDS),
    );
  });

  it("covers every identity of the twenty-one community meta decks", () => {
    expect(communityDeckCardRows).toHaveLength(1572);
    expect(new Set(communityDeckCardRows.map((row) => row.deckId))).toEqual(
      new Set(COMMUNITY_DECK_IDS),
    );
  });

  it("holds every shipped deck to a 50-card list and a matched source", () => {
    expect(validateDeckCardRows()).toEqual([]);
  });

  it("builds a legal 50-card manifest behind every row's deck", () => {
    for (const deckId of new Set(deckCardRows.map((row) => row.deckId))) {
      expect(
        Object.values(requireSupportedDeck(deckId).cards).reduce(
          (total, quantity) => total + quantity,
          0,
        ),
        deckId,
      ).toBe(50);
    }
  });

  it("rejects a short deck, a bad hash and an unmatched source", () => {
    const row: DeckCardRow = {
      deckId: "(Red) Monkey.D.Luffy - Starter Deck 31",
      cardNumber: "ST21-001",
      role: "leader",
      quantity: 1,
      officialTextHash: "a".repeat(64),
      sourceMatch: true,
      format: "standard",
      blocks: ["3"],
    };
    expect(validateDeckCardRows([row])).toContain(
      "(Red) Monkey.D.Luffy - Starter Deck 31: expected 50 cards, got 0",
    );
    expect(validateDeckCardRows([{ ...row, officialTextHash: "" }])).toContain(
      "(Red) Monkey.D.Luffy - Starter Deck 31:ST21-001: missing or invalid official text hash",
    );
    expect(validateDeckCardRows([{ ...row, sourceMatch: false }])).toContain(
      "(Red) Monkey.D.Luffy - Starter Deck 31:ST21-001: official source text is not matched",
    );
  });

  it("rejects a rotated-out printing only in the format that rotates", () => {
    const row: DeckCardRow = {
      deckId: "(Red) Monkey.D.Luffy - Starter Deck 31",
      cardNumber: "ST21-001",
      role: "leader",
      quantity: 1,
      officialTextHash: "a".repeat(64),
      sourceMatch: true,
      format: "standard",
      blocks: ["1"],
    };
    expect(validateDeckCardRows([row])).toContain(
      "(Red) Monkey.D.Luffy - Starter Deck 31:ST21-001: block 1 rotated out of Standard on 2026-04-01 (en floor is block 2)",
    );
    expect(validateDeckCardRows([{ ...row, blocks: ["1", "4"] }])).toEqual([
      "(Red) Monkey.D.Luffy - Starter Deck 31: expected 50 cards, got 0",
    ]);
    expect(validateDeckCardRows([{ ...row, format: "extra" }])).toEqual([
      "(Red) Monkey.D.Luffy - Starter Deck 31: expected 50 cards, got 0",
    ]);
  });

  it("declares a format for every shipped deck and holds it to that format", () => {
    const reports = deckFormatReport();
    expect(reports).toHaveLength(107);
    for (const report of reports) {
      expect(report.illegal, report.deckId).toEqual([]);
      expect(report.blocks.length, report.deckId).toBeGreaterThan(0);
    }
    expect(reports.filter((report) => report.format === "extra")).toEqual([]);
  });

  it("would fail a deck that named a rotated-out printing", () => {
    const row = deckCardRows.find(
      (candidate) =>
        candidate.deckId === "(Green) Roronoa Zoro - OP17 Post-Ban List",
    )!;
    const rotated: DeckCardRow = {
      ...row,
      cardNumber: "OP01-025",
      blocks: cardBlockIcons("OP01-025"),
    };
    expect(
      deckFormatReport([rotated]).flatMap((report) =>
        report.illegal.map((card) => card.cardNumber),
      ),
    ).toEqual(["OP01-025"]);
  });

  it("keeps each hand-authored card's officialTextHash in step with its own effect/trigger text", () => {
    for (const row of communityDeckCardRows) {
      const text = printedText(row.cardNumber);
      if (!text) continue;
      expect(row.officialTextHash, row.cardNumber).toBe(
        sha256({ effect: text.effect, trigger: text.trigger }),
      );
    }
  });

  it("exempts only the identities Bandai has genuinely not published", () => {
    for (const cardNumber of SECONDARY_SOURCE_ONLY) {
      const rows = deckCardRows.filter((row) => row.cardNumber === cardNumber);
      expect(rows.length, cardNumber).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.sourceMatch, cardNumber).toBe(false);
      }
    }
  });
});

describe("recommended lists", () => {
  it("marks at most one shipped list per Leader", () => {
    const marked = new Map<string, string[]>();
    for (const deckId of SELECTABLE_DECK_IDS) {
      const manifest = requireSupportedDeck(deckId);
      if (!manifest.recommended) continue;
      marked.set(manifest.leader, [
        ...(marked.get(manifest.leader) ?? []),
        deckId,
      ]);
    }
    for (const [leader, deckIds] of marked) {
      expect(deckIds, leader).toHaveLength(1);
    }
  });

  it("offers the tuned Hancock list over Bandai's feature deck", () => {
    expect(recommendedDeckFor("OP14-041")).toBe(
      "(Blue/Yellow) Boa Hancock - 25th Place ChinoizeCup #105",
    );
    expect(
      requireSupportedDeck("(Blue/Yellow) Boa Hancock - Official Feature Deck")
        .recommended,
    ).toBeUndefined();
  });

  it("falls back to a Leader's only list, and to none when unmarked lists share one", () => {
    expect(recommendedDeckFor("OP12-040")).toBeUndefined();
    expect(recommendedDeckFor("OP14-079")).toBe(
      "(Black) Crocodile - Official Feature Deck",
    );
  });
});
