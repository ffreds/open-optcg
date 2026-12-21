import type { BrowserGameController, SavedMatch } from "./controller.js";

export const MATCH_IN_PROGRESS_KEY = "open-optcg.match-in-progress";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ResumableMatch {
  version: 1;
  save: SavedMatch;
  turn: number;
}

export function rememberMatch(
  storage: StorageLike,
  game: BrowserGameController,
): void {
  const active = game.activeObservation;
  if (active.phase === "finished" || active.winner !== null) {
    forgetMatch(storage);
    return;
  }
  const record: ResumableMatch = {
    version: 1,
    save: game.save(),
    turn: active.turn,
  };
  try {
    storage.setItem(MATCH_IN_PROGRESS_KEY, JSON.stringify(record));
  } catch {
    // Storage unavailable or full; match still continues in memory.
  }
}

export function forgetMatch(storage: StorageLike): void {
  try {
    storage.removeItem(MATCH_IN_PROGRESS_KEY);
  } catch {
    // Storage unavailable.
  }
}

export function resumableMatch(storage: StorageLike): ResumableMatch | null {
  let raw: string | null;
  try {
    raw = storage.getItem(MATCH_IN_PROGRESS_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isResumableMatch(parsed)) return null;
  return parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isResumableMatch(value: unknown): value is ResumableMatch {
  if (!isRecord(value)) return false;
  if (value.version !== 1 || typeof value.turn !== "number") return false;
  const save = value.save;
  if (!isRecord(save)) return false;
  if (save.version !== 1 || !Array.isArray(save.actions)) return false;
  const config = save.config;
  return (
    isRecord(config) &&
    typeof config.p1Deck === "string" &&
    typeof config.p2Deck === "string" &&
    typeof config.seed === "string" &&
    // Reject puzzle saves from other builds; their actions assume a constructed starting position.
    !("puzzleId" in config)
  );
}
