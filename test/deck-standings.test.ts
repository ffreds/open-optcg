import { describe, expect, it } from "vitest";
import {
  orderByWinRate,
  parseDeckStandings,
  type DeckStandings,
} from "../packages/web/src/deck-standings.js";

const standings = (rates: Record<string, number>): DeckStandings => ({
  model: "model-test",
  decks: Object.fromEntries(
    Object.entries(rates).map(([id, winRate]) => [id, { winRate, games: 10 }]),
  ),
});

describe("orderByWinRate", () => {
  it("puts ranked decks first, best first, and the rest after in their order", () => {
    expect(
      orderByWinRate(
        ["a", "b", "c", "d", "e"],
        standings({ d: 0.4, b: 0.7, e: 0.55 }),
      ),
    ).toEqual(["b", "e", "d", "a", "c"]);
  });

  it("keeps ties, and everything without a file, in the order given", () => {
    expect(
      orderByWinRate(["a", "b", "c"], standings({ c: 0.5, a: 0.5 })),
    ).toEqual(["a", "c", "b"]);
    expect(orderByWinRate(["c", "a", "b"], null)).toEqual(["c", "a", "b"]);
  });
});

describe("parseDeckStandings", () => {
  it("reads the release asset, dropping rows it cannot sort on", () => {
    const parsed = parseDeckStandings(
      JSON.stringify({
        model: "model-v10",
        decks: {
          good: { winRate: 0.61, games: 120 },
          over: { winRate: 1.4, games: 120 },
          none: { winRate: 0.5, games: 0 },
          text: { winRate: "0.5", games: 10 },
        },
      }),
    );
    expect(parsed).toEqual({
      model: "model-v10",
      decks: { good: { winRate: 0.61, games: 120 } },
    });
  });

  it("refuses a file with no decks", () => {
    expect(() => parseDeckStandings('{"model":"x"}')).toThrow(/decks/);
  });
});
