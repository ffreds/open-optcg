import { describe, expect, it } from "vitest";
import {
  blockPrintingSnapshot,
  cardBlockIcons,
  cardFormatLegality,
  cardRegistry,
  isStandardLegal,
  STANDARD_FLOORS,
  UNSTAMPED_BLOCK_PRINTINGS,
} from "@one-piece-sim/cards";

describe("block icons and Standard legality", () => {
  it("reads legality off the printing rather than off the card number", () => {
    expect(cardBlockIcons("OP04-016")).toEqual(["1", "4"]);
    expect(isStandardLegal("OP04-016")).toBe(true);

    expect(cardBlockIcons("OP01-016")).toEqual(["1", "X"]);
    expect(isStandardLegal("OP01-016")).toBe(true);

    expect(cardBlockIcons("OP01-025")).toEqual(["1"]);
    expect(isStandardLegal("OP01-025")).toBe(false);
  });

  it("says why a card is out, and lets Extra Regulation have it", () => {
    expect(cardFormatLegality("OP01-025", "standard")).toEqual({
      cardNumber: "OP01-025",
      blocks: ["1"],
      stamped: true,
      legal: false,
      reason:
        "block 1 rotated out of Standard on 2026-04-01 (en floor is block 2)",
    });
    expect(cardFormatLegality("OP01-025", "extra").legal).toBe(true);
  });

  it("reads Bandai's block-number updates as one more icon on the identity", () => {
    expect(cardBlockIcons("OP01-055")).toEqual(["1", "4"]);
    expect(isStandardLegal("OP01-055")).toBe(true);
    expect(cardBlockIcons("OP01-120")).toEqual(["1", "X"]);
    expect(isStandardLegal("OP01-120")).toBe(true);
  });

  it("treats an identity with no stamped printing as unknown, not as legal", () => {
    expect(cardBlockIcons("OP99-999")).toEqual([]);
    const verdict = cardFormatLegality("OP99-999", "standard");
    expect(verdict.stamped).toBe(false);
    expect(verdict.legal).toBe(false);
    expect(verdict.reason).toContain(blockPrintingSnapshot);
    expect(cardFormatLegality("OP99-999", "extra").legal).toBe(true);
  });

  it("keeps the unstamped exemptions to identities that really are unstamped", () => {
    for (const cardNumber of UNSTAMPED_BLOCK_PRINTINGS) {
      expect(cardBlockIcons(cardNumber), cardNumber).toEqual([]);
      expect(isStandardLegal(cardNumber), cardNumber).toBe(true);
    }
  });

  it("holds the Standard floor to a review deadline the data cannot outrun", () => {
    for (const [region, floor] of Object.entries(STANDARD_FLOORS)) {
      expect(floor.effectiveFrom <= floor.verifiedOn, region).toBe(true);
      expect(floor.verifiedOn < floor.reviewBy, region).toBe(true);
      expect(blockPrintingSnapshot < floor.reviewBy, region).toBe(true);
      expect(floor.source, region).toMatch(/^https:\/\//);
    }
  });

  it("stamps a block icon for all but a handful of the shipped pool", () => {
    const unstamped = [...cardRegistry.values()]
      .map((card) => card.cardNumber)
      .filter(
        (cardNumber) =>
          !cardNumber.startsWith("FIX-") &&
          cardBlockIcons(cardNumber).length === 0,
      );
    expect(unstamped.sort()).toEqual([...UNSTAMPED_BLOCK_PRINTINGS].sort());
  });
});
