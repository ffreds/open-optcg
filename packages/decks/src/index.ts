import { requireKnownCard, type DeckFormat } from "@one-piece-sim/cards";
import type { RecordedShuffles, ResolvedDeck } from "@one-piece-sim/protocol";
import { formatDeckManifests } from "./generated.js";
import { deckBuild, deckBuildManifest } from "./deck-builds.js";
import {
  STARTER_DECK_IDS,
  TOURNAMENT_DECK_IDS,
  starterDecks,
  tournamentDecks,
  type StarterDeckId,
  type TournamentDeckId,
} from "./community-manifests.js";
export {
  STARTER_DECK_IDS,
  TOURNAMENT_DECK_IDS,
  type StarterDeckId,
  type TournamentDeckId,
};

export type { DeckFormat } from "@one-piece-sim/cards";
export {
  copyLimit,
  isEventRestricted,
  validateDeck,
  type DeckValidation,
  type EditableDeck,
} from "./legality.js";
export { exportDeckList, parseDeckList } from "./decklist.js";
export {
  CURATED_BUILDS,
  DECK_BUILDS,
  EVENT_BUILDS,
  SCANNED_BUILDS,
  deckBuild,
  deckBuildId,
  deckBuildManifest,
  deckBuildsFor,
  isDeckBuildId,
  type DeckBuild,
  type DeckBuildEntry,
} from "./deck-builds.js";

export {
  deckCardRows,
  formatDeckCardRows,
  communityDeckCardRows,
  validateDeckCardRows,
  COMMUNITY_DECK_IDS,
  SECONDARY_SOURCE_ONLY,
  deckFormatReport,
  type DeckFormatReport,
  type DeckCardRow,
  type CommunityDeckId,
} from "./deck-provenance.js";

export {
  autoBuildSealedDeck,
  autoBuildSealedDeckGrape,
  classifyGrape,
  GRAPE_FILL_ORDER,
  openPacks,
  playablePoolCards,
  poolCounts,
  rankSealedPoolCandidates,
  rankSealedPoolCandidatesGrape,
  requireSealedExpansion,
  SEALED_LEADER_IMAGE_URL,
  SEALED_LEADER_SOURCE_PAGE,
  sealedCardsByRarity,
  sealedDeckManifest,
  sealedExpansion,
  sealedPoolCoverage,
  sealedPoolIsBuildable,
  sealedSetPrefix,
  sealedSideboard,
  validateSealedDeck,
  BOOSTER_PACK,
  DEFAULT_SEALED_EXPANSION,
  SEALED_DECK_SIZE,
  SEALED_EXPANSIONS,
  SEALED_LEADER,
  SEALED_PACK_COUNT,
  type GrapeBucket,
  type PackSlot,
  type RankedSealedCandidate,
  type SealedDeck,
  type SealedExpansion,
  type SealedPool,
  type SealedPoolCoverage,
  type SealedValidation,
} from "./sealed.js";

export {
  autoBuildSealedDeckBest,
  hasSealedCardValues,
  rankSealedPoolCandidatesValue,
  SEALED_CARD_VALUES,
} from "./sealed-values.js";

export const FORMAT_DECK_IDS = [
  "(Red) Monkey.D.Luffy - Starter Deck 31",
  "(Green) Roronoa Zoro - Starter Deck 32",
  "(Blue) Kuzan - Starter Deck 33",
  "(Purple) Charlotte Katakuri - Starter Deck 34",
  "(Red/Black) Sabo - Starter Deck 35",
  "(Yellow) Eustass Kid - Starter Deck 36",
] as const;
export type FormatDeckId = (typeof FORMAT_DECK_IDS)[number];

export const HAND_BUILT_DECK_IDS = [
  "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
] as const;
export type HandBuiltDeckId = (typeof HAND_BUILT_DECK_IDS)[number];

export type DeckShelf = "starter" | "official" | "tournament";

const STARTER_DECK_SUFFIX = / - Starter Deck (\d+)$/;

export function deckShelf(deckId: string): DeckShelf {
  if (STARTER_DECK_SUFFIX.test(deckId)) return "starter";
  if (deckId.endsWith(" - Official Feature Deck")) return "official";
  return "tournament";
}

export type DeckDivision = "featured" | "starter";

export function deckDivision(deckId: string): DeckDivision {
  return deckShelf(deckId) === "starter" ? "starter" : "featured";
}

export function starterDeckNumber(deckId: string): number | undefined {
  const match = STARTER_DECK_SUFFIX.exec(deckId);
  return match ? Number(match[1]) : undefined;
}

export interface FeaturePageEntry {
  page: number;
  posted: string;
}

export interface DeckManifest {
  id: string;
  leader: string;
  cards: Record<string, number>;
  deckSize?: number;
  featuredOn?: FeaturePageEntry;
  format?: DeckFormat;
  recommended?: true;
}

export function deckFormat(manifest: DeckManifest): DeckFormat {
  return manifest.format ?? "standard";
}

const handBuiltDecks: Record<HandBuiltDeckId, DeckManifest> = {
  "(Green/Blue) Monkey.D.Luffy - Official Feature Deck": {
    id: "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
    format: "standard",
    leader: "OP16-022",
    cards: {
      "OP16-034": 4,
      "OP16-054": 4,
      "OP16-055": 4,
      "ST30-014": 2,
      "OP16-027": 1,
      "OP16-045": 4,
      "OP16-056": 4,
      "OP16-026": 3,
      "OP16-048": 4,
      "OP16-042": 8,
      "OP15-032": 1,
      "OP16-032": 3,
      "OP12-057": 1,
      "OP16-038": 2,
      "OP12-037": 1,
      "OP13-040": 1,
      "OP11-061": 1,
      "OP06-058": 2,
    },
  },
};

const fixtureDecks: Record<string, DeckManifest> = {
  "FIXTURE-RED": {
    id: "FIXTURE-RED",
    leader: "FIX-LEADER-R",
    cards: { "FIX-001": 30, "FIX-002": 20 },
  },
  "FIXTURE-BLUE": {
    id: "FIXTURE-BLUE",
    leader: "FIX-LEADER-B",
    cards: { "FIX-001": 20, "FIX-002": 30 },
  },
};

export const SELECTABLE_DECK_IDS = [
  ...FORMAT_DECK_IDS,
  ...HAND_BUILT_DECK_IDS,
  ...TOURNAMENT_DECK_IDS,
  ...STARTER_DECK_IDS,
] as const;
export type SelectableDeckId = (typeof SELECTABLE_DECK_IDS)[number];

export const DECK_VARIANT_OF: Partial<
  Record<SelectableDeckId, SelectableDeckId>
> = {};

export function isDeckVariantPair(left: string, right: string): boolean {
  return (
    DECK_VARIANT_OF[left as SelectableDeckId] === right ||
    DECK_VARIANT_OF[right as SelectableDeckId] === left
  );
}

export const deckManifests: Record<string, DeckManifest> = Object.fromEntries([
  ...Object.values(fixtureDecks).map((deck): [string, DeckManifest] => [
    deck.id,
    deck,
  ]),
  ...Object.values(handBuiltDecks).map((deck): [string, DeckManifest] => [
    deck.id,
    deck,
  ]),
  ...Object.values(tournamentDecks).map((deck): [string, DeckManifest] => [
    deck.id,
    deck,
  ]),
  ...Object.values(starterDecks).map((deck): [string, DeckManifest] => [
    deck.id,
    deck,
  ]),
  ...formatDeckManifests.map((deck): [string, DeckManifest] => [
    deck.id,
    {
      ...deck,
      cards: { ...deck.cards },
    },
  ]),
]);

export function recommendedDeckFor(
  leader: string,
): SelectableDeckId | undefined {
  const lists = SELECTABLE_DECK_IDS.filter(
    (deckId) => deckManifests[deckId]?.leader === leader,
  );
  return (
    lists.find((deckId) => deckManifests[deckId]?.recommended) ??
    (lists.length === 1 ? lists[0] : undefined)
  );
}

export function isRecommendedDeck(deckId: string): boolean {
  return deckManifests[deckId]?.recommended === true;
}

export function deckDisplayName(deckId: string): string {
  const shipped = displayNames.get(deckId);
  if (shipped) return shipped;
  const build = deckBuild(deckId);
  return build ? `${leaderTitle(build.leader)} · ${build.label}` : deckId;
}

function leaderTitle(leaderNumber: string): string {
  const leader = requireKnownCard(leaderNumber);
  return `${leader.name} (${leader.colors?.join("/") ?? "No colour"})`;
}

export interface NamedDeckList {
  id: string;
  leader: string;
  shelf: DeckShelf;
  recommended?: boolean;
}

export function nameDeckLists(
  lists: readonly NamedDeckList[],
): Map<string, string> {
  const names = new Map<string, string>();
  const seen = new Map<string, number>();
  const ordered = [...lists].sort(
    (left, right) => Number(!!right.recommended) - Number(!!left.recommended),
  );
  for (const list of ordered) {
    const title = leaderTitle(list.leader);
    const key = `${list.shelf}|${title}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    names.set(list.id, count === 1 ? title : `${title} (${String(count)})`);
  }
  return names;
}

const displayNames: ReadonlyMap<string, string> = nameDeckLists(
  SELECTABLE_DECK_IDS.map((id) => ({
    id,
    leader: deckManifests[id]!.leader,
    shelf: deckShelf(id),
    recommended: isRecommendedDeck(id),
  })),
);

export function findDeckManifest(deckId: string): DeckManifest | undefined {
  return deckManifests[deckId] ?? deckBuildManifest(deckId);
}

export function requireSupportedDeck(deckId: string): DeckManifest {
  const manifest = findDeckManifest(deckId);
  if (!manifest) throw new Error(`UNSUPPORTED_DECK: ${deckId}`);
  return manifest;
}

export function loadDeck(deckId: string): string[] {
  const manifest = requireSupportedDeck(deckId);
  return loadDeckManifest(manifest);
}

export function loadDeckManifest(manifest: DeckManifest): string[] {
  const cards = Object.entries(manifest.cards).flatMap(
    ([cardNumber, quantity]) => {
      requireKnownCard(cardNumber);
      return Array.from({ length: quantity }, () => cardNumber);
    },
  );
  const expected = manifest.deckSize ?? 50;
  if (cards.length !== expected) {
    throw new Error(
      `INVALID_DECK_SIZE: ${manifest.id} contains ${cards.length} cards, expected ${expected}`,
    );
  }
  return cards;
}

export function resolveDeck(
  deckId: string,
  customDeck?: DeckManifest,
): ResolvedDeck {
  const manifest = customDeck ?? requireSupportedDeck(deckId);
  return {
    leader: manifest.leader,
    cards: loadDeckManifest(manifest),
    seedKey: deckId,
  };
}

export function resolveMatchDecks(config: {
  p1Deck: string;
  p2Deck: string;
  p1CustomDeck?: DeckManifest;
  p2CustomDeck?: DeckManifest;
  recordedShuffles?: RecordedShuffles;
}): {
  p1: ResolvedDeck;
  p2: ResolvedDeck;
  recordedShuffles?: RecordedShuffles;
} {
  return {
    p1: resolveDeck(config.p1Deck, config.p1CustomDeck),
    p2: resolveDeck(config.p2Deck, config.p2CustomDeck),
    ...(config.recordedShuffles
      ? { recordedShuffles: config.recordedShuffles }
      : {}),
  };
}
