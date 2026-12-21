import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";

const EXPECTED_COMPOSITION = { C: 45, UC: 30, R: 26, SR: 10 };
const EB04_COMPOSITION = { C: 27, UC: 1, R: 22, SR: 9 };
const EB03_COMPOSITION = { C: 29, R: 21, SR: 9 };
const EB01_COMPOSITION = { C: 28, R: 21, SR: 8 };
const PRB02_COMPOSITION = { R: 12, SR: 6 };
const ST10_COMPOSITION = { C: 11, SR: 3 };
const STARTER_COMPOSITION = { C: 14, SR: 2 };
const ST13_COMPOSITION = { C: 11, R: 1, SR: 4 };
const SUPPLEMENT_COMPOSITION = { C: 3, SR: 2 };
const ST11_COMPOSITION = { C: 2, SR: 2 };
const PROMO_COMPOSITION = { P: 110, L: 1 };
const SET_SIZES: Record<
  string,
  {
    total: number;
    leaders: number;
    secrets: number;
    composition?: Record<string, number>;
    notOnPage?: readonly string[];
  }
> = {
  OP05: { total: 119, leaders: 6, secrets: 2 },
  OP06: { total: 119, leaders: 6, secrets: 2 },
  OP07: { total: 119, leaders: 6, secrets: 2 },
  OP08: { total: 119, leaders: 6, secrets: 2 },
  OP09: { total: 119, leaders: 6, secrets: 2 },
  OP10: { total: 119, leaders: 6, secrets: 2 },
  OP11: { total: 119, leaders: 6, secrets: 2 },
  OP12: { total: 119, leaders: 6, secrets: 2 },
  OP13: { total: 120, leaders: 6, secrets: 3 },
  OP14: { total: 120, leaders: 7, secrets: 2 },
  OP15: { total: 119, leaders: 6, secrets: 2 },
  OP16: { total: 119, leaders: 6, secrets: 2 },
  OP17: { total: 119, leaders: 6, secrets: 2 },
  OP18: { total: 119, leaders: 6, secrets: 2 },
  EB05: {
    total: 61,
    leaders: 1,
    secrets: 1,
    composition: EB03_COMPOSITION,
  },
  EB04: {
    total: 61,
    leaders: 1,
    secrets: 1,
    composition: EB04_COMPOSITION,
  },
  EB03: {
    total: 62,
    leaders: 1,
    secrets: 2,
    composition: EB03_COMPOSITION,
  },
  EB02: {
    total: 61,
    leaders: 1,
    secrets: 1,
    composition: EB03_COMPOSITION,
  },
  EB01: {
    total: 61,
    leaders: 3,
    secrets: 1,
    composition: EB01_COMPOSITION,
  },
  PRB02: {
    total: 18,
    leaders: 0,
    secrets: 0,
    composition: PRB02_COMPOSITION,
  },
  ST10: {
    total: 17,
    leaders: 3,
    secrets: 0,
    composition: ST10_COMPOSITION,
  },
  ST14: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST29: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST30: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST37: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST38: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST21: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST22: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST16: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST24: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST25: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST27: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST11: {
    total: 5,
    leaders: 1,
    secrets: 0,
    composition: ST11_COMPOSITION,
  },
  ST12: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST13: {
    total: 19,
    leaders: 3,
    secrets: 0,
    composition: ST13_COMPOSITION,
  },
  ST15: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST17: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST19: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST20: {
    total: 5,
    leaders: 0,
    secrets: 0,
    composition: SUPPLEMENT_COMPOSITION,
  },
  ST01: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST02: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST03: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  ST04: {
    total: 17,
    leaders: 1,
    secrets: 0,
    composition: STARTER_COMPOSITION,
  },
  P: {
    total: 111,
    leaders: 4,
    secrets: 0,
    composition: PROMO_COMPOSITION,
  },
};
const IMPORTED_SETS = [
  "OP05",
  "OP06",
  "OP07",
  "OP08",
  "OP09",
  "OP10",
  "OP11",
  "OP12",
  "OP13",
  "OP14",
  "OP15",
  "OP16",
  "OP17",
  "OP18",
  "EB05",
  "EB04",
  "EB03",
  "EB02",
  "EB01",
  "PRB02",
  "ST10",
  "ST14",
  "ST29",
  "ST30",
  "ST37",
  "ST38",
  "ST21",
  "ST22",
  "ST16",
  "ST24",
  "ST25",
  "ST27",
  "ST11",
  "ST12",
  "ST13",
  "ST15",
  "ST17",
  "ST19",
  "ST20",
  "ST01",
  "ST02",
  "ST03",
  "ST04",
  "P",
] as const;

const setCards = (id: string) =>
  [...cardRegistry.values()].filter(
    (card) =>
      card.cardNumber.startsWith(`${id}-`) &&
      !(SET_SIZES[id]!.notOnPage ?? []).includes(card.cardNumber),
  );

describe.each(IMPORTED_SETS)("%s rarity", (id) => {
  const cards = setCards(id);

  const size = SET_SIZES[id]!;

  it("covers every card in the set exactly once", () => {
    expect(cards).toHaveLength(size.total);
    const missing = cards
      .filter((card) => !card.rarity)
      .map((card) => card.cardNumber);
    expect(missing).toEqual([]);
  });

  it("matches the set composition Bandai's card list prints", () => {
    const counts: Record<string, number> = {};
    for (const card of cards) {
      counts[card.rarity!] = (counts[card.rarity!] ?? 0) + 1;
    }
    const composition: Record<string, number> =
      size.composition ?? EXPECTED_COMPOSITION;
    expect(counts).toEqual({
      ...composition,
      ...(size.leaders > 0 && composition.L === undefined
        ? { L: size.leaders }
        : {}),
      ...(size.secrets > 0 ? { SEC: size.secrets } : {}),
    });
  });

  it("leaves the Leaders as the only L-rarity cards", () => {
    const leaders = cards.filter((card) => card.rarity === "L");
    expect(leaders.every((card) => card.category === "leader")).toBe(true);
    expect(cards.filter((card) => card.category === "leader")).toHaveLength(
      size.leaders,
    );
  });
});

describe("rarity provenance", () => {
  it("assigns rarity only to cards the set-level import stamped", () => {
    const strays = [...cardRegistry.values()]
      .filter(
        (card) =>
          card.rarity &&
          !IMPORTED_SETS.some((id) => card.cardNumber.startsWith(`${id}-`)),
      )
      .map((card) => card.cardNumber);
    expect(strays).toEqual([]);
  });
});
