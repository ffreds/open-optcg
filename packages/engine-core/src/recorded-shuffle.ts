import type { PlayerId, RecordedShuffles } from "@one-piece-sim/protocol";
import type { GameState } from "./model.js";
import { shuffle, type RngState } from "@one-piece-sim/protocol";

interface Shuffled<T> {
  items: T[];
  state: RngState;
}

function inRecordedOrder<T extends { cardNumber: string }>(
  cards: readonly T[],
  recorded: readonly string[],
): T[] {
  const left = [...cards];
  const ordered = recorded.map((cardNumber) => {
    const index = left.findIndex((card) => card.cardNumber === cardNumber);
    if (index < 0) {
      throw new Error(
        `RECORDED_SHUFFLE_MISMATCH: the recorded order names ${cardNumber}, which is not among the cards being shuffled`,
      );
    }
    return left.splice(index, 1)[0]!;
  });
  if (left.length > 0) {
    throw new Error(
      `RECORDED_SHUFFLE_MISMATCH: the recorded order names ${recorded.length} cards and ${cards.length} are being shuffled`,
    );
  }
  return ordered;
}

export function shuffleRecorded<T extends { cardNumber: string }>(
  cards: readonly T[],
  rng: RngState,
  recorded: readonly string[] | undefined,
): Shuffled<T> {
  const drawn = shuffle(cards, rng);
  return recorded
    ? { items: inRecordedOrder(cards, recorded), state: drawn.state }
    : drawn;
}

export function initialRecordedShuffles(
  recorded: RecordedShuffles | undefined,
  opening: Record<PlayerId, readonly { instanceId: string }[]>,
): GameState["recordedShuffles"] {
  if (!recorded) return undefined;
  return {
    orders: {
      p1: recorded.p1.map((order) => [...order]),
      p2: recorded.p2.map((order) => [...order]),
    },
    dealt: {
      p1: [opening.p1.map((card) => card.instanceId)],
      p2: [opening.p2.map((card) => card.instanceId)],
    },
  };
}

export function shuffleCards<
  T extends { instanceId: string; cardNumber: string },
>(state: GameState, playerId: PlayerId, cards: readonly T[]): T[] {
  const recording = state.recordedShuffles;
  const shuffled = shuffleRecorded(
    cards,
    state.rngState,
    recording?.orders[playerId][recording.dealt[playerId].length],
  );
  state.rngState = shuffled.state;
  recording?.dealt[playerId].push(
    shuffled.items.map((card) => card.instanceId),
  );
  return shuffled.items;
}
