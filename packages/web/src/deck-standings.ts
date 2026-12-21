export interface DeckStanding {
  winRate: number;
  games: number;
}

export interface DeckStandings {
  model: string;
  decks: Readonly<Record<string, DeckStanding>>;
  builds?: Readonly<Record<string, DeckStanding>>;
  buildField?: readonly string[];
}

declare const __DECK_STANDINGS__: DeckStandings | null;

export function builtInDeckStandings(): DeckStandings | null {
  return typeof __DECK_STANDINGS__ !== "undefined" ? __DECK_STANDINGS__ : null;
}

export function parseDeckStandings(text: string): DeckStandings {
  const raw = JSON.parse(text) as unknown;
  if (
    !raw ||
    typeof raw !== "object" ||
    !("decks" in raw) ||
    !raw.decks ||
    typeof raw.decks !== "object"
  ) {
    throw new Error("deck-standings.json has no `decks` object");
  }
  const decks = wellFormedRates(raw.decks);
  const model =
    "model" in raw && typeof raw.model === "string" ? raw.model : "?";
  const builds =
    "builds" in raw && raw.builds && typeof raw.builds === "object"
      ? wellFormedRates(raw.builds)
      : undefined;
  const buildField =
    "buildField" in raw && Array.isArray(raw.buildField)
      ? (raw.buildField as unknown[]).filter(
          (id): id is string => typeof id === "string",
        )
      : undefined;
  return {
    model,
    decks,
    ...(builds ? { builds } : {}),
    ...(builds && buildField ? { buildField } : {}),
  };
}

function wellFormedRates(raw: object): Record<string, DeckStanding> {
  const rates: Record<string, DeckStanding> = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const { winRate, games } = entry as Partial<DeckStanding>;
    if (
      typeof winRate !== "number" ||
      !Number.isFinite(winRate) ||
      winRate < 0 ||
      winRate > 1 ||
      typeof games !== "number" ||
      !(games > 0)
    ) {
      continue;
    }
    rates[id] = { winRate, games };
  }
  return rates;
}

export function orderByWinRate(
  deckIds: readonly string[],
  standings: DeckStandings | null,
): string[] {
  if (!standings) return [...deckIds];
  const rate = (deckId: string): number | undefined =>
    Object.hasOwn(standings.decks, deckId)
      ? standings.decks[deckId]!.winRate
      : undefined;
  const ranked = deckIds.filter((deckId) => rate(deckId) !== undefined);
  const unranked = deckIds.filter((deckId) => rate(deckId) === undefined);
  ranked.sort((left, right) => rate(right)! - rate(left)!);
  return [...ranked, ...unranked];
}
