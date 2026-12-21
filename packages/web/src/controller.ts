import {
  GameService,
  describeStampMismatch,
  rulesStamp,
  type RulesStamp,
} from "@one-piece-sim/engine-core";
import { resolveMatchDecks, type DeckManifest } from "@one-piece-sim/decks";
import {
  STANDARD_TIME_LIMIT,
  type GameObservation,
  type PlayerId,
  type PublicEvent,
  type RecordedShuffles,
  type TimeLimit,
} from "@one-piece-sim/protocol";

export type ControllerKind =
  | "human"
  | "rules"
  // Never started by the web app, but required to load and replay traces from pnpm matchup:llm.
  | "llm"
  | "random"
  | "first"
  | "scorer";

export interface MatchConfig {
  p1Deck: string;
  p2Deck: string;
  p1CustomDeck?: DeckManifest;
  p2CustomDeck?: DeckManifest;
  p1Dossier?: string;
  p2Dossier?: string;
  p1Controller: ControllerKind;
  p2Controller: ControllerKind;
  seed: string;
  seedMode?: "matchup";
  startingPlayer: PlayerId | "random";
  // Optional for legacy saves/traces; leave undefined on load so pre-timer games replay untimed.
  timeLimit?: TimeLimit;
  recordedShuffles?: RecordedShuffles;
}

export function newLocalMatch(
  config: Omit<MatchConfig, "timeLimit">,
): MatchConfig {
  return { ...config, timeLimit: { ...STANDARD_TIME_LIMIT } };
}

export interface TraceCheckpoint {
  revision: number;
  actionId: string;
  turn: number;
  player: PlayerId;
  stateHash: string;
  // Per-action event delta (not cumulative), projected through a single fixed seat for the match.
  events: readonly PublicEvent[];
}

export interface SavedMatch {
  version: 1;
  config: MatchConfig;
  actions: readonly string[];
  // Optional when loading unstamped legacy saves/traces; always populated when exporting.
  rules?: RulesStamp;
}

export interface MatchTrace extends SavedMatch {
  initialEvents: readonly PublicEvent[];
  checkpoints: readonly TraceCheckpoint[];
}

export class BrowserGameController {
  #service = new GameService();
  #activeObservation: GameObservation;
  #actions: string[] = [];
  #checkpoints: TraceCheckpoint[] = [];
  #initialEvents: readonly PublicEvent[] = [];
  // Pin one viewer seat for the match; slicing deltas across varying active-player observe() views corrupts logs after private looks.
  readonly #eventViewer: PlayerId;
  #seenEvents = 0;

  constructor(readonly config: MatchConfig) {
    const humans = (["p1", "p2"] as const).filter(
      (player) => config[`${player}Controller`] === "human",
    );
    this.#eventViewer = humans.length === 1 ? humans[0]! : "p1";
    this.#activeObservation = this.#createGame();
    this.#initialEvents = structuredClone(this.#viewerEvents());
    this.#seenEvents = this.#initialEvents.length;
  }

  static load(saved: SavedMatch): BrowserGameController {
    const controller = new BrowserGameController(saved.config);
    try {
      for (const actionId of saved.actions) controller.act(actionId);
    } catch (error) {
      const mismatch = describeStampMismatch(saved.rules);
      if (mismatch) {
        throw new Error(
          `${mismatch} Replay stopped after ${String(controller.#actions.length)} of ${String(saved.actions.length)} actions. Nothing is wrong with the file -- it records a game this build can no longer replay exactly.`,
          { cause: error },
        );
      }
      throw error;
    }
    return controller;
  }

  get activeObservation(): GameObservation {
    return structuredClone(this.#activeObservation);
  }

  get canUndo(): boolean {
    return this.#actions.length > 0;
  }

  get latestActionEvents(): readonly PublicEvent[] {
    return structuredClone(this.#checkpoints.at(-1)?.events ?? []);
  }

  observe(playerId: PlayerId): GameObservation {
    return this.#service.observe(this.#activeObservation.gameId, playerId);
  }

  act(actionId: string): GameObservation {
    const before = this.#activeObservation;
    const next = this.#service.act(before.gameId, before.revision, actionId);
    this.#activeObservation = next;
    this.#actions.push(actionId);
    const log = this.#viewerEvents();
    this.#checkpoints.push({
      revision: next.revision,
      actionId,
      turn: before.turn,
      player: before.activePlayer,
      stateHash: next.stateHash,
      events: structuredClone(log.slice(this.#seenEvents)),
    });
    this.#seenEvents = log.length;
    return this.activeObservation;
  }

  undo(): GameObservation {
    if (!this.canUndo) return this.activeObservation;
    return this.rewindTo(this.#actions.length - 1);
  }

  rewindTo(actionCount: number): GameObservation {
    const actions = this.#actions.slice(0, Math.max(0, actionCount));
    this.#service = new GameService();
    this.#activeObservation = this.#createGame();
    this.#initialEvents = structuredClone(this.#viewerEvents());
    this.#seenEvents = this.#initialEvents.length;
    this.#actions = [];
    this.#checkpoints = [];
    for (const actionId of actions) this.act(actionId);
    return this.activeObservation;
  }

  save(): SavedMatch {
    return {
      version: 1,
      config: structuredClone(this.config),
      actions: [...this.#actions],
      rules: rulesStamp(),
    };
  }

  trace(): MatchTrace {
    return {
      ...this.save(),
      initialEvents: structuredClone(this.#initialEvents),
      checkpoints: structuredClone(this.#checkpoints),
    };
  }

  #viewerEvents(): readonly PublicEvent[] {
    return this.#service.observe(
      this.#activeObservation.gameId,
      this.#eventViewer,
    ).publicEvents;
  }

  #createGame(): GameObservation {
    if ("puzzleId" in this.config) {
      throw new Error(
        "UNKNOWN_PUZZLE: this trace is a puzzle attempt, and this build has no puzzle mode",
      );
    }
    return this.#service.create({
      ...resolveMatchDecks(this.config),
      seed: this.config.seed,
      ...(this.config.seedMode ? { seedMode: this.config.seedMode } : {}),
      startingPlayer: this.config.startingPlayer,
      ...(this.config.timeLimit ? { timeLimit: this.config.timeLimit } : {}),
    });
  }
}
