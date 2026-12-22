/**
 * How the opponent's moves reach the player, kept per browser.
 *
 * "log" reports each move in the inert panel a watcher gets, beside the board,
 * and the game goes straight on; "popup" stops on a dialog that waits for OK.
 * The pace is how long the board rests on one move before the next is asked
 * for.
 */
export type OpponentMovesMode = "log" | "popup";

export const OPPONENT_PACES: readonly { label: string; ms: number }[] = [
  { label: "Fast", ms: 150 },
  { label: "Normal", ms: 420 },
  { label: "Slow", ms: 900 },
];

const MODE_KEY = "open-optcg.opponent-moves";
const PACE_KEY = "open-optcg.opponent-pace";

function read(key: string, storage: Storage | null): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string, storage: Storage | null): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // A browser that keeps nothing still plays; the choice lasts the page.
  }
}

function defaultStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export function opponentMovesMode(
  storage: Storage | null = defaultStorage(),
): OpponentMovesMode {
  return read(MODE_KEY, storage) === "popup" ? "popup" : "log";
}

export function setOpponentMovesMode(
  mode: OpponentMovesMode,
  storage: Storage | null = defaultStorage(),
): void {
  write(MODE_KEY, mode, storage);
}

export function opponentPaceMs(
  storage: Storage | null = defaultStorage(),
): number {
  const saved = Number(read(PACE_KEY, storage));
  return OPPONENT_PACES.some((pace) => pace.ms === saved)
    ? saved
    : OPPONENT_PACES[1]!.ms;
}

export function cycleOpponentPace(
  storage: Storage | null = defaultStorage(),
): number {
  const index = OPPONENT_PACES.findIndex(
    (pace) => pace.ms === opponentPaceMs(storage),
  );
  const next = OPPONENT_PACES[(index + 1) % OPPONENT_PACES.length]!.ms;
  write(PACE_KEY, String(next), storage);
  return next;
}

export function opponentPaceLabel(ms: number): string {
  return OPPONENT_PACES.find((pace) => pace.ms === ms)?.label ?? "Normal";
}
