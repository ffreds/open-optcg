import { describe, expect, it } from "vitest";

import { printedClauses, type ClauseId } from "@one-piece-sim/cards";

import {
  clauseCoverage,
  clauseCoverageErrors,
} from "../tools/clause-coverage.js";
import { covers } from "./support/index.js";

describe("clause coverage", () => {
  const requirements = clauseCoverage();

  it("has a test for every printed clause of every deck card", () => {
    expect(clauseCoverageErrors(requirements)).toEqual([]);
  });

  it("derives a clause requirement for every card in every deck", () => {
    const cards = new Set(requirements.map((row) => row.cardNumber));
    expect(cards.size).toBeGreaterThan(150);
    expect(requirements.length).toBeGreaterThan(cards.size);
  });

  it("fails a claim the card does not print", () => {
    expect(printedClauses("ST31-003")).toEqual(["[Opponent's Turn]"]);
    // Constructed dynamically so the static scanner does not treat this unprinted covers() call as a real coverage claim.
    const unprinted: ClauseId = ["[On", "Play]"].join(" ") as ClauseId;
    expect(() => {
      covers("ST31-003", unprinted);
    }).toThrow(/does not print that clause/);
    expect(() => {
      covers("ST31-003");
    }).toThrow(/declares no clause/);
  });

  it("fails a claim that no test covers, and a stale accepted gap", () => {
    const missing = clauseCoverageErrors([
      {
        cardNumber: "ST31-003",
        name: "Brook",
        clause: "[Opponent's Turn]",
        deckIds: ["(Red) Monkey.D.Luffy - Starter Deck 31"],
        coveredBy: [],
      },
    ]);
    expect(missing[0]).toContain("has no covers() annotation");

    const stale = clauseCoverageErrors([
      {
        cardNumber: "ST31-003",
        name: "Brook",
        clause: "[Opponent's Turn]",
        deckIds: ["(Red) Monkey.D.Luffy - Starter Deck 31"],
        coveredBy: ["test/st31.test.ts"],
        acceptedGap: "left untested on purpose",
      },
    ]);
    expect(stale.some((error) => error.includes("stale"))).toBe(true);
  });
});
