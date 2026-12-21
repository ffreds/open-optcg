import { validateDeck } from "./legality.js";
import type { DeckFormat } from "@one-piece-sim/cards";
import type { DeckManifest } from "./index.js";
import { CURATED_BUILDS } from "./deck-builds-curated.js";
import { SCANNED_BUILDS } from "./deck-builds-scanned.js";
import { EVENT_BUILDS } from "./deck-builds-events.js";

export interface DeckBuildEntry {
  leader: string;
  base: string;
  label: string;
  cards: Readonly<Record<string, number>>;
  source: string;
}

export interface DeckBuild extends DeckBuildEntry {
  id: string;
}

export const deckBuildId = (entry: { base: string; label: string }): string =>
  `${entry.base} ~ ${entry.label}`;

export { CURATED_BUILDS, SCANNED_BUILDS, EVENT_BUILDS };

export const DECK_BUILDS: readonly DeckBuild[] = [
  ...CURATED_BUILDS,
  ...SCANNED_BUILDS,
  ...EVENT_BUILDS,
].map((entry) => ({ ...entry, id: deckBuildId(entry) }));

const BY_ID: ReadonlyMap<string, DeckBuild> = new Map(
  DECK_BUILDS.map((build) => [build.id, build]),
);

const BY_LEADER: ReadonlyMap<string, readonly DeckBuild[]> = (() => {
  const out = new Map<string, DeckBuild[]>();
  for (const build of DECK_BUILDS) {
    let list = out.get(build.leader);
    if (!list) {
      list = [];
      out.set(build.leader, list);
    }
    list.push(build);
  }
  return out;
})();

export function deckBuild(id: string): DeckBuild | undefined {
  return BY_ID.get(id);
}

export function isDeckBuildId(id: string): boolean {
  return BY_ID.has(id);
}

export function deckBuildsFor(leader: string): readonly DeckBuild[] {
  return BY_LEADER.get(leader) ?? [];
}

const manifests = new Map<string, DeckManifest>();

export function deckBuildManifest(id: string): DeckManifest | undefined {
  const cached = manifests.get(id);
  if (cached) return cached;
  const build = BY_ID.get(id);
  if (!build) return undefined;
  const cards = { ...build.cards };
  const format: DeckFormat =
    validateDeck({ leader: build.leader, cards, format: "standard" }).errors
      .length === 0
      ? "standard"
      : "extra";
  const manifest: DeckManifest = { id, leader: build.leader, cards, format };
  manifests.set(id, manifest);
  return manifest;
}
