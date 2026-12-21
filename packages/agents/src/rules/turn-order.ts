import {
  LEADER_TURN_ORDER,
  TURN_ORDER_GAMES,
  TURN_ORDER_MEASURED,
  type LeaderTurnOrderRecord,
} from "./turn-order-table.js";

export { LEADER_TURN_ORDER, TURN_ORDER_GAMES, TURN_ORDER_MEASURED };
export type { LeaderTurnOrderRecord };
export type TurnOrderChoice = "first" | "second";

export const TURN_ORDER_MIN_GAMES = 100;

export const TURN_ORDER_MIN_GAP = 0.05;

export const TURN_ORDER_MIN_Z = 2;

export function secondSeatEdge(
  record: LeaderTurnOrderRecord,
): number | undefined {
  if (record.firstGames === 0 || record.secondGames === 0) return undefined;
  return (
    record.secondWins / record.secondGames -
    record.firstWins / record.firstGames
  );
}

export function secondSeatEdgeError(
  record: LeaderTurnOrderRecord,
): number | undefined {
  if (record.firstGames === 0 || record.secondGames === 0) return undefined;
  const first = record.firstWins / record.firstGames;
  const second = record.secondWins / record.secondGames;
  return Math.sqrt(
    (first * (1 - first)) / record.firstGames +
      (second * (1 - second)) / record.secondGames,
  );
}

export function leaderWantsSecond(leader: string): boolean {
  const record = LEADER_TURN_ORDER[leader];
  if (!record) return false;
  if (
    record.firstGames < TURN_ORDER_MIN_GAMES ||
    record.secondGames < TURN_ORDER_MIN_GAMES
  )
    return false;
  const edge = secondSeatEdge(record);
  const error = secondSeatEdgeError(record);
  if (edge === undefined || error === undefined) return false;
  return edge >= TURN_ORDER_MIN_GAP && edge >= TURN_ORDER_MIN_Z * error;
}

export function turnOrderChoice(leader: string): TurnOrderChoice {
  return leaderWantsSecond(leader) ? "second" : "first";
}
