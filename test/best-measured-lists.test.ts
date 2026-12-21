import { describe, expect, it } from "vitest";
import {
  deckManifests,
  deckShelf,
  isRecommendedDeck,
  loadDeck,
  recommendedDeckFor,
  SELECTABLE_DECK_IDS,
  validateDeck,
} from "@one-piece-sim/decks";
import { trainingManifest } from "../ml/bridge/decks.js";

const LISTS: ReadonlyArray<readonly [list: string, other: string | null]> = [
  [
    "(Yellow) Monkey.D.Luffy - 1st Place Store Battle 2026-07-15",
    "(Yellow) Monkey.D.Luffy - Starter Deck 29",
  ],
  [
    "(Purple) Charlotte Katakuri - 1st Place Store Battle 2026-08-02",
    "(Purple) Charlotte Katakuri - Starter Deck 34",
  ],
  [
    "(Purple) Monkey.D.Luffy - 1st Place Store Battle 2026-09-10",
    "(Purple) Monkey.D.Luffy - Starter Deck 18",
  ],
  [
    "(Yellow) Eustass Kid - 1st Place ChinoizeCup #94",
    "(Yellow) Eustass Kid - Starter Deck 36",
  ],
  [
    "(Green/Yellow) Shirahoshi - 3rd Place ChinoizeCup #125",
    "(Green/Yellow) Shirahoshi - Official Feature Deck",
  ],
  [
    "(Blue/Purple) Sanji - ChinoizeCup #116",
    "(Blue/Purple) Sanji - Official Feature Deck",
  ],
  [
    "(Green/Yellow) Yamato - 1st Place Pirates Party 2026-09-20",
    "(Green/Yellow) Yamato - Official Feature Deck",
  ],
  ["(Yellow) Vegapunk - 1st Place Store Battle 2026-06-19", null],
  [
    "(Red) Shanks - 1st Place Store Battle 2026-06-13",
    "(Red) Shanks - Starter Deck 23",
  ],
  [
    "(Red/Purple) Gol.D.Roger - 1st Place OPTCGSim 2026-04-22",
    "(Red/Purple) Gol.D.Roger - Official Feature Deck",
  ],
  [
    "(Red/Blue) Nefeltari Vivi - 1st Place Store Battle 2026-05-28",
    "(Red/Blue) Nefeltari Vivi - Official Feature Deck",
  ],
  [
    "(Purple) Donquixote Doflamingo - 1st Place Store Battle 2026-01-30",
    "(Purple) Donquixote Doflamingo - Official Feature Deck",
  ],
  [
    "(Black/Yellow) Koala - 30th Place ChinoizeCup #113",
    "(Black/Yellow) Koala - Official Feature Deck",
  ],
  [
    "(Black/Yellow) Gecko Moria - 5th Place ChinoizeCup #120",
    "(Black/Yellow) Gecko Moria - Official Feature Deck",
  ],
  [
    "(Green) Shanks - 16th Place Rumble League #9",
    "(Green) Shanks - Official Feature Deck",
  ],
  ["(Purple) Enel - 2nd Place ChinoizeCup 2026-08-25", null],
  [
    "(Red) Silvers Rayleigh - 4th Place ChinoizeCup #124",
    "(Red) Silvers Rayleigh - Official Feature Deck",
  ],
  [
    "(Red/Yellow) Jewelry Bonney - 13th Place ChinoizeCup #104",
    "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
  ],
  [
    "(Blue) Jinbe - 11th Place ChinoizeCup #120",
    "(Blue) Jinbe - Official Feature Deck",
  ],
  [
    "(Red/Blue) Portgas.D.Ace - 1st Place OPTCGSim 2026-06-01",
    "(Red/Blue) Portgas.D.Ace - Official Feature Deck",
  ],
  ["(Yellow) Enel - TCG Match Making EB05 2026-11-12 #6", null],
  [
    "(Green/Purple) Monkey.D.Luffy - 1st Place Store Championship 2026-04-25",
    "(Green/Purple) Monkey.D.Luffy - Official Feature Deck",
  ],
  [
    "(Green) Jinbe - 1st Place Shop Event 2026-09-16",
    "(Green) Jinbe - Official Feature Deck",
  ],
  [
    "(Purple/Black) Monkey.D.Luffy - 1st Place 2v2 2025-06-13",
    "(Purple/Black) Monkey.D.Luffy - Starter Deck 26",
  ],
  [
    "(Red) Monkey.D.Luffy - Open OPTCG",
    "(Red) Monkey.D.Luffy - Starter Deck 31",
  ],
  ["(Blue/Purple) Vinsmoke Reiju - Top 32 Regional 2025-09-27", null],
  [
    "(Yellow) Charlotte Linlin - ChinoizeCup #121",
    "(Yellow) Charlotte Linlin - Official Feature Deck",
  ],
  [
    "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
    "(Red/Black) Sabo - Starter Deck 35",
  ],
  ["(Red/Green) Monkey.D.Luffy - TCG Match Making EB05 2026-11-12 #2", null],
  ["(Green/Yellow) Nico Robin - TCG Match Making EB05 2026-11-12 #4", null],
  [
    "(Red/Green) Luffy & Ace - 2nd Place CDMX Regional 2026-09-19",
    "(Red/Green) Luffy & Ace - Starter Deck 30",
  ],
  [
    "(Blue) Rocks.D.Xebec - TCG Match Making EB05 2026-11-12 #1",
    "(Blue) Rocks.D.Xebec - Official Feature Deck",
  ],
  [
    "(Blue) Buggy - TCG Match Making EB05 2026-11-12 #3",
    "(Blue) Buggy - Official Feature Deck",
  ],
  [
    "(Purple) Kaido - TCG Match Making EB05 2026-11-12 #5",
    "(Purple) Kaido - Official Feature Deck",
  ],
  [
    "(Red) Trafalgar Law - TCGplayer EB-05 Heroines Vol.2",
    "(Red) Trafalgar Law - Official Feature Deck",
  ],
  [
    "(Purple/Yellow) Donquixote Rosinante - TCG Match Making EB05 2026-11-12 #9",
    null,
  ],
  [
    "(Green/Blue) Monkey.D.Luffy - TCGplayer EB-05 Heroines Vol.2",
    "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
  ],
  ["(Red/Black) Koby - Top 16 Wolverhampton Regional 2026-07-19", null],
  [
    "(Red) Edward.Newgate - ChinoizeCup #115",
    "(Red) Edward.Newgate - Official Feature Deck",
  ],
  [
    "(Red) Portgas.D.Ace - FlameFlame 2026-10-04",
    "(Red) Portgas.D.Ace - Official Feature Deck",
  ],
  [
    "(Blue) Ace & Newgate - 1st Place Patriot Games 2025-09-07",
    "(Blue) Ace & Newgate - Starter Deck 22",
  ],
  ["(Red/Blue) Karoo - VersusTCG OP-18 Pre-release", null],
  ["(Green/Purple) Franky - Open OPTCG", null],
  ["(Green) Monkey.D.Luffy - 31st Place ChinoizeCup #136", null],
  ["(Blue) Ms. All Sunday - 4th Place ChinoizeCup #136", null],
  ["(Purple/Black) Saint Gunko - heartpiratestcg OP-18 Pre-release", null],
  ["(Black/Yellow) Spandam - tinkerer OP-18 Pre-release", null],
  [
    "(Blue) Rebecca - 1st Place Store Battle 2026-04-04",
    "(Blue) Rebecca - Official Feature Deck",
  ],
  [
    "(Black) Monkey.D.Luffy - Open OPTCG 2026-11-23",
    "(Black) Monkey.D.Luffy - Official Feature Deck",
  ],
  [
    "(Black) Imu - 1st Place 3on3 2026-11-23",
    "(Black) Imu - Official Feature Deck",
  ],
];

describe.each(LISTS)("%s", (list, other) => {
  const manifest = deckManifests[list]!;

  it("is a Standard-legal 50 on the Community shelf", () => {
    expect(SELECTABLE_DECK_IDS).toContain(list);
    expect(loadDeck(list)).toHaveLength(50);
    expect(validateDeck(manifest)).toEqual({
      cardCount: 50,
      format: "standard",
      errors: [],
    });
    expect(deckShelf(list)).toBe("tournament");
  });

  it("is the list the app offers for its Leader", () => {
    expect(isRecommendedDeck(list)).toBe(true);
    expect(recommendedDeckFor(manifest.leader)).toBe(list);
    if (other) {
      expect(deckManifests[other]?.leader).toBe(manifest.leader);
      expect(deckShelf(other)).not.toBe("tournament");
      expect(isRecommendedDeck(other)).toBe(false);
    }
  });
});

describe("the Community lists the new builds replace", () => {
  it.each([
    ["(Purple) Enel - 1st Place EU Championship 26-27 S1", "OP15-058"],
    ["(Yellow) Vegapunk - 1st Place Store Battle", "OP07-097"],
    ["(Yellow) Enel - Open OPTCG", "OP05-098"],
    ["(Blue/Purple) Vinsmoke Reiju - 1st Place Store Battle", "OP06-042"],
    ["(Purple) Enel - 1st Place Store Battle 2026-04-11", "OP15-058"],
    ["(Red/Black) Sabo - OP17 Elbaph List", "OP13-004"],
    ["(Red/Green) Monkey.D.Luffy - Open OPTCG", "OP13-001"],
    ["(Green/Yellow) Nico Robin - EB05 Wisdom List", "EB05-010"],
    ["(Red/Black) Sabo - 1st Place PlayTCG EGB 2026-09-20", "OP13-004"],
    ["(Purple) Monkey.D.Luffy - 1st Place Store Battle 2025-07-01", "OP05-060"],
    ["(Red/Green) Luffy & Ace - Open OPTCG", "ST30-001"],
    ["(Blue) Rocks.D.Xebec - Open OPTCG", "OP17-039"],
    ["(Red/Green) Monkey.D.Luffy - Miracle Luffy EB05", "OP13-001"],
    ["(Blue) Buggy - 12th Place ChinoizeCup #124", "OP09-042"],
    ["(Green/Yellow) Nico Robin - TCG Match Making EB05 #6", "EB05-010"],
    ["(Purple) Kaido - Open OPTCG", "OP17-058"],
    ["(Yellow) Enel - TCG Match Making OP17.5 #3", "OP05-098"],
    ["(Red) Trafalgar Law - 9th Place ChinoizeCup #125", "OP14-001"],
    ["(Red/Black) Sabo - TCG Match Making EB05 #8", "OP13-004"],
    [
      "(Purple/Yellow) Donquixote Rosinante - 2nd Place ChinoizeCup #125",
      "OP12-061",
    ],
    ["(Red/Black) Koby - 2nd Place Indonesia Regional Final", "OP11-001"],
    ["(Red) Portgas.D.Ace - Open OPTCG", "OP16-001"],
    ["(Green/Purple) Franky - Sunny_OPTCG OP-18 Pre-release", "OP18-021"],
    [
      "(Green) Monkey.D.Luffy - OPTCG Deck Explorer OP-18 Pre-release",
      "OP18-022",
    ],
    ["(Blue) Ms. All Sunday - Card Kaizoku OP-18 Pre-release", "OP18-041"],
    ["(Yellow) Eustass Kid - ChinoizeCup #104", "OP10-099"],
    ["(Red) Trafalgar Law - TCG Match Making EB05 2026-11-12 #8", "OP14-001"],
    ["(Red) Shanks - 1st Place Store Battle 2026-06-29", "OP09-001"],
    ["(Black) Monkey.D.Luffy - Open OPTCG", "OP17-079"],
    [
      "(Green) Monkey.D.Luffy - 2nd Place DuelVoyager Weekly 2026-11-03",
      "OP18-022",
    ],
  ])("keeps %s as a training-only list", (id, leader) => {
    expect(SELECTABLE_DECK_IDS).not.toContain(id);
    expect(deckManifests[id]).toBeUndefined();
    const manifest = trainingManifest(id)!;
    expect(manifest.leader).toBe(leader);
    expect(validateDeck(manifest).errors).toEqual([]);
  });
});
