import {
  moduleScopes,
  policiesForDeck,
  type ModuleScope,
} from "@one-piece-sim/agents/local";
import { requireSupportedDeck } from "@one-piece-sim/decks";
import type { BenchmarkDecision, BenchmarkDeckId } from "./deck-benchmark.js";

const CENSUS_SCHEMA_VERSION = 1;

type AttributionClass = ModuleScope | "narrowed" | "generic";

const ATTRIBUTION_CLASSES: readonly AttributionClass[] = [
  "matchup",
  "deck",
  "strategy",
  "format",
  "narrowed",
  "generic",
];

interface SliceCounts {
  decisions: number;
  generic: number;
  forced: number;
}

interface DeckCensus {
  deck: BenchmarkDeckId;
  leader: string;
  decisions: number;
  byClass: Record<AttributionClass, number>;
  byModule: Record<string, number>;
  byNarrowedScope: Record<ModuleScope, number>;
  byPhase: Record<string, SliceCounts>;
  byActionType: Record<string, SliceCounts>;
  bySurface: Record<string, SliceCounts>;
  silentModules: string[];
}

export interface CensusReport {
  schemaVersion: typeof CENSUS_SCHEMA_VERSION;
  rulesVersion: string;
  configuration: {
    mode: "one-vs-all" | "all-vs-all";
    decks: BenchmarkDeckId[];
    seedsPerMatchup: number;
    seedPrefix: string;
    maxActions: number;
  };
  totals: {
    decisions: number;
    byClass: Record<AttributionClass, number>;
  };
  decks: DeckCensus[];
}

// Plain-object IPC DTO for child_process messaging, which silently serializes Map and Set to {}.
export interface CensusSnapshot {
  decks: {
    deck: BenchmarkDeckId;
    decisions: number;
    byClass: Record<AttributionClass, number>;
    byNarrowedScope: Record<ModuleScope, number>;
    byModule: Record<string, number>;
    byPhase: Record<string, SliceCounts>;
    byActionType: Record<string, SliceCounts>;
    bySurface: Record<string, SliceCounts>;
    contributors: string[];
  }[];
}

const emptyClassCounts = (): Record<AttributionClass, number> => ({
  matchup: 0,
  deck: 0,
  strategy: 0,
  format: 0,
  narrowed: 0,
  generic: 0,
});

const SCOPES: readonly ModuleScope[] = [
  "matchup",
  "deck",
  "strategy",
  "format",
];

const SCOPE_RANK: Record<ModuleScope, number> = {
  matchup: 0,
  deck: 1,
  strategy: 2,
  format: 3,
};

const emptyScopeCounts = (): Record<ModuleScope, number> => ({
  matchup: 0,
  deck: 0,
  strategy: 0,
  format: 0,
});

interface DeckAccumulator {
  decisions: number;
  byClass: Record<AttributionClass, number>;
  byNarrowedScope: Record<ModuleScope, number>;
  byModule: Map<string, number>;
  byPhase: Map<string, SliceCounts>;
  byActionType: Map<string, SliceCounts>;
  bySurface: Map<string, SliceCounts>;
  contributors: Set<string>;
}

export class AttributionCensus {
  readonly #decks = new Map<BenchmarkDeckId, DeckAccumulator>();
  readonly #scopes: Map<string, ModuleScope>;

  constructor(scopes: Map<string, ModuleScope> = moduleScopes()) {
    this.#scopes = scopes;
  }

  observe(decision: BenchmarkDecision): void {
    const deck = this.#deck(decision.deck);
    deck.decisions += 1;
    const classification = this.classify(
      decision.moduleId,
      decision.narrowedBy,
    );
    deck.byClass[classification] += 1;
    const isGeneric = classification === "generic";
    if (classification === "narrowed")
      deck.byNarrowedScope[this.narrowestScope(decision.narrowedBy)] += 1;
    if (decision.moduleId !== undefined) {
      deck.byModule.set(
        decision.moduleId,
        (deck.byModule.get(decision.moduleId) ?? 0) + 1,
      );
      for (const part of decision.moduleId.split("+"))
        deck.contributors.add(part);
    }
    for (const id of decision.narrowedBy) deck.contributors.add(id);
    const isForced = decision.candidates < 2;
    bump(deck.byPhase, decision.phase, isGeneric, isForced);
    bump(deck.byActionType, decision.actionType, isGeneric, isForced);
    bump(
      deck.bySurface,
      `${decision.phase}:${decision.actionType}`,
      isGeneric,
      isForced,
    );
  }

  // Unregistered IDs (lookahead/sequencing modules built outside registerPolicy) default to "format" rather than throwing.
  classify(
    moduleId: string | undefined,
    narrowedBy: readonly string[] = [],
  ): AttributionClass {
    if (moduleId === undefined)
      return narrowedBy.length > 0 ? "narrowed" : "generic";
    let narrowest: ModuleScope = "format";
    for (const part of moduleId.split("+")) {
      const scope = this.#scopes.get(part);
      if (scope && SCOPE_RANK[scope] < SCOPE_RANK[narrowest]) narrowest = scope;
    }
    return narrowest;
  }

  narrowestScope(ids: readonly string[]): ModuleScope {
    let narrowest: ModuleScope = "format";
    for (const id of ids) {
      const scope = this.#scopes.get(id);
      if (scope && SCOPE_RANK[scope] < SCOPE_RANK[narrowest]) narrowest = scope;
    }
    return narrowest;
  }

  merge(other: AttributionCensus): void {
    for (const [deckId, source] of other.#decks) {
      this.#fold(
        this.#deck(deckId),
        source.decisions,
        source.byClass,
        source.byNarrowedScope,
        source.byModule,
        source.byPhase,
        source.byActionType,
        source.bySurface,
        source.contributors,
      );
    }
  }

  snapshot(): CensusSnapshot {
    return {
      decks: [...this.#decks.entries()].map(([deck, accumulator]) => ({
        deck,
        decisions: accumulator.decisions,
        byClass: { ...accumulator.byClass },
        byNarrowedScope: { ...accumulator.byNarrowedScope },
        byModule: sortedRecord(accumulator.byModule),
        byPhase: sortedRecord(accumulator.byPhase),
        byActionType: sortedRecord(accumulator.byActionType),
        bySurface: sortedRecord(accumulator.bySurface),
        contributors: [...accumulator.contributors].sort(),
      })),
    };
  }

  absorb(snapshot: CensusSnapshot): void {
    for (const source of snapshot.decks) {
      this.#fold(
        this.#deck(source.deck),
        source.decisions,
        source.byClass,
        source.byNarrowedScope,
        Object.entries(source.byModule),
        Object.entries(source.byPhase),
        Object.entries(source.byActionType),
        Object.entries(source.bySurface),
        source.contributors,
      );
    }
  }

  #fold(
    target: DeckAccumulator,
    decisions: number,
    byClass: Record<AttributionClass, number>,
    byNarrowedScope: DeckAccumulator["byNarrowedScope"],
    byModule: Iterable<[string, number]>,
    byPhase: Iterable<[string, SliceCounts]>,
    byActionType: Iterable<[string, SliceCounts]>,
    bySurface: Iterable<[string, SliceCounts]>,
    contributors: Iterable<string>,
  ): void {
    target.decisions += decisions;
    for (const key of ATTRIBUTION_CLASSES) target.byClass[key] += byClass[key];
    for (const key of SCOPES)
      target.byNarrowedScope[key] += byNarrowedScope[key];
    for (const [id, count] of byModule)
      target.byModule.set(id, (target.byModule.get(id) ?? 0) + count);
    for (const [key, counts] of byPhase) add(target.byPhase, key, counts);
    for (const [key, counts] of byActionType)
      add(target.byActionType, key, counts);
    for (const [key, counts] of bySurface) add(target.bySurface, key, counts);
    for (const id of contributors) target.contributors.add(id);
  }

  report(
    configuration: CensusReport["configuration"],
    rulesVersion: string,
  ): CensusReport {
    const decks = [...this.#decks.entries()]
      .map(([deck, accumulator]) => this.#deckReport(deck, accumulator))
      .sort(
        (left, right) =>
          genericShare(right) - genericShare(left) ||
          left.deck.localeCompare(right.deck),
      );
    const byClass = emptyClassCounts();
    let decisions = 0;
    for (const deck of decks) {
      decisions += deck.decisions;
      for (const key of ATTRIBUTION_CLASSES) byClass[key] += deck.byClass[key];
    }
    return {
      schemaVersion: CENSUS_SCHEMA_VERSION,
      rulesVersion,
      configuration,
      totals: { decisions, byClass },
      decks,
    };
  }

  #deckReport(deck: BenchmarkDeckId, accumulator: DeckAccumulator): DeckCensus {
    const leader = requireSupportedDeck(deck).leader;
    const silentModules = policiesForDeck(leader)
      .map((module) => module.id)
      .filter((id) => !accumulator.contributors.has(id))
      .sort();
    return {
      deck,
      leader,
      decisions: accumulator.decisions,
      byClass: { ...accumulator.byClass },
      byNarrowedScope: { ...accumulator.byNarrowedScope },
      byModule: sortedRecord(accumulator.byModule),
      byPhase: sortedRecord(accumulator.byPhase),
      byActionType: sortedRecord(accumulator.byActionType),
      bySurface: sortedRecord(accumulator.bySurface),
      silentModules,
    };
  }

  #deck(deck: BenchmarkDeckId): DeckAccumulator {
    const existing = this.#decks.get(deck);
    if (existing) return existing;
    const created: DeckAccumulator = {
      decisions: 0,
      byClass: emptyClassCounts(),
      byNarrowedScope: emptyScopeCounts(),
      byModule: new Map(),
      bySurface: new Map(),
      byPhase: new Map(),
      byActionType: new Map(),
      contributors: new Set(),
    };
    this.#decks.set(deck, created);
    return created;
  }
}

export function genericShare(deck: DeckCensus): number {
  return deck.decisions === 0 ? 0 : deck.byClass.generic / deck.decisions;
}

export function deckPolicyShare(deck: DeckCensus): number {
  return deck.decisions === 0
    ? 0
    : (deck.byClass.deck +
        deck.byClass.matchup +
        deck.byNarrowedScope.deck +
        deck.byNarrowedScope.matchup) /
        deck.decisions;
}

export function sharedRuleShare(deck: DeckCensus): number {
  return deck.decisions === 0
    ? 0
    : (deck.byClass.strategy +
        deck.byClass.format +
        deck.byNarrowedScope.strategy +
        deck.byNarrowedScope.format) /
        deck.decisions;
}

function bump(
  slices: Map<string, SliceCounts>,
  key: string,
  isGeneric: boolean,
  isForced: boolean,
): void {
  const existing = slices.get(key) ?? emptySlice();
  existing.decisions += 1;
  if (isGeneric && !isForced) existing.generic += 1;
  if (isForced) existing.forced += 1;
  slices.set(key, existing);
}

const emptySlice = (): SliceCounts => ({
  decisions: 0,
  generic: 0,
  forced: 0,
});

function add(
  slices: Map<string, SliceCounts>,
  key: string,
  counts: SliceCounts,
): void {
  const existing = slices.get(key) ?? emptySlice();
  existing.decisions += counts.decisions;
  existing.generic += counts.generic;
  existing.forced += counts.forced;
  slices.set(key, existing);
}

function sortedRecord<T>(counts: Map<string, T>): Record<string, T> {
  return Object.fromEntries(
    [...counts.entries()].sort((left, right) =>
      left[0].localeCompare(right[0]),
    ),
  );
}
