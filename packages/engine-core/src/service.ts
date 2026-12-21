import type {
  LegalAction,
  PlayerId,
  RecordedShuffles,
  ResolvedDeck,
  TimeLimit,
} from "@one-piece-sim/protocol";
import {
  applyOfferedAction,
  cloneTransitionEvent,
  createGame,
  getLegalActions,
  notifyCallbacks,
  observe,
  type Callback,
  type GameTransitionEvent,
} from "./engine.js";
import { EngineError } from "./errors.js";
import { assertGameStateInvariants } from "./invariants.js";
import { findOfferedAction } from "./offered-action.js";
import type { GameState } from "./model.js";
import {
  describeStampMismatch,
  rulesStamp,
  type RulesStamp,
} from "./provenance.js";
import {
  simulateAction,
  simulateLine,
  toGameAction,
  type Plan,
  type Simulate,
} from "./simulate.js";

export interface SavedGame {
  rules: RulesStamp;
  state: GameState;
}

export class GameService {
  readonly #games = new Map<string, GameState>();
  // Cache keyed by GameState reference; valid only because GameService never mutates a stored GameState in place.
  readonly #legal = new Map<
    string,
    { state: GameState; actions: LegalAction[] }
  >();
  readonly #callbacks: readonly Callback<GameTransitionEvent>[];
  #sequence = 0;

  constructor(options?: {
    callbacks?: readonly Callback<GameTransitionEvent>[];
  }) {
    this.#callbacks = options?.callbacks ?? [];
  }

  create(params: {
    p1: ResolvedDeck;
    p2: ResolvedDeck;
    seed: string;
    seedMode?: "seat" | "matchup";
    startingPlayer?: PlayerId | "random";
    timeLimit?: TimeLimit;
    recordedShuffles?: RecordedShuffles;
  }) {
    const gameId = `g-${++this.#sequence}`;
    const state = createGame({ gameId, ...params });
    this.#games.set(gameId, state);
    return this.observeActive(gameId, state);
  }

  observe(gameId: string, playerId: PlayerId) {
    const state = this.requireGame(gameId);
    return playerId === state.activePlayer
      ? this.observeActive(gameId, state)
      : observe(state, playerId);
  }

  simulate(gameId: string, playerId: PlayerId, actionId: string) {
    const state = this.requireGame(gameId);
    return simulateAction(
      state,
      actionId,
      playerId,
      this.legalActions(gameId, state),
    );
  }

  simulatorFor(gameId: string, playerId: PlayerId): Simulate {
    return (actionId) => this.simulate(gameId, playerId, actionId);
  }

  plannerFor(gameId: string, playerId: PlayerId): Plan {
    return (actionId) =>
      simulateLine(this.requireGame(gameId), actionId, playerId);
  }

  act(gameId: string, revision: number, actionId: string) {
    const state = this.requireGame(gameId);
    const legal = findOfferedAction(this.legalActions(gameId, state), actionId);
    if (!legal) {
      throw new EngineError("ILLEGAL_ACTION", `Unknown action: ${actionId}`);
    }
    const action = toGameAction(legal, revision);
    const result = applyOfferedAction(state, action, legal);
    this.#games.set(gameId, result.state);
    notifyCallbacks(
      this.#callbacks,
      {
        previousState: state,
        action,
        legalAction: legal,
        result,
      },
      cloneTransitionEvent,
    );
    return this.observeActive(gameId, result.state);
  }

  save(gameId: string): SavedGame {
    return { rules: rulesStamp(), state: this.requireGame(gameId) };
  }

  restore(saved: { rules?: RulesStamp; state: GameState }) {
    const mismatch = saved.rules
      ? describeStampMismatch(saved.rules)
      : "The save carries no rules stamp.";
    if (mismatch) throw new EngineError("INCOMPATIBLE_SAVE", mismatch);
    const { state } = saved;
    assertGameStateInvariants(state);
    if (this.#games.has(state.gameId)) {
      throw new EngineError(
        "ILLEGAL_ACTION",
        `Game ${state.gameId} is already running here.`,
      );
    }
    this.#games.set(state.gameId, state);
    const sequence = /^g-(\d+)$/.exec(state.gameId)?.[1];
    if (sequence) this.#sequence = Math.max(this.#sequence, Number(sequence));
    return this.observeActive(state.gameId, state);
  }

  private observeActive(gameId: string, state: GameState) {
    return observe(
      state,
      state.activePlayer,
      undefined,
      this.legalActions(gameId, state),
    );
  }

  private legalActions(gameId: string, state: GameState): LegalAction[] {
    const cached = this.#legal.get(gameId);
    if (cached && cached.state === state) return cached.actions;
    const actions = getLegalActions(state, state.activePlayer);
    this.#legal.set(gameId, { state, actions });
    return actions;
  }

  private requireGame(gameId: string): GameState {
    const state = this.#games.get(gameId);
    if (!state)
      throw new EngineError("ILLEGAL_ACTION", `Unknown game: ${gameId}`);
    return state;
  }
}
