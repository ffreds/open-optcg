import { describe, expect, it } from "vitest";
import { SELECTABLE_DECK_IDS, validateDeck } from "@one-piece-sim/decks";
import {
  TRAINING_DECK_IDS,
  TRAINING_DECK_VARIANTS,
  trainingManifest,
} from "../ml/bridge/decks.js";

describe("training lists", () => {
  const selectable = new Set<string>(SELECTABLE_DECK_IDS);
  const ids = [
    ...TRAINING_DECK_IDS.filter((id) => !selectable.has(id)),
    ...Object.values(TRAINING_DECK_VARIANTS).flat(),
  ];

  it("are all Standard-legal fifties", () => {
    const invalid = ids.flatMap((id) => {
      const manifest = trainingManifest(id);
      if (!manifest) return [`${id}: unresolved`];
      const { errors } = validateDeck(manifest);
      return errors.map((error) => `${id}: ${error}`);
    });
    expect(ids.length).toBeGreaterThan(0);
    expect(invalid).toEqual([]);
  });

  it("are builds of a shipped list, under its Leader", () => {
    const problems = ids.flatMap((id) => {
      const [base, label] = id.split(" ~ ");
      if (label === undefined) return [];
      const shipped = trainingManifest(base!);
      const build = trainingManifest(id);
      if (!shipped) return [`${id}: no base deck ${base}`];
      return build && build.leader !== shipped.leader
        ? [`${id}: leads ${build.leader}, ${base} leads ${shipped.leader}`]
        : [];
    });
    expect(problems).toEqual([]);
  });
});
