import { describe, expect, it } from "vitest";
import { requireKnownCard } from "@one-piece-sim/cards";
import {
  DECK_BUILDS,
  SELECTABLE_DECK_IDS,
  copyLimit,
  deckBuild,
  deckBuildId,
  deckBuildManifest,
  deckBuildsFor,
  deckDisplayName,
  deckManifests,
  findDeckManifest,
  isDeckBuildId,
  loadDeckManifest,
  resolveDeck,
} from "@one-piece-sim/decks";
import { trainingManifest } from "../ml/bridge/decks.js";

describe("deck builds", () => {
  it("are 50 known cards, within each card's copy limit", () => {
    const problems = DECK_BUILDS.flatMap((build) => {
      const manifest = deckBuildManifest(build.id)!;
      const errors: string[] = [];
      try {
        loadDeckManifest(manifest);
      } catch (error) {
        errors.push(`${build.id}: ${String(error)}`);
      }
      for (const [cardNumber, count] of Object.entries(build.cards)) {
        const limit = copyLimit(requireKnownCard(cardNumber));
        if (count > limit) {
          errors.push(`${build.id}: ${count}x ${cardNumber}, limit ${limit}`);
        }
      }
      return errors;
    });
    expect(DECK_BUILDS.length).toBeGreaterThan(400);
    expect(problems).toEqual([]);
  });

  it("have unique ids, none of them a selectable deck", () => {
    const ids = DECK_BUILDS.map((build) => build.id);
    expect(new Set(ids).size).toBe(ids.length);
    const selectable = new Set<string>(SELECTABLE_DECK_IDS);
    expect(ids.filter((id) => selectable.has(id))).toEqual([]);
    expect(ids.filter((id) => deckManifests[id])).toEqual([]);
  });

  it("lead with their base deck's Leader", () => {
    const problems = DECK_BUILDS.flatMap((build) => {
      const base = deckManifests[build.base] ?? trainingManifest(build.base);
      if (!base) return [`${build.id}: no base ${build.base}`];
      return base.leader === build.leader
        ? []
        : [`${build.id}: leads ${build.leader}, base leads ${base.leader}`];
    });
    expect(problems).toEqual([]);
  });

  it("are named by base and label", () => {
    for (const build of DECK_BUILDS) {
      expect(build.id).toBe(deckBuildId(build));
      expect(deckBuild(build.id)).toBe(build);
      expect(deckBuildsFor(build.leader)).toContain(build);
    }
  });
});

describe("a build id resolves like a deck id", () => {
  const spandam = deckBuildsFor("OP18-079");

  it("finds the Spandam builds under their Leader", () => {
    expect(spandam.length).toBeGreaterThanOrEqual(20);
    expect(spandam.every((build) => isDeckBuildId(build.id))).toBe(true);
  });

  it("deals the build's own fifty under its Leader", () => {
    const build = spandam[0]!;
    const dealt = resolveDeck(build.id);
    expect(dealt.leader).toBe("OP18-079");
    expect(dealt.cards).toHaveLength(50);
    expect(dealt.seedKey).toBe(build.id);
    const counts: Record<string, number> = {};
    for (const card of dealt.cards) counts[card] = (counts[card] ?? 0) + 1;
    expect(counts).toEqual(build.cards);
  });

  it("carries a Standard format when the list is Standard-legal", () => {
    expect(findDeckManifest(spandam[0]!.id)).toMatchObject({
      id: spandam[0]!.id,
      leader: "OP18-079",
      format: "standard",
    });
  });

  it("is named by its Leader and label, and an unknown id is not a deck", () => {
    const build = spandam[0]!;
    expect(deckDisplayName(build.id)).toBe(
      `Spandam (Black/Yellow) · ${build.label}`,
    );
    expect(findDeckManifest("no such deck ~ nor build")).toBeUndefined();
    expect(() => resolveDeck("no such deck ~ nor build")).toThrow(
      /UNSUPPORTED_DECK/,
    );
  });
});
