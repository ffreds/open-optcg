import {
  autoBuildSealedDeckBest,
  sealedDeckManifest,
  type DeckManifest,
  type SealedPool,
} from "@one-piece-sim/decks";
import { seedRng, shuffle } from "@one-piece-sim/protocol";
import { openSealedPool } from "./sealed-mode.js";

export const SWISS_BOTS = 3;
export const SWISS_MAX_BOTS = 31;

function swissRounds(players: number): number {
  return Math.max(1, Math.ceil(Math.log2(players)));
}
export const BYE = -2;
export const YOU = 0;

export interface SwissPlayer {
  readonly name: string;
  readonly deck: DeckManifest;
}

export interface SwissTable {
  readonly a: number;
  readonly b: number;
  // Winning seat index, null while playing, or -1 for a double loss at the action ceiling.
  winner: number | null;
}

export interface SwissEvent {
  readonly seed: string;
  readonly expansion: string;
  readonly players: readonly SwissPlayer[];
  readonly roundCount: number;
  readonly rounds: SwissTable[][];
}

export function createSwissEvent(
  seed: string,
  pool: SealedPool,
  deck: Record<string, number>,
  bots: number = SWISS_BOTS,
): SwissEvent {
  if (!Number.isInteger(bots) || bots < 1 || bots > SWISS_MAX_BOTS)
    throw new Error(
      `A Swiss event seats 1 to ${SWISS_MAX_BOTS} AI players, not ${bots}.`,
    );
  const you: SwissPlayer = {
    name: "You",
    deck: sealedDeckManifest({ cards: deck }, pool),
  };
  const others = Array.from({ length: bots }, (_, index) => {
    const { pool: aiPool } = openSealedPool(
      `${seed}:seat-${index + 1}`,
      pool.expansion,
    );
    return {
      name: `AI player ${index + 1}`,
      deck: sealedDeckManifest(autoBuildSealedDeckBest(aiPool), aiPool),
    };
  });
  const event: SwissEvent = {
    seed,
    expansion: pool.expansion,
    roundCount: swissRounds(bots + 1),
    players: [you, ...others],
    rounds: [],
  };
  event.rounds.push(pairRound(event));
  return event;
}

/** The `expansion` a constructed event carries in place of a sealed set. */
export const CONSTRUCTED = "constructed";

/**
 * A Swiss event for decks the players brought: you with your own list, each
 * AI player with one deck from `field`, taken in order (strongest first) and
 * dealt round again if there are more seats than decks.
 */
export function createConstructedSwissEvent(
  seed: string,
  yours: DeckManifest,
  field: readonly { name: string; deck: DeckManifest }[],
  bots: number = SWISS_BOTS,
): SwissEvent {
  if (!Number.isInteger(bots) || bots < 1 || bots > SWISS_MAX_BOTS)
    throw new Error(
      `A Swiss event seats 1 to ${SWISS_MAX_BOTS} AI players, not ${bots}.`,
    );
  if (field.length === 0) throw new Error("A constructed event needs decks.");
  const others = Array.from({ length: bots }, (_, index) => {
    const entry = field[index % field.length]!;
    // Each seat gets its own deck id: the headless tables key results by the two ids.
    return {
      name: `AI ${index + 1}: ${entry.name}`,
      deck: { ...entry.deck, id: `${entry.deck.id} #ai-${index + 1}` },
    };
  });
  const event: SwissEvent = {
    seed,
    expansion: CONSTRUCTED,
    roundCount: swissRounds(bots + 1),
    players: [{ name: "You", deck: yours }, ...others],
    rounds: [],
  };
  event.rounds.push(pairRound(event));
  return event;
}

export function wins(event: SwissEvent, seat: number): number {
  return event.rounds.flat().filter((table) => table.winner === seat).length;
}

export function losses(event: SwissEvent, seat: number): number {
  return event.rounds
    .flat()
    .filter(
      (table) =>
        (table.a === seat || table.b === seat) &&
        table.winner !== null &&
        table.winner !== seat,
    ).length;
}

function opponents(event: SwissEvent, seat: number): number[] {
  return event.rounds
    .flat()
    .filter((table) => table.winner !== null && table.b !== BYE)
    .flatMap((table) =>
      table.a === seat ? [table.b] : table.b === seat ? [table.a] : [],
    );
}

function winRate(event: SwissEvent, seat: number): number {
  const played = wins(event, seat) + losses(event, seat);
  return played ? Math.max(1 / 3, wins(event, seat) / played) : 1 / 3;
}

export function opponentWinRate(event: SwissEvent, seat: number): number {
  const faced = opponents(event, seat);
  if (!faced.length) return 0;
  return (
    faced.reduce((sum, opponent) => sum + winRate(event, opponent), 0) /
    faced.length
  );
}

export function standings(event: SwissEvent): number[] {
  return event.players
    .map((_, seat) => seat)
    .sort(
      (x, y) =>
        wins(event, y) - wins(event, x) ||
        losses(event, x) - losses(event, y) ||
        opponentWinRate(event, y) - opponentWinRate(event, x) ||
        x - y,
    );
}

export function roundComplete(round: readonly SwissTable[]): boolean {
  return round.every((table) => table.winner !== null);
}

export function eventComplete(event: SwissEvent): boolean {
  return (
    event.rounds.length === event.roundCount &&
    roundComplete(event.rounds.at(-1)!)
  );
}

export function yourTable(event: SwissEvent): SwissTable {
  return event.rounds
    .at(-1)!
    .find((table) => table.a === YOU || table.b === YOU)!;
}

export function yourOpponent(event: SwissEvent): number {
  const table = yourTable(event);
  return table.a === YOU ? table.b : table.a;
}

function pairRound(event: SwissEvent): SwissTable[] {
  const round = event.rounds.length;
  const order =
    round === 0
      ? shuffle(
          event.players.map((_, seat) => seat),
          seedRng(`${event.seed}:round-1`),
        ).items
      : standings(event);
  const met = new Set(
    event.rounds
      .flat()
      .flatMap((table) => [`${table.a}:${table.b}`, `${table.b}:${table.a}`]),
  );
  const pair = (left: number[], rematches: boolean): SwissTable[] | null => {
    if (!left.length) return [];
    const [first, ...rest] = left;
    for (const other of rest) {
      if (!rematches && met.has(`${first}:${other}`)) continue;
      const tail = pair(
        rest.filter((seat) => seat !== other),
        rematches,
      );
      if (tail) return [{ a: first!, b: other, winner: null }, ...tail];
    }
    return null;
  };
  const hadBye = new Set(
    event.rounds
      .flat()
      .filter((table) => table.b === BYE)
      .map((table) => table.a),
  );
  const byes =
    order.length % 2 === 0
      ? [null]
      : [...order]
          .reverse()
          .filter((seat) => seat !== YOU)
          .sort((x, y) => Number(hadBye.has(x)) - Number(hadBye.has(y)));
  for (const rematches of [false, true]) {
    for (const bye of byes) {
      const tables = pair(
        order.filter((seat) => seat !== bye),
        rematches,
      );
      if (!tables) continue;
      return bye === null
        ? tables
        : [...tables, { a: bye, b: BYE, winner: bye }];
    }
  }
  throw new Error(`Round ${round + 1} cannot be paired.`);
}

export function recordResult(
  event: SwissEvent,
  table: SwissTable,
  winner: number,
): boolean {
  table.winner = winner;
  const current = event.rounds.at(-1)!;
  if (!roundComplete(current) || event.rounds.length >= event.roundCount)
    return false;
  event.rounds.push(pairRound(event));
  return true;
}

export function pendingAiTables(event: SwissEvent): SwissTable[] {
  return event.rounds
    .at(-1)!
    .filter(
      (table) => table.winner === null && table.a !== YOU && table.b !== YOU,
    );
}
