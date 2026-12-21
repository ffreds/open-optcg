import { describe, expect, it } from "vitest";
import { cards } from "@one-piece-sim/cards";
import {
  LEADER_TURN_ORDER,
  TURN_ORDER_GAMES,
  TURN_ORDER_MEASURED,
  TURN_ORDER_MIN_GAP,
  TURN_ORDER_MIN_GAMES,
  TURN_ORDER_MIN_Z,
  leaderWantsSecond,
  secondSeatEdge,
  secondSeatEdgeError,
  turnOrderChoice,
} from "@one-piece-sim/agents/local";

const entries = Object.entries(LEADER_TURN_ORDER);

describe("turn-order record", () => {
  it("names Leaders the catalog knows, and only Leaders", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [leader] of entries)
      expect(cards.get(leader)?.category, leader).toBe("leader");
  });

  it("carries a game count on both seats for every Leader it names", () => {
    for (const [leader, record] of entries) {
      expect(record.firstGames, leader).toBeGreaterThan(0);
      expect(record.secondGames, leader).toBeGreaterThan(0);
      expect(record.firstWins, leader).toBeLessThanOrEqual(record.firstGames);
      expect(record.secondWins, leader).toBeLessThanOrEqual(record.secondGames);
      expect(
        record.firstGames + record.secondGames,
        leader,
      ).toBeGreaterThanOrEqual(TURN_ORDER_MIN_GAMES);
    }
  });

  it("stamps the date and the games it was measured over", () => {
    expect(TURN_ORDER_MEASURED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(TURN_ORDER_GAMES).toBeGreaterThan(
      entries.length * TURN_ORDER_MIN_GAMES,
    );
  });

  it("takes second only where the edge clears the margin and the standard errors", () => {
    for (const [leader, record] of entries) {
      const edge = secondSeatEdge(record)!;
      const error = secondSeatEdgeError(record)!;
      const called =
        edge >= TURN_ORDER_MIN_GAP && edge >= TURN_ORDER_MIN_Z * error;
      expect(leaderWantsSecond(leader), leader).toBe(called);
      expect(turnOrderChoice(leader), leader).toBe(called ? "second" : "first");
    }
  });

  it("reads no edge from a record with no games", () => {
    const empty = {
      firstGames: 0,
      firstWins: 0,
      secondGames: 0,
      secondWins: 0,
    };
    expect(secondSeatEdge(empty)).toBeUndefined();
    expect(secondSeatEdgeError(empty)).toBeUndefined();
  });

  it("goes first for a Leader the record does not name", () => {
    expect(leaderWantsSecond("OP00-000")).toBe(false);
    expect(turnOrderChoice("OP00-000")).toBe("first");
  });
});
