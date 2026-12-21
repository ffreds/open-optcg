/**
 * One OPlayTCG match, followed frame by frame: the ticket and welcome that
 * describe it, the newest state, and the decisions the bridge made in it.
 *
 * Transport-free so it can be driven by a browser page (`play.ts`), a test,
 * or anything else that can hand it the socket's frames and send its intents.
 */
import type { Decision } from "../table-bridge/decide-core.js";
import type { SimMove, TableSnapshot } from "../table-bridge/snapshot.js";
import {
  openDecision,
  type OplayCard,
  type OplayDecision,
  type OplayIntent,
  type OplaySeat,
  type OplayState,
  type OplayTicket,
  type OplayWelcome,
} from "./protocol.js";
import {
  fallbackIntent,
  oplayIntent,
  pendingCandidates,
  tableSnapshot,
  type OplayMatch,
} from "./table.js";

export interface Decide {
  decide(snapshot: TableSnapshot): Promise<Decision>;
}

export interface SessionOptions {
  decider: Decide;
  /** Sends one raw frame on the match socket. */
  send: (frame: string) => Promise<void> | void;
  /** Act (`auto`) or only say what the model would do (`assist`). */
  mode: "auto" | "assist";
  /** Shown the model's pick in assist mode, and every pick in auto mode. */
  onSuggestion?: (line: string) => void;
  /** Every frame and decision, for the game's log. */
  onLog?: (entry: Record<string, unknown>) => void;
  log?: (line: string) => void;
  /**
   * The printed numbers the engine lacks, out of a list. A match with any is
   * conceded at once: the bridge cannot be asked about a table it cannot load.
   */
  unknownCards?: (codes: readonly string[]) => string[];
  /**
   * The ability index OPlayTCG took for each card's [Activate: Main], by
   * printed number, shared by a run's sessions as a fallback when a test state
   * carries no `offers.main.activate`.
   */
  activateIndex?: Map<string, number>;
  /**
   * Seat this session acts for. Defaults to `welcome.seat` (0). In Solo mode,
   * set to `1` so the human plays Seat 0 and the AI pilots Seat 1.
   */
  playSeat?: OplaySeat;
  /**
   * Decides whether to take the first turn when this seat wins the pre-game
   * roll. Defaults to `true`; benchmark runs pass a balancer so first and
   * second turns are sampled evenly per matchup and level.
   */
  chooseGoFirst?: () => boolean;
}

export interface MatchResult {
  matchId: string;
  seat: 0 | 1;
  winner: 0 | 1 | null;
  reason: string;
  turns: number;
  decisions: number;
  /** Decisions answered by `fallbackIntent` instead of the model. */
  fallbacks: number;
  /** Moves the server refused. */
  rejects: number;
  /** Decisions answered by the model's PPO value head rather than action replay. */
  evaluated?: number;
  /** Decisions answered by the last-resort heuristic guess. */
  guesses?: number;
  /** Who won the pre-game coin toss, when observed. */
  chooser?: 0 | 1;
  /** Who took turn 1, when observed. */
  firstPlayer?: 0 | 1;
  /** Whether this seat took turn 1. */
  wentFirst?: boolean;
  /** Whether this seat took a mulligan. */
  mulliganed?: boolean;
  /** Printed card numbers of this seat's pre-mulligan 5-card deal. */
  initialHand?: string[];
  /** Printed card numbers of this seat's opening hand at turn 1. */
  openingHand?: string[];
  /** The CPU's deck, from the ticket. */
  cpuDeck?: string;
  /** Cards in either deck the engine lacks, when the match was given up for them. */
  unknown?: string[];
}

/** How long a battle at damage is left for the page to resolve. */
const BATTLE_GRACE_MS = 800;

/** Extra grace once the page has already sent `resolveBattle` on the wire. */
const IN_FLIGHT_BATTLE_MS = 1800;

/** Refusals at one decision before it is answered by the fallback. */
const MAX_REFUSALS = 3;

export class OplaySession {
  readonly #options: SessionOptions;
  #ticket: OplayTicket | undefined;
  #match: OplayMatch | undefined;
  #matchId = "";
  #state: OplayState | undefined;
  #reqId = 1000;
  /** The seq of the state the last intent answered, so one state is answered once. */
  #answered = -1;
  /** The seq on which the page itself already sent `resolveBattle`. */
  #pageResolvedSeq = -1;
  #lastIntent:
    | {
        reqId: number;
        seq: number;
        fallback: boolean;
        intent: OplayIntent;
        /** The engine's summary of the move it performs, when the model chose it. */
        summary?: string;
      }
    | undefined;
  readonly #activateIndex: Map<string, number>;
  /** Moves refused this turn (`TableSnapshot.withheld`). */
  #withheld = { turn: -1, moves: new Set<string>() };
  #refusals = 0;
  /** The last answer was the bridge's guess, not the engine's pick. */
  #guessed = false;
  #working: Promise<void> = Promise.resolve();
  #decisions = 0;
  #fallbacks = 0;
  #rejects = 0;
  #evaluated = 0;
  #guesses = 0;
  #chooser: OplaySeat | undefined;
  #firstPlayer: OplaySeat | undefined;
  #mulliganed: boolean | undefined;
  #initialHand: string[] | undefined;
  #openingHand: string[] | undefined;
  #result: MatchResult | undefined;
  #unknown: string[] = [];
  #resolveDone: ((result: MatchResult) => void) | undefined;
  readonly done: Promise<MatchResult>;

  constructor(options: SessionOptions) {
    this.#options = options;
    this.#activateIndex = options.activateIndex ?? new Map<string, number>();
    this.done = new Promise((resolve) => {
      this.#resolveDone = resolve;
    });
  }

  get result(): MatchResult | undefined {
    return this.#result;
  }

  get matchId(): string {
    return this.#matchId;
  }

  /** A frame the page sent on the match socket. */
  sent(frame: string): void {
    const message = parse(frame);
    if (!message) return;
    if (
      (message.t === "cpu" ||
        message.t === "solo" ||
        message.t === "tutorial") &&
      typeof message.ticket === "object" &&
      message.ticket !== null
    ) {
      this.#ticket = message.ticket as OplayTicket;
      this.#log({
        dir: "out",
        message: { t: message.t, ticket: redactTicket(this.#ticket) },
      });
    }
    if (typeof message.reqId === "number") {
      this.#reqId = Math.max(this.#reqId, message.reqId);
    }
    if (message.t === "intent") {
      const intent = message.intent as { type?: unknown } | undefined;
      if (intent?.type === "resolveBattle" && this.#state) {
        this.#pageResolvedSeq = this.#state.seq;
      }
      this.#log({ dir: "out", message });
    }
  }

  /** A frame the server sent on the match socket. */
  received(frame: string): void {
    const message = parse(frame);
    if (!message) return;
    switch (message.t) {
      case "welcome":
        this.#welcome(message as unknown as OplayWelcome);
        break;
      case "state":
        this.#learnActivation();
        this.#state = message as unknown as OplayState;
        this.#observeDeal(this.#state);
        this.#log({ dir: "in", message: compactState(this.#state) });
        this.#schedule();
        break;
      case "reject":
        this.#log({ dir: "in", message });
        this.#reject(message);
        break;
      default:
        break;
    }
  }

  #welcome(welcome: OplayWelcome): void {
    const seat = this.#options.playSeat ?? welcome.seat;
    this.#matchId = welcome.matchId;
    const cards = new Map<string, OplayCard>();
    const rawTicket = this.#ticket as unknown as
      Record<string, unknown> | undefined;
    const ticketCards = (side: unknown): OplayCard[] =>
      side &&
      typeof side === "object" &&
      Array.isArray((side as { cards?: unknown }).cards)
        ? (side as { cards: OplayCard[] }).cards
        : [];
    const ticketDeck = (side: unknown): string[] | undefined =>
      side &&
      typeof side === "object" &&
      Array.isArray((side as { deck?: unknown }).deck)
        ? (side as { deck: string[] }).deck
        : undefined;
    const ticketLeader = (side: unknown): string | undefined =>
      side &&
      typeof side === "object" &&
      typeof (side as { leader?: unknown }).leader === "string"
        ? (side as { leader: string }).leader
        : undefined;

    for (const card of [
      ...welcome.cards,
      ...ticketCards(rawTicket?.human),
      ...ticketCards(rawTicket?.cpu),
      ...ticketCards(rawTicket?.p1),
      ...ticketCards(rawTicket?.p2),
      ...ticketCards(rawTicket?.deck1),
      ...ticketCards(rawTicket?.deck2),
    ]) {
      cards.set(card.code, card);
    }

    const deckLists: Partial<Record<OplaySeat, string[]>> = {};
    const side0 = rawTicket?.human ?? rawTicket?.p1 ?? rawTicket?.deck1;
    const side1 = rawTicket?.cpu ?? rawTicket?.p2 ?? rawTicket?.deck2;
    const d0 = ticketDeck(side0);
    const d1 = ticketDeck(side1);
    if (d0) deckLists[welcome.seat] = d0;
    if (d1) deckLists[welcome.seat === 0 ? 1 : 0] = d1;

    this.#match = {
      seat,
      ...(this.#ticket && rawTicket?.human && rawTicket.cpu
        ? { ticket: this.#ticket }
        : {}),
      ...(Object.keys(deckLists).length > 0 ? { deckLists } : {}),
      cards,
    };

    const knownCodes = [
      ticketLeader(side0),
      ...(d0 ?? []),
      ticketLeader(side1),
      ...(d1 ?? []),
      ...welcome.cards.map((c) => c.code),
    ].filter((c): c is string => Boolean(c));
    if (knownCodes.length > 0) {
      this.#unknown = this.#options.unknownCards?.(knownCodes) ?? [];
    }
    this.#log({
      dir: "in",
      message: { t: "welcome", matchId: welcome.matchId, seat },
    });
  }

  #observeDeal(state: OplayState): void {
    const view = state.view;
    if (
      this.#chooser === undefined &&
      view.setup?.pendingFirstChoice?.chooser !== undefined
    ) {
      this.#chooser = view.setup.pendingFirstChoice.chooser;
    }
    const seat = this.#match?.seat;
    if (seat === undefined) return;
    const handCodes = () =>
      view.players[String(seat) as "0" | "1"].hand
        .map((id) => view.instances[id]?.code)
        .filter((code): code is string => Boolean(code && code !== "hidden"));

    if (
      this.#initialHand === undefined &&
      view.setup?.pendingMulligan?.includes(seat)
    ) {
      const codes = handCodes();
      if (codes.length > 0) this.#initialHand = codes;
    }
    if (
      this.#firstPlayer === undefined &&
      !view.setup &&
      view.turnNumber >= 1
    ) {
      this.#firstPlayer = view.firstPlayer;
    }
    if (
      this.#openingHand === undefined &&
      !view.setup &&
      view.turnNumber === 1
    ) {
      const codes = handCodes();
      if (codes.length > 0) this.#openingHand = codes;
    }
  }

  #reject(message: Record<string, unknown>): void {
    if (message.code === "alreadyInMatch") {
      const reason =
        typeof message.reason === "string" ? message.reason : "alreadyInMatch";
      this.#finish(null, `rejected: ${reason}`);
      return;
    }
    const last = this.#lastIntent;
    if (!last || message.reqId !== last.reqId) return;
    if (this.#state && this.#state.seq !== last.seq) return;
    if (
      this.#retryActivation(last.intent, message) ||
      this.#retryCount(last.intent, message)
    ) {
      return;
    }
    this.#rejects++;
    if (last.fallback) {
      const reason = typeof message.reason === "string" ? message.reason : "";
      this.#finish(null, `stuck: ${reason}`);
      return;
    }
    if (last.summary && !this.#guessed) {
      const turn = this.#state?.view.turnNumber ?? -1;
      if (this.#withheld.turn !== turn) {
        this.#withheld = { turn, moves: new Set() };
      }
      this.#withheld.moves.add(last.summary);
    }
    this.#refusals = this.#guessed ? MAX_REFUSALS : this.#refusals + 1;
    this.#answered = -1;
    this.#schedule();
  }

  #retryActivation(
    intent: OplayIntent,
    message: Record<string, unknown>,
  ): boolean {
    if (intent.type !== "activateAbility") return false;
    const last = this.#lastIntent!;
    const resend = (next: OplayIntent): true => {
      void this.#sendIntent(next, last.seq, last.fallback, last.summary);
      return true;
    };
    if (message.code === "notActivateMain") {
      const index = Number(intent.abilityIndex) + 1;
      return index <= 4 && resend({ ...intent, abilityIndex: index });
    }
    const offerSlot = this.#state?.offers?.main?.activate?.[
      String(intent.instanceId)
    ]?.find((s) => s.idx === Number(intent.abilityIndex));
    const count = offerSlot?.sel?.count ?? costCount(message);
    if (count === undefined || intent.costCardInstanceIds) return false;
    const view = this.#state?.view;
    if (!view) return false;
    const facts = this.#state?.offers?.facts ?? {};
    const pool =
      offerSlot?.pool ??
      view.players[String(intent.player) as "0" | "1"].hand.filter(
        (id) => id !== intent.instanceId,
      );
    const sorted = [...pool].sort(
      (a, b) => (facts[a]?.c ?? 0) - (facts[b]?.c ?? 0),
    );
    if (sorted.length < count) return false;
    return resend({ ...intent, costCardInstanceIds: sorted.slice(0, count) });
  }

  #retryCount(intent: OplayIntent, message: Record<string, unknown>): boolean {
    const state = this.#state;
    if (!state) return false;
    const decision = openDecision(state.view);
    if (decision?.kind !== "pending") return false;
    const count =
      (decision.pending === "pendingActivationCost"
        ? state.offers?.decision?.activationCost?.sel?.count
        : undefined) ?? requiredByRefusal(message);
    if (count === undefined) return false;
    const field =
      ID_FIELDS.find((name) => Array.isArray(intent[name])) ??
      (intent.type === "resolveActivationCost" && intent.pay === true
        ? "costCardInstanceIds"
        : undefined);
    if (!field) return false;
    const chosen = Array.isArray(intent[field])
      ? (intent[field] as string[])
      : [];
    if (chosen.length >= count) return false;
    const facts = state.offers?.facts ?? {};
    const extra = pendingCandidates(
      state.view,
      decision.value,
      decision.pending,
      state.offers,
    )
      .filter((id) => !chosen.includes(id))
      .sort((a, b) => (facts[a]?.c ?? 0) - (facts[b]?.c ?? 0))
      .slice(0, count - chosen.length);
    if (chosen.length + extra.length < count) return false;
    const last = this.#lastIntent!;
    void this.#sendIntent(
      { ...intent, [field]: [...chosen, ...extra] },
      last.seq,
      last.fallback,
      last.summary,
    );
    return true;
  }

  #schedule(): void {
    this.#working = this.#working
      .then(() => this.#act())
      .catch((error: unknown) => {
        this.#options.log?.(
          `decision failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }

  async #act(): Promise<void> {
    const state = this.#state;
    if (!state) return;
    const view = state.view;
    if (view.result.kind === "win") {
      this.#finish(view.result.winner, view.result.reason ?? "win");
      return;
    }
    const match = this.#match;
    if (!match || state.seq === this.#answered) return;
    if (this.#unknown.length > 0) {
      this.#answered = state.seq;
      if (this.#options.mode === "auto") {
        await this.concede(
          `cards the engine lacks: ${this.#unknown.join(", ")}`,
        );
      }
      return;
    }
    const decision = openDecision(view);
    if (!decision || decision.player !== match.seat) {
      this.#refusals = 0;
      return;
    }
    const autoPending =
      decision.kind === "pending" &&
      ((decision.pending === "pendingLifeTrigger" &&
        decision.value.hasTrigger !== true) ||
        decision.pending === "pendingOrderChoice");
    if (
      decision.kind === "resolve-battle" ||
      decision.kind === "turn-order" ||
      autoPending
    ) {
      if (this.#options.mode === "assist") return;
      if (decision.kind === "resolve-battle") {
        await new Promise((resolve) => setTimeout(resolve, BATTLE_GRACE_MS));
        if (this.seq !== state.seq) return;
        if (this.#pageResolvedSeq === state.seq) {
          await new Promise((resolve) =>
            setTimeout(resolve, IN_FLIGHT_BATTLE_MS),
          );
          if (this.seq !== state.seq) return;
        }
      }
      const goFirst =
        decision.kind === "turn-order"
          ? (this.#options.chooseGoFirst?.() ?? true)
          : true;
      this.#answered = state.seq;
      await this.#sendIntent(
        fallbackIntent(
          decision,
          view,
          state.offers?.facts,
          state.offers,
          goFirst,
        ),
        state.seq,
        true,
      );
      return;
    }
    if (this.#lastIntent && this.#lastIntent.seq !== state.seq) {
      this.#refusals = 0;
    }
    this.#answered = state.seq;
    this.#decisions++;
    const { intent, fallback, summary } = await this.#answer(
      state,
      match,
      decision,
    );
    if (this.#options.mode === "assist") return;
    await this.#sendIntent(intent, state.seq, fallback, summary);
  }

  async #answer(
    state: OplayState,
    match: OplayMatch,
    decision: OplayDecision,
  ): Promise<{ intent: OplayIntent; fallback: boolean; summary?: string }> {
    const refused = this.#refusals;
    if (refused >= MAX_REFUSALS) {
      this.#fallbacks++;
      this.#refusals = 0;
      const intent = fallbackIntent(
        decision,
        state.view,
        state.offers?.facts,
        state.offers,
      );
      this.#log({ decision: decision.kind, fallback: "refused", intent });
      return { intent, fallback: true };
    }
    this.#guessed = false;
    const table = tableSnapshot(state, match);
    if (!table) {
      this.#fallbacks++;
      const intent = fallbackIntent(
        decision,
        state.view,
        state.offers?.facts,
        state.offers,
      );
      this.#log({ decision: decision.kind, fallback: "no snapshot", intent });
      return { intent, fallback: true };
    }
    const withheld =
      this.#withheld.turn === state.view.turnNumber
        ? [...this.#withheld.moves]
        : [];
    const snapshot: TableSnapshot = {
      ...table.snapshot,
      ...(refused > 0 ? { refused: true, repeat: refused } : {}),
      ...(withheld.length > 0 ? { withheld } : {}),
    };
    let picked: Decision;
    try {
      picked = await this.#options.decider.decide(snapshot);
    } catch (error) {
      picked = {
        move: {
          kind: "defer",
          reason: error instanceof Error ? error.message : String(error),
        },
        summary: "",
        offered: [],
      };
    }
    if (decision.kind === "mulligan") {
      this.#mulliganed = picked.move.kind === "mulligan";
    }
    this.#guessed = picked.summary.startsWith("guessed");
    if (this.#guessed) this.#guesses++;
    else if (picked.summary.startsWith("evaluated")) this.#evaluated++;
    const intent = oplayIntent(picked.move, state, match, decision);
    const line = describe(picked.move, picked.summary);
    this.#options.onSuggestion?.(line);
    this.#log({
      decision: decision.kind,
      ...(decision.kind === "pending" ? { pending: decision.pending } : {}),
      move: picked.move,
      summary: picked.summary,
      ...(picked.value === undefined ? {} : { value: picked.value }),
      ...(intent ? {} : { fallback: "defer" }),
    });
    if (intent) return { intent, fallback: false, summary: picked.summary };
    this.#fallbacks++;
    return {
      intent: fallbackIntent(
        decision,
        state.view,
        state.offers?.facts,
        state.offers,
      ),
      fallback: true,
    };
  }

  #learnActivation(): void {
    const last = this.#lastIntent;
    if (last?.intent.type !== "activateAbility") return;
    if (this.#state?.seq !== last.seq) return;
    const code =
      this.#state.view.instances[String(last.intent.instanceId)]?.code;
    if (code) this.#activateIndex.set(code, Number(last.intent.abilityIndex));
  }

  async #sendIntent(
    intent: OplayIntent,
    seq: number,
    fallback = false,
    summary?: string,
  ): Promise<void> {
    if (
      intent.type === "activateAbility" &&
      intent.abilityIndex === 0 &&
      !this.#state?.offers?.main?.activate?.[String(intent.instanceId)]
    ) {
      const code = this.#state?.view.instances[String(intent.instanceId)]?.code;
      const known = code ? this.#activateIndex.get(code) : undefined;
      if (known !== undefined) intent = { ...intent, abilityIndex: known };
    }
    const reqId = ++this.#reqId;
    this.#lastIntent = {
      reqId,
      seq,
      fallback,
      intent,
      ...(summary ? { summary } : {}),
    };
    await this.#options.send(JSON.stringify({ t: "intent", intent, reqId }));
  }

  /** Gives the match up, when it stops moving or cannot be answered. */
  async concede(why: string): Promise<void> {
    const match = this.#match;
    if (!match || this.#result) return;
    this.#log({ concede: why });
    await this.#sendIntent(
      { type: "concede", player: match.seat },
      this.#state?.seq ?? 0,
      true,
    );
  }

  /** The last state's seq, for a caller watching for a game that stopped moving. */
  get seq(): number {
    return this.#state?.seq ?? -1;
  }

  #finish(winner: 0 | 1 | null, reason: string): void {
    if (this.#result) return;
    const seat = this.#match?.seat ?? 0;
    const firstPlayer = this.#firstPlayer ?? this.#state?.view.firstPlayer;
    this.#result = {
      matchId: this.#matchId,
      seat,
      winner,
      reason,
      turns: this.#state?.view.turnNumber ?? 0,
      decisions: this.#decisions,
      fallbacks: this.#fallbacks,
      rejects: this.#rejects,
      evaluated: this.#evaluated,
      guesses: this.#guesses,
      ...(this.#chooser === undefined ? {} : { chooser: this.#chooser }),
      ...(firstPlayer === undefined
        ? {}
        : { firstPlayer, wentFirst: firstPlayer === seat }),
      ...(this.#mulliganed === undefined
        ? {}
        : { mulliganed: this.#mulliganed }),
      ...(this.#initialHand ? { initialHand: this.#initialHand } : {}),
      ...(this.#openingHand ? { openingHand: this.#openingHand } : {}),
      ...(this.#ticket ? { cpuDeck: this.#ticket.cpu.cpuDeckId } : {}),
      ...(this.#unknown.length > 0 ? { unknown: this.#unknown } : {}),
    };
    this.#log({ result: this.#result });
    this.#resolveDone?.(this.#result);
  }

  #log(entry: Record<string, unknown>): void {
    this.#options.onLog?.({ at: Date.now(), ...entry });
  }
}

/** The fields an answer names its chosen cards in, by pending. */
const ID_FIELDS = [
  "chosenInstanceIds",
  "cardInstanceIds",
  "costCardInstanceIds",
  "lifeCardInstanceIds",
  "targetInstanceIds",
] as const;

function requiredByRefusal(
  message: Record<string, unknown>,
): number | undefined {
  const params = message.params as { n?: unknown } | null | undefined;
  if (typeof params?.n === "number") return params.n;
  const code = typeof message.code === "string" ? message.code : "";
  if (code && !code.startsWith("mustPick")) return undefined;
  const reason = typeof message.reason === "string" ? message.reason : "";
  const match = /(\d+)/.exec(reason);
  return match ? Number(match[1]) : undefined;
}

function costCount(message: Record<string, unknown>): number | undefined {
  const params = message.params as { n?: unknown } | null | undefined;
  if (typeof params?.n === "number") return params.n;
  const reason = typeof message.reason === "string" ? message.reason : "";
  if (!/cost/i.test(reason)) return undefined;
  const match = /(\d+)/.exec(reason);
  return match ? Number(match[1]) : undefined;
}

function redactTicket(ticket: OplayTicket): Record<string, unknown> {
  const raw = ticket as unknown as {
    human?: OplayTicket["human"];
    cpu?: OplayTicket["cpu"];
  };
  return {
    ...(raw.human
      ? {
          human: {
            leader: raw.human.leader,
            deck: raw.human.deck,
            ...(raw.human.deckId === undefined
              ? {}
              : { deckId: raw.human.deckId }),
          },
        }
      : {}),
    ...(raw.cpu
      ? {
          cpu: {
            cpuDeckId: raw.cpu.cpuDeckId,
            level: raw.cpu.level,
            leader: raw.cpu.leader,
            deck: raw.cpu.deck,
          },
        }
      : {}),
  };
}

function parse(frame: string): Record<string, unknown> | undefined {
  try {
    const value = JSON.parse(frame) as unknown;
    return typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function compactState(state: OplayState): Record<string, unknown> {
  const view: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.view)) {
    if (value === null) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    view[key] = value;
  }
  return {
    t: "state",
    seq: state.seq,
    events: state.events,
    view,
    offers: state.offers,
  };
}

function describe(move: SimMove, summary: string): string {
  return (
    summary || (move.kind === "defer" ? `defer: ${move.reason}` : move.kind)
  );
}
