import { describe, expect, it } from "vitest";
import { printedText, cardRegistry } from "@one-piece-sim/cards";

const all = [...cardRegistry.values()];

describe("card data consistency", () => {
  it("spells each card type exactly one way", () => {
    const byLowercase = new Map<string, Set<string>>();
    for (const card of all) {
      for (const type of card.types) {
        const key = type.toLowerCase();
        if (!byLowercase.has(key)) byLowercase.set(key, new Set());
        byLowercase.get(key)!.add(type);
      }
    }
    const split = [...byLowercase.values()]
      .filter((variants) => variants.size > 1)
      .map((variants) => [...variants].sort());

    expect(split).toEqual([]);
  });

  const textOf = (card: { cardNumber: string }) =>
    printedText(card.cardNumber) ?? { effect: "", trigger: "" };

  it("uses no replacement characters in printed text", () => {
    const corrupted = all
      .filter(
        (card) =>
          textOf(card).effect.includes("�") ||
          textOf(card).trigger.includes("�") ||
          card.name.includes("�"),
      )
      .map((card) => card.cardNumber);
    expect(corrupted).toEqual([]);
  });

  it("uses a plain apostrophe in every printed clause marker", () => {
    const curly = all
      .filter(
        (card) =>
          /\[[^\]]*’[^\]]*\]/.test(textOf(card).effect) ||
          /\[[^\]]*’[^\]]*\]/.test(textOf(card).trigger),
      )
      .map((card) => card.cardNumber);
    expect(curly).toEqual([]);
  });

  it("leaves no card type padded or empty", () => {
    const malformed = all
      .filter((card) =>
        card.types.some((type) => type !== type.trim() || !type),
      )
      .map((card) => card.cardNumber);
    expect(malformed).toEqual([]);
  });
});
