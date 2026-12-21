import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";
import {
  catalogMaxCost,
  catalogPoolCategories,
  catalogPoolColors,
  EMPTY_CATALOG_FILTER,
  matchesCatalogFilter,
  type CatalogFilter,
} from "../packages/web/src/catalog.js";
import { cardsForLeader } from "../packages/web/src/deck-editor.js";

const pool = cardsForLeader("ST21-001");

function filter(overrides: Partial<CatalogFilter> = {}): CatalogFilter {
  return { ...EMPTY_CATALOG_FILTER, ...overrides };
}

function hits(overrides: Partial<CatalogFilter>): number {
  const applied = filter(overrides);
  return pool.filter((card) => matchesCatalogFilter(card, applied)).length;
}

describe("catalog filters", () => {
  it("finds a bracketed cost that appears on no card's name", () => {
    expect(hits({ identity: "don!!" })).toBe(0);
    expect(hits({ text: "don!!" })).toBeGreaterThan(15);
  });

  it("reaches clause markers and keywords with no printed text loaded", () => {
    expect(hits({ text: "on play" })).toBeGreaterThan(50);
    expect(hits({ text: "blocker" })).toBeGreaterThan(20);
    expect(hits({ text: "trigger" })).toBeGreaterThan(20);
    expect(hits({ text: "once per turn" })).toBeGreaterThan(10);
  });

  it("keeps identity search to what a card is, not what it does", () => {
    expect(hits({ identity: "luffy" })).toBeGreaterThan(0);
    expect(hits({ text: "luffy" })).toBeGreaterThan(0);
    const both = hits({ identity: "luffy", text: "blocker" });
    expect(both).toBeLessThan(hits({ identity: "luffy" }));
    expect(both).toBeLessThan(hits({ text: "blocker" }));
  });

  it("matches a card number, its colour, its type and its attribute", () => {
    const card = cardRegistry.get("OP04-016")!;
    expect(matchesCatalogFilter(card, filter({ identity: "op04-016" }))).toBe(
      true,
    );
    expect(matchesCatalogFilter(card, filter({ identity: "red" }))).toBe(true);
    const slasher = pool.find((entry) => entry.attribute === "Slash");
    expect(slasher).toBeDefined();
    expect(matchesCatalogFilter(slasher!, filter({ identity: "slash" }))).toBe(
      true,
    );
  });

  it("takes an untouched filter as no filter at all", () => {
    expect(hits({})).toBe(pool.length);
  });

  it("offers the pool's colours, in printed order", () => {
    expect(catalogPoolColors(pool)).toEqual(["Red"]);
    expect(catalogPoolColors(cardsForLeader("EB01-001"))).toEqual([
      "Red",
      "Green",
    ]);
  });

  it("hides a colour only once every colour a card has is hidden", () => {
    const red = pool.find((card) => (card.colors ?? []).includes("Red"))!;
    expect(matchesCatalogFilter(red, filter({ hiddenColors: ["Green"] }))).toBe(
      true,
    );
    expect(matchesCatalogFilter(red, filter({ hiddenColors: ["Red"] }))).toBe(
      false,
    );
    const dual = { ...red, colors: ["Red", "Green"] };
    expect(
      matchesCatalogFilter(dual, filter({ hiddenColors: ["Green"] })),
    ).toBe(true);
    expect(
      matchesCatalogFilter(dual, filter({ hiddenColors: ["Red", "Green"] })),
    ).toBe(false);
    expect(hits({ hiddenColors: ["Red"] })).toBe(0);
  });

  it("hides a card type the same way, and offers the three a pool has", () => {
    expect(catalogPoolCategories(pool)).toEqual([
      "character",
      "event",
      "stage",
    ]);
    const event = pool.find((card) => card.category === "event")!;
    expect(
      matchesCatalogFilter(event, filter({ hiddenCategories: ["stage"] })),
    ).toBe(true);
    expect(
      matchesCatalogFilter(event, filter({ hiddenCategories: ["event"] })),
    ).toBe(false);
    expect(hits({ hiddenCategories: ["event", "stage"] })).toBe(
      pool.filter((card) => card.category === "character").length,
    );
  });

  it("bounds cost inclusively at both ends", () => {
    const max = catalogMaxCost(pool);
    expect(max).toBeGreaterThan(5);
    expect(hits({ minCost: 0, maxCost: max })).toBe(pool.length);
    for (const cost of [0, 1, 4]) {
      expect(hits({ minCost: cost, maxCost: cost })).toBe(
        pool.filter((card) => card.cost === cost).length,
      );
    }
    expect(hits({ maxCost: 3 }) + hits({ minCost: 4 })).toBe(pool.length);
  });
});
