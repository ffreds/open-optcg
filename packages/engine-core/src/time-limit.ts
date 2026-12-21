import {
  TIME_LIMIT_ADDITIONAL_TURNS,
  type PlayerId,
  type PublicEvent,
  type TimeLimit,
  type TimeLimitObservation,
  type TimeLimitProcedure,
} from "@one-piece-sim/protocol";
import type { GameState } from "./model.js";

export function initialTimeLimit(
  limit: TimeLimit | undefined,
): GameState["timeLimit"] {
  if (limit === undefined) return undefined;
  if (!Number.isInteger(limit.turns) || limit.turns < 1) {
    throw new Error(
      `INVALID_TIME_LIMIT: turns must be a positive integer, got ${String(limit.turns)}`,
    );
  }
  return { turns: limit.turns };
}

function finalTurnOf(limit: NonNullable<GameState["timeLimit"]>): number {
  return limit.turns + TIME_LIMIT_ADDITIONAL_TURNS;
}

export function noteLifeDrawn(
  state: GameState,
  events: readonly PublicEvent[],
): void {
  const limit = state.timeLimit;
  if (!limit) return;
  for (const event of events) {
    if (
      event.type === "card-moved" &&
      event.from === "life" &&
      event.to === "hand"
    ) {
      limit.lifeDrawnLast = event.playerId;
    }
  }
}

export function callTimeIfDue(state: GameState, events: PublicEvent[]): void {
  const limit = state.timeLimit;
  if (!limit || state.turn !== limit.turns) return;
  events.push({
    type: "time-called",
    turn: state.turn,
    turnPlayerId: state.turnPlayerId,
    finalTurn: finalTurnOf(limit),
  });
}

export function endOnTimeIfDue(
  state: GameState,
  events: PublicEvent[],
): boolean {
  const limit = state.timeLimit;
  if (!limit || state.turn !== finalTurnOf(limit)) return false;
  noteLifeDrawn(state, events);
  const { winner, procedure } = timeLimitWinner(state);
  limit.decidedBy = procedure;
  state.phase = "finished";
  state.winner = winner;
  state.resultReason = "time";
  events.push({
    type: "game-ended",
    winner,
    reason: "time",
    procedure,
  });
  return true;
}

function timeLimitWinner(state: GameState): {
  winner: PlayerId;
  procedure: TimeLimitProcedure;
} {
  const { p1, p2 } = state.players;
  const counts: [TimeLimitProcedure, number, number][] = [
    ["life", p1.life.length, p2.life.length],
    ["deck", p1.deck.length, p2.deck.length],
    ["characters", p1.board.length, p2.board.length],
  ];
  for (const [procedure, mine, theirs] of counts) {
    if (mine !== theirs)
      return { winner: mine > theirs ? "p1" : "p2", procedure };
  }
  const drawn = state.timeLimit?.lifeDrawnLast;
  if (drawn) return { winner: drawn, procedure: "life-drawn" };
  // Protocol has no draw when all §8.2 procedures tie and no Life was drawn, so the player ending the final turn loses.
  return {
    winner: state.turnPlayerId === "p1" ? "p2" : "p1",
    procedure: "final-turn",
  };
}

export function observeTimeLimit(
  state: GameState,
  limit: NonNullable<GameState["timeLimit"]>,
): TimeLimitObservation {
  const finalTurn = finalTurnOf(limit);
  const called = state.turn >= limit.turns;
  return {
    calledOnTurn: limit.turns,
    finalTurn,
    called,
    turnsLeft: called ? Math.max(0, finalTurn - state.turn) : null,
    decidedBy: limit.decidedBy ?? null,
  };
}
