import type {
  GameObservation,
  LegalAction,
  PlayerId,
} from "@one-piece-sim/protocol";
import { applyOfferedAction, getLegalActions, observe } from "./engine.js";
import { findOfferedAction } from "./offered-action.js";
import type { GameAction, GameState } from "./model.js";

export function toGameAction(legal: LegalAction, revision: number): GameAction {
  const { actionId } = legal;
  switch (legal.type) {
    case "mulligan-decision":
      return {
        type: "mulligan-decision",
        actionId,
        revision,
        decision: legal.decision,
      };
    case "play-card":
      return {
        type: "play-card",
        actionId,
        revision,
        cardInstanceId: legal.cardInstanceId,
      };
    case "resolve-effect":
      return {
        type: "resolve-effect",
        actionId,
        revision,
        optionId: legal.optionId,
      };
    case "attach-don":
      return {
        type: "attach-don",
        actionId,
        revision,
        targetInstanceId: legal.targetInstanceId,
      };
    case "activate-main":
      return {
        type: "activate-main",
        actionId,
        revision,
        optionId: legal.optionId,
      };
    case "attack":
      return {
        type: "attack",
        actionId,
        revision,
        attackerInstanceId: legal.attackerInstanceId,
        targetInstanceId: legal.targetInstanceId,
      };
    case "block":
      return {
        type: "block",
        actionId,
        revision,
        blockerInstanceId: legal.blockerInstanceId,
      };
    case "counter":
      return {
        type: "counter",
        actionId,
        revision,
        cardInstanceId: legal.cardInstanceId,
      };
    case "activate-counter-event":
      return {
        type: "activate-counter-event",
        actionId,
        revision,
        eventInstanceId: legal.eventInstanceId,
      };
    case "resolve-trigger":
      return {
        type: "resolve-trigger",
        actionId,
        revision,
        optionId: legal.optionId,
      };
    case "pass":
      return { type: "pass", actionId, revision };
  }
}

export function simulateAction(
  state: GameState,
  actionId: string,
  viewer: PlayerId,
  legalActions: LegalAction[] = getLegalActions(state, state.activePlayer),
): GameObservation | undefined {
  const legal = findOfferedAction(legalActions, actionId);
  if (!legal) return undefined;
  try {
    const result = applyOfferedAction(
      state,
      toGameAction(legal, state.revision),
      legal,
    );
    return observe(result.state, viewer);
  } catch {
    // Swallow simulation errors so speculative lookahead never aborts the caller's turn.
    return undefined;
  }
}

export type Simulate = (actionId: string) => GameObservation | undefined;

export interface SimulatedLine {
  readonly observation: GameObservation;
  readonly viewer: PlayerId;
  readonly decidingPlayer: PlayerId;
  advance(actionId: string): SimulatedLine | undefined;
  advanceDefault(): SimulatedLine | undefined;
}

function lineFrom(state: GameState, viewer: PlayerId): SimulatedLine {
  return {
    observation: observe(state, viewer),
    viewer,
    decidingPlayer: state.activePlayer,
    advance(actionId: string): SimulatedLine | undefined {
      const next = step(state, actionId);
      return next ? lineFrom(next, viewer) : undefined;
    },
    advanceDefault(): SimulatedLine | undefined {
      const legal = getLegalActions(state, state.activePlayer);
      const chosen = legal.find((action) => action.type === "pass") ?? legal[0];
      if (!chosen) return undefined;
      const next = step(state, chosen.actionId);
      return next ? lineFrom(next, viewer) : undefined;
    },
  };
}

function step(state: GameState, actionId: string): GameState | undefined {
  const legal = findOfferedAction(
    getLegalActions(state, state.activePlayer),
    actionId,
  );
  if (!legal) return undefined;
  try {
    return applyOfferedAction(state, toGameAction(legal, state.revision), legal)
      .state;
  } catch {
    // Simulation must never be able to break the caller's turn.
    return undefined;
  }
}

export function simulateLine(
  state: GameState,
  actionId: string,
  viewer: PlayerId,
): SimulatedLine | undefined {
  const next = step(state, actionId);
  return next ? lineFrom(next, viewer) : undefined;
}

export type Plan = (actionId: string) => SimulatedLine | undefined;

export interface SimulatingAgent {
  useSimulator(simulate: Simulate | undefined): void;
  usePlanner?(plan: Plan | undefined): void;
}

export function isSimulatingAgent(agent: object): agent is SimulatingAgent {
  return typeof (agent as SimulatingAgent).useSimulator === "function";
}
