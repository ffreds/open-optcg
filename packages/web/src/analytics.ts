import { RegistryRulesAgent, type Agent } from "@one-piece-sim/agents/local";
import { GameService } from "@one-piece-sim/engine-core";
import {
  requireSupportedDeck,
  resolveDeck,
  type DeckManifest,
} from "@one-piece-sim/decks";
import type {
  GameResultReason,
  PlayerId,
  PublicEvent,
} from "@one-piece-sim/protocol";

const ANALYTICS_REPORT_VERSION = 1;
export const DEFAULT_MAX_ACTIONS = 800;
export type Seat = "first" | "second";

export interface AnalyticsGame {
  firstDeck: string;
  secondDeck: string;
  seed: string;
  winner: Seat | null;
  reason: GameResultReason | null;
  turns: number;
  actions: number;
  cardsUsed: Record<Seat, readonly string[]>;
  cardsPlayed?: Record<Seat, readonly string[]>;
  cardsCountered?: Record<Seat, readonly string[]>;
  cardsHeld?: Record<Seat, readonly string[]>;
  actionIds?: readonly string[];
}

export interface CardImpact {
  cardNumber: string;
  gamesUsed: number;
  winsUsed: number;
  winRateUsed: number;
  gamesUnused: number;
  winsUnused: number;
  winRateUnused: number;
  delta: number;
  gamesPlayed?: number;
  gamesCountered?: number;
  winsPlayed?: number;
  winsCountered?: number;
  gamesHeld?: number;
  gamesUsedWhenHeld?: number;
}

export interface MatchupRecord {
  firstDeck: string;
  secondDeck: string;
  games: number;
  firstWins: number;
  secondWins: number;
  unfinished: number;
  firstWinRate: number | null;
  averageTurns: number;
  averageActions: number;
  decidedByLife: number;
  decidedByDeckOut: number;
  cards: Record<Seat, CardImpact[]>;
}

export interface AnalyticsReport {
  version: typeof ANALYTICS_REPORT_VERSION;
  createdAt: string;
  rulesVersion: string;
  seedPrefix: string;
  seedsPerMatchup: number;
  maxActions: number;
  decks: string[];
  matchups: MatchupRecord[];
}

export type MatrixBand =
  "cold-3" | "cold-2" | "cold-1" | "warm-1" | "warm-2" | "warm-3" | "empty";

export function winRateBand(winRate: number | null): MatrixBand {
  if (winRate === null) return "empty";
  if (winRate >= 0.65) return "warm-3";
  if (winRate >= 0.575) return "warm-2";
  if (winRate >= 0.5) return "warm-1";
  if (winRate >= 0.425) return "cold-1";
  if (winRate >= 0.35) return "cold-2";
  return "cold-3";
}

export function winRateRange(
  wins: number,
  decided: number,
): { low: number; high: number } | null {
  if (decided === 0) return null;
  const z = 1.96;
  const p = wins / decided;
  const z2n = (z * z) / decided;
  const centre = (p + z2n / 2) / (1 + z2n);
  const half =
    (z * Math.sqrt((p * (1 - p)) / decided + z2n / (4 * decided))) / (1 + z2n);
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

export interface AnalyticsMatchup {
  firstDeck: string;
  secondDeck: string;
  seed: string;
  maxActions?: number;
  customDecks?: Readonly<Record<string, DeckManifest>>;
  agents?: Partial<Record<"first" | "second", Agent>>;
  recordActions?: boolean;
}

export function matchupSeed(
  prefix: string,
  firstDeck: string,
  secondDeck: string,
  index: number,
): string {
  return `${prefix}-${firstDeck}-${secondDeck}-${index}`;
}

export async function playAnalyticsGame(
  matchup: AnalyticsMatchup,
): Promise<AnalyticsGame> {
  const { firstDeck, secondDeck, seed } = matchup;
  const maxActions = matchup.maxActions ?? DEFAULT_MAX_ACTIONS;
  const custom = matchup.customDecks ?? {};
  const service = new GameService();
  let observation = service.create({
    p1: resolveDeck(firstDeck, custom[firstDeck]),
    p2: resolveDeck(secondDeck, custom[secondDeck]),
    seed,
    startingPlayer: "p1",
  });
  const agents: Record<PlayerId, Agent> = {
    p1:
      matchup.agents?.first ??
      new RegistryRulesAgent(leaderOf(firstDeck, custom)),
    p2:
      matchup.agents?.second ??
      new RegistryRulesAgent(leaderOf(secondDeck, custom)),
  };
  let actions = 0;
  const actionIds: string[] = [];
  const held: Record<PlayerId, Set<string>> = { p1: new Set(), p2: new Set() };
  while (observation.phase !== "finished" && actions < maxActions) {
    if (observation.phase !== "mulligan")
      for (const card of observation.self.hand)
        held[observation.activePlayer].add(card.cardNumber);
    const action =
      await agents[observation.activePlayer].chooseAction(observation);
    observation = service.act(
      observation.gameId,
      observation.revision,
      action.actionId,
    );
    actions += 1;
    if (matchup.recordActions) actionIds.push(action.actionId);
  }
  const decided =
    observation.phase === "finished" && observation.winner !== null;
  const used = cardsUsed(observation.publicEvents);
  const played = cardsUsed(observation.publicEvents, PLAY_EVENTS);
  const countered = cardsUsed(observation.publicEvents, ["counter-used"]);
  return {
    firstDeck,
    secondDeck,
    seed,
    winner: decided ? (observation.winner === "p1" ? "first" : "second") : null,
    reason: decided ? observation.resultReason : null,
    turns: observation.turn,
    actions,
    cardsUsed: { first: used.p1, second: used.p2 },
    cardsPlayed: { first: played.p1, second: played.p2 },
    cardsCountered: { first: countered.p1, second: countered.p2 },
    cardsHeld: { first: [...held.p1].sort(), second: [...held.p2].sort() },
    ...(matchup.recordActions ? { actionIds } : {}),
  };
}

function leaderOf(
  deckId: string,
  custom: Readonly<Record<string, DeckManifest>>,
): string {
  return (custom[deckId] ?? requireSupportedDeck(deckId)).leader;
}

const PLAY_EVENTS = ["card-played", "stage-played", "event-activated"] as const;
const USE_EVENTS = [...PLAY_EVENTS, "counter-used"] as const;

function cardsUsed(
  events: readonly PublicEvent[],
  types: readonly (typeof USE_EVENTS)[number][] = USE_EVENTS,
): Record<PlayerId, string[]> {
  const seen: Record<PlayerId, Set<string>> = { p1: new Set(), p2: new Set() };
  for (const event of events) {
    if ((types as readonly string[]).includes(event.type))
      seen[(event as { playerId: PlayerId }).playerId].add(
        (event as { cardNumber: string }).cardNumber,
      );
  }
  return { p1: [...seen.p1].sort(), p2: [...seen.p2].sort() };
}

export interface SampleSlot {
  deck: string;
  seat: Seat;
}

export interface SampleGame {
  firstDeck: string;
  secondDeck: string;
  seed: string;
  winner: Seat;
  order: number;
  actionIds: readonly string[];
}

function sampleSlotKey(slot: SampleSlot): string {
  return `${slot.seat}|${slot.deck}`;
}

export function sampleSlotOf(game: {
  firstDeck: string;
  secondDeck: string;
  winner: Seat | null;
}): SampleSlot | null {
  if (game.winner === null) return null;
  return {
    deck: game.winner === "first" ? game.firstDeck : game.secondDeck,
    seat: game.winner,
  };
}

export function sampleSlots(self: string, opponent: string): SampleSlot[] {
  const decks = self === opponent ? [self] : [self, opponent];
  return decks.flatMap((deck) =>
    (["first", "second"] as const).map((seat) => ({ deck, seat })),
  );
}

export function offerSample(
  samples: Map<string, SampleGame>,
  game: SampleGame,
): boolean {
  const slot = sampleSlotOf(game);
  if (!slot) return false;
  const key = sampleSlotKey(slot);
  const held = samples.get(key);
  if (held && held.order <= game.order) return false;
  samples.set(key, game);
  return true;
}

export function sampleContents(
  samples: readonly SampleGame[],
  self: string,
  opponent: string,
): {
  filled: Array<{ slot: SampleSlot; game: SampleGame }>;
  missing: SampleSlot[];
} {
  const bySlot = new Map<string, SampleGame>();
  for (const game of samples) offerSample(bySlot, game);
  const filled: Array<{ slot: SampleSlot; game: SampleGame }> = [];
  const missing: SampleSlot[] = [];
  for (const slot of sampleSlots(self, opponent)) {
    const game = bySlot.get(sampleSlotKey(slot));
    if (game) filled.push({ slot, game });
    else missing.push(slot);
  }
  return { filled, missing };
}

export interface SummarizeOptions {
  decks?: readonly string[];
  rulesVersion?: string;
  seedPrefix?: string;
  seedsPerMatchup?: number;
  maxActions?: number;
  createdAt?: string;
}

export function summarizeGames(
  games: readonly AnalyticsGame[],
  options: SummarizeOptions = {},
): AnalyticsReport {
  const decks =
    options.decks ??
    [
      ...new Set(games.flatMap((game) => [game.firstDeck, game.secondDeck])),
    ].sort();
  const pairs = [
    ...new Set(games.map((game) => `${game.firstDeck}|${game.secondDeck}`)),
  ];
  return {
    version: ANALYTICS_REPORT_VERSION,
    createdAt: options.createdAt ?? new Date().toISOString(),
    rulesVersion: options.rulesVersion ?? "current",
    seedPrefix: options.seedPrefix ?? "analytics",
    seedsPerMatchup: options.seedsPerMatchup ?? 0,
    maxActions: options.maxActions ?? DEFAULT_MAX_ACTIONS,
    decks: [...decks],
    matchups: pairs.map((pair) => {
      const [firstDeck, secondDeck] = pair.split("|") as [string, string];
      return summarizeMatchup(games, firstDeck, secondDeck);
    }),
  };
}

function summarizeMatchup(
  games: readonly AnalyticsGame[],
  firstDeck: string,
  secondDeck: string,
): MatchupRecord {
  const played = games.filter(
    (game) => game.firstDeck === firstDeck && game.secondDeck === secondDeck,
  );
  const decided = played.filter((game) => game.winner !== null);
  const firstWins = decided.filter((game) => game.winner === "first").length;
  return {
    firstDeck,
    secondDeck,
    games: played.length,
    firstWins,
    secondWins: decided.length - firstWins,
    unfinished: played.length - decided.length,
    firstWinRate: rate(firstWins, decided.length),
    averageTurns: average(played.map((game) => game.turns)),
    averageActions: average(played.map((game) => game.actions)),
    decidedByLife: played.filter((game) => game.reason === "life").length,
    decidedByDeckOut: played.filter((game) => game.reason === "deck-exhaustion")
      .length,
    cards: {
      first: cardImpact(played, "first"),
      second: cardImpact(played, "second"),
    },
  };
}

function cardImpact(games: readonly AnalyticsGame[], seat: Seat): CardImpact[] {
  const decided = games.filter((game) => game.winner !== null);
  const tracked = decided.every((game) => game.cardsHeld !== undefined);
  const cardNumbers = [
    ...new Set(
      decided.flatMap((game) => [
        ...game.cardsUsed[seat],
        ...(game.cardsHeld?.[seat] ?? []),
      ]),
    ),
  ].sort();
  return cardNumbers.map((cardNumber) => {
    const used = decided.filter((game) =>
      game.cardsUsed[seat].includes(cardNumber),
    );
    const unused = decided.filter(
      (game) => !game.cardsUsed[seat].includes(cardNumber),
    );
    const winsUsed = used.filter((game) => game.winner === seat).length;
    const winsUnused = unused.filter((game) => game.winner === seat).length;
    const winRateUsed = rate(winsUsed, used.length) ?? 0;
    const winRateUnused = rate(winsUnused, unused.length) ?? 0;
    const held = decided.filter((game) =>
      game.cardsHeld?.[seat].includes(cardNumber),
    );
    const played = used.filter((game) =>
      game.cardsPlayed?.[seat].includes(cardNumber),
    );
    const countered = used.filter((game) =>
      game.cardsCountered?.[seat].includes(cardNumber),
    );
    return {
      cardNumber,
      gamesUsed: used.length,
      winsUsed,
      winRateUsed,
      gamesUnused: unused.length,
      winsUnused,
      winRateUnused,
      delta: round(winRateUsed - winRateUnused),
      ...(tracked
        ? {
            gamesPlayed: played.length,
            winsPlayed: played.filter((game) => game.winner === seat).length,
            gamesCountered: countered.length,
            winsCountered: countered.filter((game) => game.winner === seat)
              .length,
            gamesHeld: held.length,
            gamesUsedWhenHeld: held.filter((game) =>
              game.cardsUsed[seat].includes(cardNumber),
            ).length,
          }
        : {}),
    };
  });
}

export function matchupRecord(
  report: AnalyticsReport,
  firstDeck: string,
  secondDeck: string,
): MatchupRecord {
  return (
    report.matchups.find(
      (record) =>
        record.firstDeck === firstDeck && record.secondDeck === secondDeck,
    ) ?? summarizeMatchup([], firstDeck, secondDeck)
  );
}

export interface HeadToHead {
  selfDeck: string;
  opponentDeck: string;
  mirror: boolean;
  games: number;
  selfWins: number;
  opponentWins: number;
  unfinished: number;
  winRate: number | null;
  onPlay: number | null;
  onDraw: number | null;
  turnOrderSwing: number | null;
  averageTurns: number;
  decidedByLife: number;
  decidedByDeckOut: number;
  cards: { self: CardImpact[]; opponent: CardImpact[] };
}

export function headToHead(
  report: AnalyticsReport,
  selfDeck: string,
  opponentDeck: string,
): HeadToHead {
  const forward = matchupRecord(report, selfDeck, opponentDeck);
  const mirror = selfDeck === opponentDeck;
  if (mirror) {
    const onPlay = forward.firstWinRate;
    return {
      selfDeck,
      opponentDeck,
      mirror,
      games: forward.games,
      selfWins: forward.firstWins,
      opponentWins: forward.secondWins,
      unfinished: forward.unfinished,
      winRate: onPlay,
      onPlay,
      onDraw: onPlay === null ? null : round(1 - onPlay),
      turnOrderSwing: onPlay === null ? null : round(onPlay - (1 - onPlay)),
      averageTurns: forward.averageTurns,
      decidedByLife: forward.decidedByLife,
      decidedByDeckOut: forward.decidedByDeckOut,
      cards: { self: forward.cards.first, opponent: forward.cards.second },
    };
  }
  const reverse = matchupRecord(report, opponentDeck, selfDeck);
  const selfWins = forward.firstWins + reverse.secondWins;
  const opponentWins = forward.secondWins + reverse.firstWins;
  const onPlay = forward.firstWinRate;
  const onDraw =
    reverse.firstWinRate === null ? null : round(1 - reverse.firstWinRate);
  return {
    selfDeck,
    opponentDeck,
    mirror,
    games: forward.games + reverse.games,
    selfWins,
    opponentWins,
    unfinished: forward.unfinished + reverse.unfinished,
    winRate: rate(selfWins, selfWins + opponentWins),
    onPlay,
    onDraw,
    turnOrderSwing:
      onPlay === null || onDraw === null ? null : round(onPlay - onDraw),
    averageTurns: weightedAverage([
      [forward.averageTurns, forward.games],
      [reverse.averageTurns, reverse.games],
    ]),
    decidedByLife: forward.decidedByLife + reverse.decidedByLife,
    decidedByDeckOut: forward.decidedByDeckOut + reverse.decidedByDeckOut,
    cards: {
      self: mergeCardImpact(forward.cards.first, reverse.cards.second),
      opponent: mergeCardImpact(forward.cards.second, reverse.cards.first),
    },
  };
}

export function mergeCardImpact(
  ...lists: ReadonlyArray<readonly CardImpact[]>
): CardImpact[] {
  const totals = new Map<string, CardImpact>();
  for (const card of lists.flat()) {
    const running = totals.get(card.cardNumber);
    if (!running) {
      totals.set(card.cardNumber, { ...card });
      continue;
    }
    const {
      gamesPlayed,
      winsPlayed,
      gamesCountered,
      winsCountered,
      gamesHeld,
      gamesUsedWhenHeld,
      ...rest
    } = running;
    totals.set(card.cardNumber, {
      ...rest,
      gamesUsed: running.gamesUsed + card.gamesUsed,
      winsUsed: running.winsUsed + card.winsUsed,
      gamesUnused: running.gamesUnused + card.gamesUnused,
      winsUnused: running.winsUnused + card.winsUnused,
      // Omit held/use-split counts unless all pooled records tracked them; treating missing as 0 would skew rates.
      ...(gamesHeld === undefined || card.gamesHeld === undefined
        ? {}
        : {
            gamesPlayed: (gamesPlayed ?? 0) + (card.gamesPlayed ?? 0),
            winsPlayed: (winsPlayed ?? 0) + (card.winsPlayed ?? 0),
            gamesCountered: (gamesCountered ?? 0) + (card.gamesCountered ?? 0),
            winsCountered: (winsCountered ?? 0) + (card.winsCountered ?? 0),
            gamesHeld: gamesHeld + card.gamesHeld,
            gamesUsedWhenHeld:
              (gamesUsedWhenHeld ?? 0) + (card.gamesUsedWhenHeld ?? 0),
          }),
    });
  }
  return [...totals.values()]
    .map((card) => {
      const winRateUsed = rate(card.winsUsed, card.gamesUsed) ?? 0;
      const winRateUnused = rate(card.winsUnused, card.gamesUnused) ?? 0;
      return {
        ...card,
        winRateUsed,
        winRateUnused,
        delta: round(winRateUsed - winRateUnused),
      };
    })
    .sort((left, right) => left.cardNumber.localeCompare(right.cardNumber));
}

export function usageRows(cards: readonly CardImpact[]): CardImpact[] {
  return [...cards].sort((left, right) => right.gamesUsed - left.gamesUsed);
}

export const MIN_CARD_HELD_GAMES = 10;

const MAX_STUCK_USE_RATE = 0.5;

export function useWhenHeld(card: CardImpact): number | null {
  if (card.gamesHeld === undefined || card.gamesUsedWhenHeld === undefined)
    return null;
  return rate(card.gamesUsedWhenHeld, card.gamesHeld);
}

export function stuckRows(cards: readonly CardImpact[]): CardImpact[] {
  return cards
    .filter(
      (card) =>
        (card.gamesHeld ?? 0) >= MIN_CARD_HELD_GAMES &&
        (useWhenHeld(card) ?? 1) < MAX_STUCK_USE_RATE,
    )
    .sort(
      (left, right) =>
        useWhenHeld(left)! - useWhenHeld(right)! ||
        right.gamesHeld! - left.gamesHeld!,
    );
}

function rate(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : round(numerator / denominator);
}

function round(value: number): number {
  return Number(value.toFixed(4));
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return Number((sum(values) / values.length).toFixed(2));
}

function weightedAverage(parts: ReadonlyArray<[number, number]>): number {
  const games = sum(parts.map(([, count]) => count));
  if (games === 0) return 0;
  return Number(
    (sum(parts.map(([value, count]) => value * count)) / games).toFixed(2),
  );
}
