import {
  applyOfferedAction,
  createGame,
  currentPower,
  donPowerApplies,
  findOfferedAction,
  getLegalActions,
  observe,
  rulesStamp,
  toGameAction,
  type CardInstance,
  type GameState,
  fieldDonCount,
} from "@one-piece-sim/engine-core";
import {
  deckManifests,
  resolveMatchDecks,
  type DeckManifest,
} from "@one-piece-sim/decks";
import type {
  GameObservation,
  LegalAction,
  PlayerId,
} from "@one-piece-sim/protocol";
import {
  BrowserGameController,
  type MatchConfig,
} from "../../packages/web/src/controller.js";
import { buildDiagnosticsJsonl } from "../../packages/web/src/diagnostics.js";
import { simMove } from "./decide.js";
import { countCards, importPosition, normalized, other } from "./position.js";
import type { Decision } from "./decide-core.js";
import type { SimMove, SimSide, SimStep, TableSnapshot } from "./snapshot.js";

const SEATS = ["p1", "p2"] as const;

export type Chooser = (
  observation: GameObservation,
  deck: { leader: string; cards: Record<string, number> },
) => Promise<{ action: LegalAction; value?: number }>;

export interface Play {
  at: number;
  turn: number;
  seat: PlayerId;
  step: SimStep["kind"];
  actions: string[];
  move?: SimMove;
  by?: "person";
  value?: number;
  notes?: string[];
}

export interface Divergence {
  afterPlay: number;
  at: number;
  turn: number;
  seat: PlayerId;
  step: SimStep["kind"];
  why: string;
  differences: string[];
}

type ShadowResult = Decision;

function sorted(values: readonly string[]): string[] {
  return [...values].sort();
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

const numbers = (cards: readonly { cardNumber: string }[]): string[] =>
  cards.map((card) => card.cardNumber);

function awaits(state: GameState): {
  seat: PlayerId;
  kind: SimStep["kind"] | "finished";
} {
  const seat = state.activePlayer;
  if (state.phase === "finished") return { seat, kind: "finished" };
  if (state.phase === "mulligan") return { seat, kind: "mulligan" };
  if (state.pendingEffect) return { seat, kind: "effect" };
  if (state.phase === "trigger") return { seat, kind: "trigger" };
  return { seat, kind: state.phase };
}

interface Differences {
  table: string[];
  hidden: Record<PlayerId, string[]>;
  notes: string[];
}

// Between mulligans, engine Life is still on deck top; slice top-of-deck as bottom-of-Life to match setup dealing order.
function piles(
  state: GameState,
  player: PlayerId,
  simLife: number,
): { deck: readonly CardInstance[]; life: readonly CardInstance[] } {
  const side = state.players[player];
  if (
    state.phase === "mulligan" &&
    side.mulliganDecision !== "pending" &&
    side.life.length === 0 &&
    simLife > 0
  ) {
    return {
      life: side.deck.slice(0, simLife).reverse(),
      deck: side.deck.slice(simLife),
    };
  }
  return { deck: side.deck, life: side.life };
}

function fieldKey(card: {
  cardNumber: string;
  rested: boolean;
  don: number;
}): string {
  return `${card.cardNumber}${card.rested ? " rested" : ""}${card.don > 0 ? ` +${card.don} DON!!` : ""}`;
}

export function differences(
  state: GameState,
  snapshot: TableSnapshot,
): Differences {
  const result: Differences = {
    table: [],
    hidden: { p1: [], p2: [] },
    notes: [],
  };
  if (state.turnPlayerId !== snapshot.turnPlayer) {
    result.table.push(
      `it is ${state.turnPlayerId}'s turn in the engine and ${snapshot.turnPlayer}'s in the sim`,
    );
  }
  for (const player of SEATS) {
    const engine = state.players[player];
    const sim = snapshot.players[player];
    const { deck, life } = piles(state, player, sim.life);
    const table = (what: string, ours: unknown, theirs: unknown): void => {
      if (JSON.stringify(ours) !== JSON.stringify(theirs)) {
        result.table.push(
          `${player} ${what}: engine ${JSON.stringify(ours)}, sim ${JSON.stringify(theirs)}`,
        );
      }
    };
    table("Leader rested", engine.leaderRested, sim.leader.rested);
    table("Leader DON!!", engine.leaderAttachedDon.length, sim.leader.don);
    table(
      "Characters",
      sorted(
        engine.board.map((card) =>
          fieldKey({ ...card, don: card.attachedDon?.length ?? 0 }),
        ),
      ),
      sorted(sim.characters.map(fieldKey)),
    );
    table(
      "Stage",
      engine.stage
        ? `${engine.stage.cardNumber}${engine.stage.rested ? " rested" : ""}`
        : null,
      sim.stage
        ? `${sim.stage.cardNumber}${sim.stage.rested ? " rested" : ""}`
        : null,
    );
    table("trash", sorted(numbers(engine.trash)), sorted(numbers(sim.trash)));
    // Engine pre-deals 1 DON!! at setup for turn 1; the sim table only shows it once that player's first DON!! Phase runs.
    const preplaced =
      state.phase === "mulligan" ||
      (state.turn === 1 && player !== state.turnPlayerId)
        ? 1
        : 0;
    table("active DON!!", engine.activeDon.length - preplaced, sim.don.active);
    table("rested DON!!", engine.restedDon.length, sim.don.rested);
    table(
      "hand size",
      engine.hand.length,
      Array.isArray(sim.hand) ? sim.hand.length : sim.hand,
    );
    table("deck size", deck.length, sim.deckCount);
    table("Life", life.length, sim.life);

    const hidden = (what: string, ours: string[], theirs: string[]): void => {
      if (!sameList(ours, theirs)) {
        result.hidden[player].push(
          `${player} ${what}: engine ${JSON.stringify(ours)}, sim ${JSON.stringify(theirs)}`,
        );
      }
    };
    if (Array.isArray(sim.hand)) {
      hidden("hand", sorted(numbers(engine.hand)), sorted(numbers(sim.hand)));
    }
    if (sim.deck) hidden("deck", numbers(deck), numbers(sim.deck));
    if (sim.lifeCards) {
      hidden("Life cards", numbers(life), numbers(sim.lifeCards));
    }

    const power = (
      name: string,
      instanceId: string,
      shown: number | undefined,
    ): void => {
      if (shown === undefined) return;
      const ours = currentPower(
        state,
        player,
        instanceId,
        donPowerApplies(state, player),
      );
      if (ours !== shown) {
        result.notes.push(
          `${player} ${name} power: engine ${ours}, sim ${shown}`,
        );
      }
    };
    power(
      `Leader ${engine.leaderCardNumber}`,
      `${player}-leader`,
      sim.leader.power,
    );
    const shown = [...sim.characters];
    for (const card of engine.board) {
      const key = fieldKey({ ...card, don: card.attachedDon?.length ?? 0 });
      const index = shown.findIndex((theirs) => fieldKey(theirs) === key);
      if (index < 0) continue;
      power(card.cardNumber, card.instanceId, shown.splice(index, 1)[0]!.power);
    }
  }
  return result;
}

function pairCards(
  state: GameState,
  snapshot: TableSnapshot,
): Map<string, string> {
  const ids = new Map<string, string>();
  for (const player of SEATS) {
    const engine = state.players[player];
    const sim = snapshot.players[player];
    ids.set(`${player}-leader`, sim.leader.id);
    const unpaired: { instanceId: string; cardNumber: string }[] = [];
    const loose: { id: string; cardNumber: string }[] = [];
    const pair = <E extends { instanceId: string; cardNumber: string }>(
      ours: readonly E[],
      theirs: readonly { id: string; cardNumber: string }[],
      key: (card: E) => string = (card) => card.cardNumber,
      theirKey: (index: number) => string = (index) =>
        theirs[index]!.cardNumber,
    ): void => {
      const left = theirs.map((card, index) => ({
        card,
        key: theirKey(index),
      }));
      for (const card of ours) {
        const index = left.findIndex((entry) => entry.key === key(card));
        if (index < 0) unpaired.push(card);
        else ids.set(card.instanceId, left.splice(index, 1)[0]!.card.id);
      }
      loose.push(...left.map((entry) => entry.card));
    };
    pair(
      engine.board,
      sim.characters,
      (card) => fieldKey({ ...card, don: card.attachedDon?.length ?? 0 }),
      (index) => fieldKey(sim.characters[index]!),
    );
    pair(engine.stage ? [engine.stage] : [], sim.stage ? [sim.stage] : []);
    pair(engine.hand, Array.isArray(sim.hand) ? sim.hand : []);
    pair(engine.trash, sim.trash);
    const { deck, life } = piles(state, player, sim.life);
    pair(deck, sim.deck ?? []);
    pair(life, sim.lifeCards ?? []);
    if (snapshot.seat === player) {
      if (snapshot.step.kind === "effect")
        loose.push(...snapshot.step.revealed);
      if (snapshot.step.kind === "trigger" && snapshot.step.card) {
        loose.push(snapshot.step.card);
      }
    }
    for (const card of unpaired) {
      const index = loose.findIndex(
        (theirs) => theirs.cardNumber === card.cardNumber,
      );
      if (index >= 0) ids.set(card.instanceId, loose.splice(index, 1)[0]!.id);
    }
  }
  return ids;
}

function simCardNumbers(snapshot: TableSnapshot): Map<string, string> {
  const result = new Map<string, string>();
  const add = (card: { id: string; cardNumber: string } | null): void => {
    if (card) result.set(card.id, card.cardNumber);
  };
  for (const player of SEATS) {
    const side = snapshot.players[player];
    add(side.leader);
    add(side.stage);
    for (const zone of [
      Array.isArray(side.hand) ? side.hand : [],
      side.characters,
      side.trash,
      side.deck ?? [],
      side.lifeCards ?? [],
    ]) {
      zone.forEach(add);
    }
  }
  if (snapshot.step.kind === "effect") snapshot.step.revealed.forEach(add);
  if (snapshot.step.kind === "trigger") add(snapshot.step.card ?? null);
  return result;
}

function yesNoButtons(
  snapshot: TableSnapshot,
): { no: string; yes: string } | undefined {
  const labels = (snapshot.buttons ?? []).flatMap((name, index) =>
    name === "V3Choice" ? [snapshot.labels?.[index] ?? ""] : [],
  );
  if (labels.length !== 2 || !/^Don't\b|\b0\b/.test(labels[0]!)) {
    return undefined;
  }
  return { no: "V3Choice#1", yes: "V3Choice#2" };
}

function amountButton(
  snapshot: TableSnapshot,
  which: "most" | "least",
): string | undefined {
  const amounts = (snapshot.buttons ?? []).flatMap((name, index) => {
    if (name !== "V3Choice") return [];
    const number = /\d+/.exec(snapshot.labels?.[index] ?? "");
    return [number ? Number(number[0]) : Number.NaN];
  });
  if (amounts.length === 0 || amounts.some((amount) => Number.isNaN(amount))) {
    return undefined;
  }
  const wanted = which === "most" ? Math.max(...amounts) : Math.min(...amounts);
  return `V3Choice#${amounts.indexOf(wanted) + 1}`;
}

function moveName(action: LegalAction): string {
  const cut = action.summary.indexOf(" (");
  return cut > 0 ? action.summary.slice(0, cut) : action.summary;
}

function simCardPlaces(
  snapshot: TableSnapshot,
): Map<string, { cardNumber: string; owner: PlayerId; zone: string }> {
  const result = new Map<
    string,
    { cardNumber: string; owner: PlayerId; zone: string }
  >();
  for (const owner of SEATS) {
    const side = snapshot.players[owner];
    const add = (
      zone: string,
      cards: readonly ({ id: string; cardNumber: string } | null)[],
    ): void => {
      for (const card of cards) {
        if (card)
          result.set(card.id, { cardNumber: card.cardNumber, owner, zone });
      }
    };
    add("leader", [side.leader]);
    add("stage", [side.stage]);
    add("hand", Array.isArray(side.hand) ? side.hand : []);
    add("board", side.characters);
    add("trash", side.trash);
    add("deck", side.deck ?? []);
    add("life", side.lifeCards ?? []);
  }
  if (snapshot.step.kind === "effect") {
    for (const card of snapshot.step.revealed) {
      if (!result.has(card.id)) {
        result.set(card.id, {
          cardNumber: card.cardNumber,
          owner: snapshot.seat,
          zone: "revealed",
        });
      }
    }
  }
  return result;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
}

function waysToTake(
  offer: LegalAction,
  offered: readonly LegalAction[],
): LegalAction[] {
  if (offer.type !== "resolve-effect" || offer.option.kind !== "order") {
    return [offer];
  }
  const cut = offer.actionId.lastIndexOf(":");
  const [list = "", split] = offer.actionId.slice(cut + 1).split("|");
  const indices = list.split(",");
  if (indices.length > 5) return [offer];
  const ends = split === undefined ? [""] : ["|0", `|${indices.length}`];
  return permutations(indices).flatMap((order) =>
    ends.flatMap((end) => {
      const taken = findOfferedAction(
        offered,
        `${offer.actionId.slice(0, cut + 1)}${order.join(",")}${end}`,
      );
      return taken ? [taken] : [];
    }),
  );
}

function apply(state: GameState, action: LegalAction): GameState {
  return applyOfferedAction(state, toGameAction(action, state.revision), action)
    .state;
}

interface Config {
  decks: Record<PlayerId, { leader: string; cards: Record<string, number> }>;
  match: MatchConfig;
}

function catalogDeck(deck: {
  leader: string;
  cards: Record<string, number>;
}): string | undefined {
  const key = JSON.stringify(Object.entries(deck.cards).sort());
  return Object.entries(deckManifests).find(
    ([, manifest]) =>
      manifest.leader === deck.leader &&
      JSON.stringify(Object.entries(manifest.cards).sort()) === key,
  )?.[0];
}

export class ShadowGame {
  readonly #choose: Chooser;
  readonly #person: PlayerId | undefined;
  readonly #config: Config;
  #orders: Record<PlayerId, string[][]> = { p1: [], p2: [] };
  #actions: string[] = [];
  #state: GameState;
  #namedTargets: string[] = [];
  #lastChosen: { source: string | undefined; id: string } | undefined;
  #leftToTheSim = false;
  #before:
    | {
        state: GameState;
        actions: number;
        orders: Record<PlayerId, string[][]>;
        took?: string;
      }
    | undefined;
  #beforeTableMove:
    | {
        state: GameState;
        actions: number;
        orders: Record<PlayerId, string[][]>;
      }
    | undefined;
  readonly #refused = new Set<string>();
  #refusedOnTurn = 0;
  #lastTableMove: string | undefined;
  readonly plays: Play[] = [];
  unfollowed:
    | {
        turn: number;
        step: SimStep["kind"];
        why: string;
        differences: readonly string[];
      }
    | undefined;
  readonly divergences: Divergence[] = [];
  #recorded:
    { actions: string[]; orders: Record<PlayerId, string[][]> } | undefined;
  ended:
    { winner: PlayerId | null; agrees: boolean; detail: string } | undefined;

  constructor(first: TableSnapshot, choose: Chooser, seed: string) {
    const snapshot = normalized(first);
    this.#choose = choose;
    this.#person = snapshot.person;
    const decks = {
      p1: deckOf(snapshot.players.p1),
      p2: deckOf(snapshot.players.p2),
    };
    const named = (player: PlayerId): Partial<MatchConfig> => {
      const id = catalogDeck(decks[player]);
      const manifest: DeckManifest = {
        id: `OPTCGSim list - ${decks[player].leader}`,
        leader: decks[player].leader,
        cards: decks[player].cards,
        format: "extra",
      };
      return id
        ? { [`${player}Deck`]: id }
        : { [`${player}Deck`]: manifest.id, [`${player}CustomDeck`]: manifest };
    };
    this.#config = {
      decks,
      match: {
        ...(named("p1") as Pick<MatchConfig, "p1Deck">),
        ...(named("p2") as Pick<MatchConfig, "p2Deck">),
        p1Controller: "scorer",
        p2Controller: "scorer",
        seed,
        startingPlayer:
          snapshot.first ??
          (snapshot.turn % 2 === 1
            ? snapshot.turnPlayer
            : other(snapshot.turnPlayer)),
      },
    };
    this.#state = this.#replay(this.#orders, []);
  }

  get divergence(): Divergence | undefined {
    return this.divergences[0];
  }

  get actionCount(): number {
    return (this.#recorded?.actions ?? this.#actions).length;
  }

  match(): MatchConfig & { recordedShuffles: Record<PlayerId, string[][]> } {
    return {
      ...this.#config.match,
      recordedShuffles: this.#recorded?.orders ?? this.#orders,
    };
  }

  #part(divergence: Omit<Divergence, "afterPlay" | "at">): void {
    this.#recorded ??= { actions: [...this.#actions], orders: this.#orders };
    this.divergences.push({
      afterPlay: this.plays.length,
      at: this.#actions.length,
      ...divergence,
    });
  }

  #reanchor(simSnapshot: TableSnapshot): boolean {
    try {
      this.#state = importPosition(simSnapshot).state;
    } catch {
      return false;
    }
    this.#before = undefined;
    this.#leftToTheSim = false;
    this.#namedTargets = [];
    return true;
  }

  trace(exportedAt: string): string {
    const actions = this.#recorded?.actions ?? this.#actions;
    const controller = BrowserGameController.load({
      version: 1,
      config: this.match(),
      actions,
      rules: rulesStamp(),
    });
    const trace = controller.trace();
    if (trace.checkpoints.length !== actions.length) {
      throw new Error(
        `the engine replays ${trace.checkpoints.length} of its ${actions.length} actions`,
      );
    }
    return buildDiagnosticsJsonl({
      trace,
      llmRecords: [],
      exportedAt,
    });
  }

  #replay(
    orders: Record<PlayerId, string[][]>,
    actionIds: readonly string[],
  ): GameState {
    let state = createGame({
      gameId: "optcgsim",
      ...resolveMatchDecks({ ...this.#config.match, recordedShuffles: orders }),
      seed: this.#config.match.seed,
      startingPlayer: this.#config.match.startingPlayer,
      // Both lists must be present even when empty so the engine records each shuffle outcome for later ordering.
      recordedShuffles: orders,
    });
    for (const id of actionIds) {
      const action = findOfferedAction(
        getLegalActions(state, state.activePlayer),
        id,
      );
      if (!action) throw new Error(`${id} is not legal on replay`);
      state = apply(state, action);
    }
    return state;
  }

  async decide(simSnapshot: TableSnapshot): Promise<ShadowResult | undefined> {
    const parted = this.divergences.length;
    const decided = await this.#decide(simSnapshot);
    if (decided || this.divergences.length === parted) return decided;
    if (!this.#reanchor(simSnapshot)) return undefined;
    const again = this.divergences.length;
    const second = await this.#decide(simSnapshot);
    this.divergences.length = again;
    return second;
  }

  async #decide(simSnapshot: TableSnapshot): Promise<ShadowResult | undefined> {
    const snapshot = normalized(simSnapshot);
    const step = snapshot.step;
    if (snapshot.turn !== this.#refusedOnTurn) {
      this.#refused.clear();
      this.#refusedOnTurn = snapshot.turn;
    }
    // Sim may omit refused on a rejected non-effect move (e.g. disallowed Counter), leaving the table unchanged on repeat.
    const unchanged =
      !snapshot.refused &&
      (snapshot.repeat ?? 0) > 0 &&
      step.kind !== "effect" &&
      step.kind !== "trigger" &&
      this.#before?.took !== undefined &&
      differences(this.#state, snapshot).table.length > 0 &&
      differences(this.#before.state, snapshot).table.length === 0;
    if (snapshot.refused || unchanged) {
      if (this.#before?.took !== undefined) {
        this.#state = this.#before.state;
        this.#actions.length = this.#before.actions;
        this.#orders = this.#before.orders;
        this.#refused.add(this.#before.took);
      } else if (this.#lastTableMove !== undefined) {
        this.#refused.add(this.#lastTableMove);
        const back = this.#beforeTableMove;
        if (back && differences(back.state, snapshot).table.length === 0) {
          this.#state = back.state;
          this.#actions.length = back.actions;
          this.#orders = back.orders;
          this.#before = undefined;
          this.#leftToTheSim = false;
          this.#namedTargets = [];
        } else {
          this.#recorded ??= {
            actions: [...this.#actions],
            orders: this.#orders,
          };
          this.#reanchor(simSnapshot);
        }
      }
      const last = this.plays[this.plays.length - 1];
      if (last) {
        last.notes = [...(last.notes ?? []), "the sim refused this move"];
      }
    }
    const at = this.#actions.length;
    const part = (
      why: string,
      found: readonly string[] = [],
    ): ShadowResult | undefined => {
      this.#part({
        turn: snapshot.turn,
        seat: snapshot.seat,
        step: step.kind,
        why,
        differences: [...found],
      });
      return undefined;
    };
    const play = (
      result: ShadowResult,
      actions: string[],
      notes: string[] = [],
    ): ShadowResult => {
      this.plays.push({
        at,
        turn: snapshot.turn,
        seat: snapshot.seat,
        step: step.kind,
        actions,
        move: result.move,
        ...(result.value === undefined ? {} : { value: result.value }),
        ...(notes.length > 0 ? { notes } : {}),
      });
      return result;
    };

    let notes: string[] = [];
    if (
      snapshot.person &&
      (step.kind === "effect" || step.kind === "trigger") &&
      awaits(this.#state).seat !== snapshot.seat
    ) {
      this.#reconcile(snapshot, "decision");
    }
    if (step.kind === "effect") {
      if (this.#leftToTheSim) this.#catchUpInsideEffect(snapshot, step);
      const waiting = awaits(this.#state);
      if (waiting.kind !== "effect" || waiting.seat !== snapshot.seat) {
        const repeat = snapshot.repeat ?? 0;
        if (repeat > 0 && typeof snapshot.guess !== "number") {
          const offered = step.candidates;
          // Multi-stage button prompts look identical across stages, so retry each button twice before advancing.
          const asked = (snapshot.buttons ?? []).filter(
            (name) => name !== "Cancel",
          );
          const press = Math.floor((repeat - 1) / 2);
          const move: SimMove =
            repeat <= offered.length
              ? { kind: "choose", cards: [offered[repeat - 1]!] }
              : offered.length === 0 && press < asked.length
                ? {
                    kind: "choose",
                    cards: [],
                    button: `${asked[press]!}#${asked.slice(0, press + 1).filter((name) => name === asked[press]).length}`,
                  }
                : { kind: "choose", cards: [], button: "Cancel" };
          return play(
            { move, summary: "the sim's own prompt, again", offered: [] },
            [],
          );
        }
        let answer = this.#ownPrompt(snapshot, step);
        if (!answer && snapshot.buttons?.includes("Cancel")) {
          answer = { cards: [], button: "Cancel" };
        }
        if (!answer) {
          return part(
            `the sim asks ${snapshot.seat} to choose among ${step.candidates.length} cards for an effect, and the engine is waiting on ${waiting.seat}'s ${waiting.kind}`,
          );
        }
        this.#namedTargets = this.#namedTargets.filter(
          (id) => !answer.cards.includes(id),
        );
        return play(
          {
            move: { kind: "choose", ...answer },
            summary: "the sim's own prompt",
            offered: [],
          },
          [],
        );
      }
    } else if (step.kind === "trigger") {
      // Skip table diff during [Trigger]: the hit Life card sits outside both games' zones until resolved.
      const waiting = awaits(this.#state);
      if (waiting.kind !== "trigger" || waiting.seat !== snapshot.seat) {
        return part(
          `the sim offers ${snapshot.seat} a [Trigger]${step.card ? ` (${step.card.cardNumber})` : ""}, and the engine is waiting on ${waiting.seat}'s ${waiting.kind}`,
        );
      }
    } else {
      const reconciled = this.#reconcile(snapshot);
      if ("why" in reconciled) return part(reconciled.why, reconciled.found);
      if (reconciled.answer) {
        return play(
          {
            move: reconciled.answer,
            summary: "the sim's own step",
            offered: [],
          },
          [],
          reconciled.notes,
        );
      }
      notes = reconciled.notes;
    }
    if (step.kind !== "effect") this.#lastChosen = undefined;
    this.#namedTargets = [];
    this.#leftToTheSim = false;

    this.#before = {
      state: this.#state,
      actions: this.#actions.length,
      orders: this.#orders,
    };
    const ids = pairCards(this.#state, snapshot);
    const applied: string[] = [];
    const take = (action: LegalAction): void => {
      if (this.#before) this.#before.took ??= moveName(action);
      if (
        action.type !== "resolve-effect" &&
        action.type !== "resolve-trigger"
      ) {
        this.#lastTableMove = moveName(action);
        this.#beforeTableMove = {
          state: this.#state,
          actions: this.#actions.length,
          orders: this.#orders,
        };
      }
      this.#state = apply(this.#state, action);
      this.#actions.push(action.actionId);
      applied.push(action.summary);
    };
    const shown = (...names: string[]): string | undefined =>
      names.find((name) => snapshot.buttons?.includes(name));
    const labelled = (word: string): string | undefined => {
      let nth = 0;
      for (const [index, name] of (snapshot.buttons ?? []).entries()) {
        if (name !== "V3Choice") continue;
        nth += 1;
        if (
          (snapshot.labels?.[index] ?? "")
            .toLowerCase()
            .includes(word.toLowerCase())
        ) {
          return `V3Choice#${nth}`;
        }
      }
      return undefined;
    };
    const simId = (instanceId: string | undefined): string | undefined =>
      instanceId === undefined ? undefined : ids.get(instanceId);

    const places = simCardPlaces(snapshot);
    const simCard = (option: {
      owner: "self" | "opponent";
      zone: string;
      card: { instanceId: string; cardNumber: string };
    }): string | undefined => {
      if (step.kind !== "effect") return undefined;
      const paired = simId(option.card.instanceId);
      if (paired !== undefined && step.candidates.includes(paired)) {
        return paired;
      }
      const owner =
        option.owner === "self" ? snapshot.seat : other(snapshot.seat);
      const fromDeck = (zone: string): boolean =>
        zone === "deck" || zone === "revealed";
      return step.candidates.find((candidate) => {
        const place = places.get(candidate);
        return (
          place !== undefined &&
          place.cardNumber === option.card.cardNumber &&
          place.owner === owner &&
          (place.zone === option.zone ||
            (fromDeck(place.zone) && fromDeck(option.zone)))
        );
      });
    };

    const lifeButton = (option: {
      owner: "self" | "opponent";
      zone: string;
      card: { instanceId: string };
    }): string | undefined => {
      if (option.zone !== "life") return undefined;
      const owner =
        option.owner === "self" ? snapshot.seat : other(snapshot.seat);
      const life = this.#state.players[owner].life;
      const at = life.findIndex(
        (card) => card.instanceId === option.card.instanceId,
      );
      if (at < 0) return undefined;
      return at === 0
        ? labelled("top")
        : at === life.length - 1
          ? labelled("bottom")
          : undefined;
    };

    for (let depth = 0; depth < 6; depth++) {
      if (
        depth > 0 &&
        step.kind === "effect" &&
        (awaits(this.#state).kind !== "effect" ||
          awaits(this.#state).seat !== snapshot.seat)
      ) {
        return play(
          {
            move: {
              kind: "choose",
              ...(this.#ownPrompt(snapshot, step) ?? { cards: [] }),
            },
            summary: applied[applied.length - 1] ?? "",
            offered: [],
          },
          applied,
          notes,
        );
      }
      const observation = observe(this.#state, snapshot.seat);
      const performableNow = observation.legalActions.filter(
        (action) =>
          performable(action, ids, this.#state) &&
          !this.#refused.has(moveName(action)),
      );
      if (
        step.kind === "effect" &&
        step.sourceCard !== undefined &&
        observation.legalActions.length > 0 &&
        observation.legalActions.every(
          (action) =>
            action.type === "resolve-effect" &&
            action.optionId.startsWith("reaction:"),
        )
      ) {
        const first = observation.legalActions.find(
          (action) =>
            action.type === "resolve-effect" &&
            action.optionCardNumber === step.sourceCard,
        );
        if (first) {
          take(first);
          continue;
        }
      }
      const onlyHere =
        step.kind === "effect"
          ? performableNow.filter(
              (action) =>
                action.type === "resolve-effect" &&
                action.option.kind === "card" &&
                simCard(action.option) === undefined &&
                lifeButton(action.option) === undefined,
            )
          : [];
      const offered =
        onlyHere.length > 0 && onlyHere.length < performableNow.length
          ? performableNow.filter((action) => !onlyHere.includes(action))
          : performableNow;
      if (offered !== performableNow) {
        notes = [
          ...notes,
          `the sim does not offer ${onlyHere.map((action) => action.summary).join(", ")}`,
        ];
      }
      const engineSource = performableNow.find(
        (action) => action.type === "resolve-effect",
      );
      const otherCard =
        step.kind === "effect" &&
        step.sourceCard !== undefined &&
        engineSource?.type === "resolve-effect" &&
        engineSource.sourceCardNumber !== step.sourceCard;
      const cardOptions = performableNow.filter(
        (action) =>
          action.type === "resolve-effect" && action.option.kind === "card",
      );
      const emptySelection =
        step.kind === "effect" &&
        step.candidates.length === 0 &&
        typeof snapshot.guess !== "number" &&
        (snapshot.buttons ?? []).length > 0 &&
        (snapshot.buttons ?? []).every((name) => /^Select/.test(name)) &&
        cardOptions.length === 0 &&
        engineSource !== undefined;
      const namedFirst =
        step.kind === "effect" &&
        this.#namedTargets.some((id) => step.candidates.includes(id));
      if (
        step.kind === "effect" &&
        (otherCard ||
          namedFirst ||
          emptySelection ||
          (cardOptions.length > 0 &&
            cardOptions.every((action) => onlyHere.includes(action))))
      ) {
        const answer = this.#ownPrompt(snapshot, step);
        if (answer) {
          this.#namedTargets = this.#namedTargets.filter(
            (id) => !answer.cards.includes(id),
          );
          return play(
            {
              move: { kind: "choose", ...answer },
              summary: "the sim's own prompt",
              offered: [],
            },
            applied,
            notes,
          );
        }
      }
      if (offered.length === 0) {
        return part(
          `the engine offers ${snapshot.seat} nothing the sim can be told to do`,
          observation.legalActions.map((action) => action.summary),
        );
      }
      const { action, value } = await this.#choose(
        { ...observation, legalActions: offered },
        this.#config.decks[snapshot.seat],
      );
      const result = (move: SimMove): ShadowResult =>
        play(
          {
            move,
            summary: action.summary,
            ...(value === undefined ? {} : { value }),
            offered: offered.map((entry) => entry.summary),
          },
          applied,
          notes,
        );

      if (action.type === "resolve-trigger") {
        if (step.kind !== "trigger") {
          return part(
            "the engine is deciding a [Trigger] the sim is not asking about",
          );
        }
        take(action);
        const target = simId(action.targetInstanceId);
        if (target) this.#namedTargets = [target];
        return result({
          kind: "trigger",
          activate: action.optionId !== "skip",
        });
      }
      if (action.type !== "resolve-effect") {
        const phase = this.#state.phase;
        take(action);
        const target =
          action.type === "activate-main" || action.type === "counter"
            ? simId(action.targetInstanceId)
            : undefined;
        if (target) this.#namedTargets = [target];
        return result(simMove(action, ids, phase));
      }

      if (step.kind !== "effect") {
        return part(
          `the engine is inside an effect of ${action.sourceCardNumber} and the sim is at ${snapshot.seat}'s ${step.kind}`,
        );
      }
      const option = action.option;
      switch (option.kind) {
        case "card": {
          const end = lifeButton(option);
          if (end && simCard(option) === undefined) {
            take(action);
            return result({ kind: "choose", cards: [], button: end });
          }
          const id = simCard(option);
          if (!id) {
            return part(
              `the engine chose ${option.card.cardNumber} for ${action.sourceCardNumber}, which the sim does not offer`,
              [`the sim offers ${step.candidates.length} cards`],
            );
          }
          take(action);
          this.#lastChosen = { source: step.sourceCard, id };
          return result({
            kind: "choose",
            cards: [id],
            ...(step.remaining > 1 ? { more: true } : {}),
          });
        }
        case "skip": {
          take(action);
          const button =
            shown("PlayWithNoEffect", "DrawNone", "NoMill", "Cancel") ??
            yesNoButtons(snapshot)?.no;
          return result({
            kind: "choose",
            cards: [],
            decline: true,
            ...(button ? { button } : {}),
          });
        }
        case "confirm": {
          take(action);
          if (option.choice === "done") {
            const none = amountButton(snapshot, "least");
            return result({
              kind: "choose",
              cards: [],
              ...(none ? { button: none } : {}),
            });
          }
          // Skip yes/no button when sim already shows targets (candidates.length > 0); next engine choice picks them.
          const button =
            shown("UseOnPlay", "UseV3OnPlay") ?? yesNoButtons(snapshot)?.yes;
          if (!button || step.candidates.length > 0) continue;
          return result({ kind: "choose", cards: [], button });
        }
        case "cost":
          take(action);
          return result({ kind: "choose", cards: [], guess: option.cost });
        case "position": {
          const button =
            (option.position === "top"
              ? shown("MoveToTop", "TopDeckToTop", "AddTopLife", "TakeTopLife")
              : shown(
                  "MoveToBottom",
                  "TopDeckToBottom",
                  "AddBottomLife",
                  "TakeBottomLife",
                )) ?? labelled(option.position);
          if (button) {
            take(action);
            return result({ kind: "choose", cards: [], button });
          }
          const most = amountButton(snapshot, "most");
          if (most) {
            take(action);
            return result({ kind: "choose", cards: [], button: most });
          }
          this.#leftToTheSim = true;
          return result({
            kind: "choose",
            ...(this.#ownPrompt(snapshot, step) ?? { cards: [] }),
          });
        }
        default:
          this.#leftToTheSim = true;
          return result({
            kind: "choose",
            ...(this.#ownPrompt(snapshot, step) ?? { cards: [] }),
          });
      }
    }
    return part("one prompt of the sim took more than six engine choices");
  }

  #ownPrompt(
    snapshot: TableSnapshot,
    step: Extract<SimStep, { kind: "effect" }>,
  ): { cards: string[]; button?: string; guess?: number } | undefined {
    if (typeof snapshot.guess === "number") {
      return { cards: [], guess: snapshot.guess };
    }
    const buttons = snapshot.buttons ?? [];
    const shows = (name: string): boolean => buttons.includes(name);
    const cards = (...ids: string[]): { cards: string[] } => ({ cards: ids });
    if (shows("FinalizeTopDeck")) return cards();
    const choices = buttons.flatMap((name, index) =>
      name === "V3Choice" ? [snapshot.labels?.[index] ?? ""] : [],
    );
    const restedPile = choices.findIndex((label) => /Rested Don/i.test(label));
    const activePile = choices.findIndex((label) => /Active Don/i.test(label));
    if (choices.length === 2 && restedPile >= 0 && activePile >= 0) {
      const other = snapshot.seat === "p1" ? "p2" : "p1";
      const theirs = snapshot.players[other].don;
      const engine = this.#state.players[other];
      const fromRested =
        theirs.rested > 0 &&
        (engine.restedDon.length < theirs.rested || theirs.active === 0);
      return {
        cards: [],
        button: `V3Choice#${(fromRested ? restedPile : activePile) + 1}`,
      };
    }
    if (choices.length > 0) {
      const amounts = choices.map((label) => {
        const number = /\d+/.exec(label);
        return number ? Number(number[0]) : Number.NaN;
      });
      const pick = amounts.every((amount) => Number.isFinite(amount))
        ? amounts.indexOf(Math.max(...amounts))
        : choices.length - 1;
      return { cards: [], button: `V3Choice#${pick + 1}` };
    }
    const use = ["UseV3OnPlay", "UseOnPlay"].find(shows);
    if (use && step.candidates.length === 0) return { cards: [], button: use };
    const named = this.#namedTargets.find((id) => step.candidates.includes(id));
    if (named) return cards(named);
    const attack = this.#state.activeAttack;
    if (attack) {
      const target = pairCards(this.#state, snapshot).get(
        attack.targetInstanceId,
      );
      if (target && step.candidates.includes(target)) return cards(target);
      const attacker = pairCards(this.#state, snapshot).get(
        attack.attackerInstanceId,
      );
      if (attacker && step.candidates.includes(attacker)) {
        return cards(attacker);
      }
    }
    const engineIdOf = new Map(
      [...pairCards(this.#state, snapshot)].map(([engineId, simId]) => [
        simId,
        engineId,
      ]),
    );
    const seat = snapshot.players[snapshot.seat];
    const engineSeat = this.#state.players[snapshot.seat];
    const given = step.candidates.filter((id) => {
      const engineId = engineIdOf.get(id);
      if (engineId === undefined) return false;
      if (id === seat.leader.id) {
        return engineSeat.leaderAttachedDon.length > seat.leader.don;
      }
      const shown = seat.characters.find((card) => card.id === id);
      const ours = engineSeat.board.find(
        (card) => card.instanceId === engineId,
      );
      return (
        shown !== undefined &&
        ours !== undefined &&
        (ours.attachedDon?.length ?? 0) > shown.don
      );
    });
    if (given.length > 0) {
      return cards(...given.slice(0, Math.max(1, step.remaining)));
    }
    const again = this.#lastChosen;
    if (
      again &&
      again.source === step.sourceCard &&
      step.candidates.includes(again.id)
    ) {
      return cards(again.id);
    }
    const numberOfSimCard = simCardNumbers(snapshot);
    if (
      step.candidates.length > 0 &&
      step.candidates.every((id) => !numberOfSimCard.has(id))
    ) {
      // Decline DON!! prompt if engine DON!! matches sim and no effect awaits; exclude Turn 1 where engine counts DON!! before sim shows it.
      const side = snapshot.players[snapshot.seat];
      const engine = this.#state.players[snapshot.seat];
      const waiting = awaits(this.#state);
      const untouched =
        engine.activeDon.length === side.don.active &&
        engine.restedDon.length === side.don.rested &&
        fieldDonCount(this.#state, snapshot.seat) ===
          side.don.active +
            side.don.rested +
            side.leader.don +
            side.characters.reduce((sum, card) => sum + card.don, 0);
      if (
        untouched &&
        snapshot.turn > 1 &&
        shows("Cancel") &&
        !(waiting.kind === "effect" && waiting.seat === snapshot.seat)
      ) {
        return { cards: [], button: "Cancel" };
      }
      return cards(...step.candidates.slice(0, Math.max(1, step.remaining)));
    }
    if (step.candidates.length <= 1) return cards(...step.candidates);
    if (buttons.some((name) => /^Select|^Confirm/.test(name))) return cards();
    return undefined;
  }

  #catchUpInsideEffect(
    snapshot: TableSnapshot,
    step: Extract<SimStep, { kind: "effect" }>,
  ): void {
    const numberOfSimCard = simCardNumbers(snapshot);
    const wanted = sorted(
      step.candidates.map((id) => numberOfSimCard.get(id) ?? id),
    );
    const offersThem = (state: GameState): boolean => {
      const waiting = awaits(state);
      if (waiting.kind !== "effect" || waiting.seat !== snapshot.seat) {
        return false;
      }
      const offered = getLegalActions(state, snapshot.seat).flatMap((offer) =>
        offer.type === "resolve-effect" && offer.option.kind === "card"
          ? [offer.option.card.cardNumber]
          : [],
      );
      if (sameList(sorted(offered), wanted)) return true;
      // Subset match needed because sim includes the current attack target when moving an attack, while engine excludes it.
      const left = [...wanted];
      return (
        offered.length > 0 &&
        offered.every((number) => {
          const at = left.indexOf(number);
          if (at < 0) return false;
          left.splice(at, 1);
          return true;
        })
      );
    };
    if (offersThem(this.#state)) return;
    interface Node {
      state: GameState;
      path: LegalAction[];
    }
    const queue: Node[] = [{ state: this.#state, path: [] }];
    let fallback: Node | undefined;
    let sameTable: Node | undefined;
    for (let visited = 0; queue.length > 0 && visited < 600; visited++) {
      const node = queue.shift()!;
      if (node.path.length > 0 && offersThem(node.state)) {
        const found = differences(node.state, snapshot);
        if (found.table.length === 0) {
          if (found.hidden.p1.length + found.hidden.p2.length === 0) {
            this.#adopt(node);
            return;
          }
          sameTable ??= node;
        }
        fallback ??= node;
      }
      if (node.path.length >= 4 || !node.state.pendingEffect) continue;
      const offered = getLegalActions(node.state, node.state.activePlayer);
      for (const offer of offered) {
        for (const action of waysToTake(offer, offered)) {
          try {
            queue.push({
              state: apply(node.state, action),
              path: [...node.path, action],
            });
          } catch {
            // Rejected transition is not a valid path.
          }
        }
      }
    }
    const best = sameTable ?? fallback;
    if (best) this.#adopt(best);
  }

  #adopt(node: { state: GameState; path: LegalAction[] }): void {
    this.#state = node.state;
    this.#actions.push(...node.path.map((action) => action.actionId));
  }

  #reconcile(
    snapshot: TableSnapshot,
    accept: "table" | "decision" = "table",
  ): { notes: string[]; answer?: SimMove } | { why: string; found: string[] } {
    interface Node {
      state: GameState;
      path: LegalAction[];
      by: PlayerId[];
    }
    const numberOfSimCard = simCardNumbers(snapshot);
    const fits = (state: GameState): boolean => {
      const waiting = awaits(state);
      if (
        waiting.seat !== snapshot.seat ||
        waiting.kind !== snapshot.step.kind
      ) {
        return false;
      }
      const step = snapshot.step;
      const attack = state.activeAttack;
      if ((step.kind !== "block" && step.kind !== "counter") || !attack) {
        return true;
      }
      const numberOf = (player: PlayerId, instanceId: string): string =>
        instanceId === `${player}-leader`
          ? state.players[player].leaderCardNumber
          : (state.players[player].board.find(
              (card) => card.instanceId === instanceId,
            )?.cardNumber ?? "");
      return (
        numberOf(attack.attackerPlayerId, attack.attackerInstanceId) ===
          numberOfSimCard.get(step.attacker) &&
        numberOf(attack.defenderPlayerId, attack.targetInstanceId) ===
          numberOfSimCard.get(step.target)
      );
    };
    const adopt = (
      node: Node,
      notes: readonly string[],
    ): { notes: string[] } => {
      const theirs = node.path.filter(
        (_, index) => node.by[index] === snapshot.person,
      );
      if (theirs.length > 0 && snapshot.person) {
        this.plays.push({
          at: this.#actions.length - node.path.length,
          turn: snapshot.turn,
          seat: snapshot.person,
          step: snapshot.step.kind,
          actions: theirs.map((action) => action.summary),
          by: "person",
        });
      }
      return {
        notes: [
          ...node.path
            .filter((_, index) => node.by[index] !== snapshot.person)
            .map(
              (action) =>
                `the engine stopped for "${action.summary}" and the sim did not`,
            ),
          ...notes,
        ],
      };
    };
    const battleNotes = (state: GameState): string[] => {
      const step = snapshot.step;
      const attack = state.activeAttack;
      if (
        (step.kind !== "block" && step.kind !== "counter") ||
        !attack ||
        step.counterPower === undefined ||
        attack.counterPower === step.counterPower
      ) {
        return [];
      }
      return [
        `Counter power in this battle: engine ${attack.counterPower}, sim ${step.counterPower}`,
      ];
    };
    const queue: Node[] = [{ state: this.#state, path: [], by: [] }];
    let visited = 0;
    let sameTable: Node | undefined;
    let close:
      | {
          node: Node;
          dealt: { orders: Record<PlayerId, string[][]>; state: GameState };
          notes: string[];
        }
      | undefined;
    const budget = snapshot.person ? 6000 : 2000;
    const depth = 7;
    while (queue.length > 0 && visited < budget) {
      const node = queue.shift()!;
      visited += 1;
      if (accept === "decision") {
        if (fits(node.state)) {
          this.#state = node.state;
          this.#actions.push(...node.path.map((action) => action.actionId));
          return adopt(node, []);
        }
      } else {
        // Keep searching at the same depth after a close match: e.g. Counter on Leader vs Character leaves identical card zones.
        if (close && node.path.length > close.node.path.length) break;
        const found = differences(node.state, snapshot);
        if (found.table.length === 0) {
          sameTable ??= node;
          if (fits(node.state)) {
            const dealt = this.#dealAs(node, snapshot, found);
            if (dealt) {
              const notes = [...found.notes, ...battleNotes(node.state)];
              if (notes.length === 0) {
                close = { node, dealt, notes };
                break;
              }
              close ??= { node, dealt, notes };
            }
          }
        }
      }
      if (node.path.length >= depth) continue;
      const actor = node.state.activePlayer;
      const offered = getLegalActions(node.state, actor);
      if (
        offered.length !== 1 &&
        !node.state.pendingEffect &&
        node.state.phase !== "trigger" &&
        actor !== snapshot.person
      ) {
        continue;
      }
      for (const offer of offered) {
        for (const action of waysToTake(offer, offered)) {
          try {
            queue.push({
              state: apply(node.state, action),
              path: [...node.path, action],
              by: [...node.by, actor],
            });
          } catch {
            // Rejected transition is not a valid path.
          }
        }
      }
    }
    if (close) {
      this.#orders = close.dealt.orders;
      this.#actions = [
        ...this.#actions,
        ...close.node.path.map((action) => action.actionId),
      ];
      this.#state = close.dealt.state;
      return adopt(close.node, close.notes);
    }
    if (accept === "decision") {
      const there = awaits(this.#state);
      return {
        why: `the sim is at ${snapshot.seat}'s ${snapshot.step.kind} and the engine at ${there.seat}'s ${there.kind}`,
        found: [],
      };
    }

    const waiting = awaits(this.#state);
    const found = differences(this.#state, snapshot);
    if (
      snapshot.step.kind === "block" &&
      waiting.kind === "counter" &&
      waiting.seat === snapshot.seat &&
      found.table.length === 0
    ) {
      return { notes: found.notes, answer: { kind: "no-block" } };
    }
    if (process.env.OPTCGSIM_DEBUG) {
      const now = awaits(this.#state);
      console.log(
        "DEBUG reconcile failed; engine waits on",
        now,
        getLegalActions(this.#state, this.#state.activePlayer).map((action) =>
          action.summary.slice(0, 70),
        ),
        "visited",
        visited,
        "sameTable",
        sameTable !== undefined,
      );
    }
    const where = sameTable ?? { state: this.#state };
    const there = awaits(where.state);
    const all = differences(where.state, snapshot);
    return {
      why:
        all.table.length > 0
          ? "the engine's table is not the sim's"
          : all.hidden.p1.length + all.hidden.p2.length > 0
            ? "the engine's hidden cards are not the sim's, and no shuffle explains it"
            : `the sim is at ${snapshot.seat}'s ${snapshot.step.kind} and the engine at ${there.seat}'s ${there.kind}`,
      found: [...all.table, ...all.hidden.p1, ...all.hidden.p2],
    };
  }

  #dealAs(
    node: { state: GameState; path: LegalAction[] },
    snapshot: TableSnapshot,
    found: Differences,
  ): { orders: Record<PlayerId, string[][]>; state: GameState } | undefined {
    if (found.hidden.p1.length + found.hidden.p2.length === 0) {
      return { orders: this.#orders, state: node.state };
    }
    const orders = { p1: [...this.#orders.p1], p2: [...this.#orders.p2] };
    for (const player of SEATS) {
      if (found.hidden[player].length === 0) continue;
      const dealt = node.state.recordedShuffles?.dealt[player];
      if (!dealt) return undefined;
      if (dealt.length <= orders[player].length) return undefined;
      const engine = node.state.players[player];
      const sim = snapshot.players[player];
      const numberOf = new Map<string, string>();
      for (const card of [
        ...engine.hand,
        ...engine.deck,
        ...engine.life,
        ...engine.board,
        ...engine.trash,
        ...(engine.stage ? [engine.stage] : []),
      ]) {
        numberOf.set(card.instanceId, card.cardNumber);
      }
      while (orders[player].length < dealt.length - 1) {
        const earlier = dealt[orders[player].length]!;
        if (earlier.some((id) => !numberOf.has(id))) return undefined;
        orders[player].push(earlier.map((id) => numberOf.get(id)!));
      }
      const latest = dealt[dealt.length - 1]!;
      const shuffled = new Set(latest);
      const simHand = Array.isArray(sim.hand) ? numbers(sim.hand) : [];
      for (const card of engine.hand) {
        if (shuffled.has(card.instanceId)) continue;
        const index = simHand.indexOf(card.cardNumber);
        if (index < 0) return undefined;
        simHand.splice(index, 1);
      }
      const order: string[] = [];
      const { deck, life } = piles(node.state, player, sim.life);
      for (const id of latest) {
        const inDeck = deck.findIndex((card) => card.instanceId === id);
        const inLife = life.findIndex((card) => card.instanceId === id);
        const number =
          inDeck >= 0
            ? sim.deck?.[inDeck]?.cardNumber
            : inLife >= 0
              ? sim.lifeCards?.[inLife]?.cardNumber
              : engine.hand.some((card) => card.instanceId === id)
                ? simHand.shift()
                : numberOf.get(id);
        if (number === undefined) return undefined;
        order.push(number);
      }
      const shuffledNumbers = latest.map((id) => numberOf.get(id) ?? "");
      if (!sameList(sorted(order), sorted(shuffledNumbers))) return undefined;
      orders[player].push(order);
    }
    let state: GameState;
    try {
      state = this.#replay(orders, [
        ...this.#actions,
        ...node.path.map((action) => action.actionId),
      ]);
    } catch {
      return undefined;
    }
    const after = differences(state, snapshot);
    return after.table.length +
      after.hidden.p1.length +
      after.hidden.p2.length ===
      0
      ? { orders, state }
      : undefined;
  }

  follow(simSnapshot: TableSnapshot): boolean {
    const snapshot = normalized(simSnapshot);
    if (snapshot.step.kind === "effect" || snapshot.step.kind === "trigger") {
      return false;
    }
    const reconciled = this.#reconcile(snapshot);
    this.unfollowed =
      "why" in reconciled
        ? {
            turn: snapshot.turn,
            step: snapshot.step.kind,
            why: reconciled.why,
            differences: reconciled.found,
          }
        : undefined;
    return !this.unfollowed;
  }

  abandon(why: string, snapshot?: TableSnapshot): void {
    this.#part({
      turn: snapshot?.turn ?? this.#state.turn,
      seat: snapshot?.seat ?? this.#state.activePlayer,
      step: snapshot?.step.kind ?? "main",
      why,
      differences: [],
    });
  }

  finish(winner: PlayerId | null): void {
    if (!this.divergence && this.#state.phase !== "finished") {
      const queue: { state: GameState; path: LegalAction[] }[] = [
        { state: this.#state, path: [] },
      ];
      for (let visited = 0; queue.length > 0 && visited < 6000; visited++) {
        const node = queue.shift()!;
        if (node.state.phase === "finished") {
          if (node.state.winner !== winner) continue;
          this.#adopt(node);
          break;
        }
        if (node.path.length >= 7) continue;
        const actor = node.state.activePlayer;
        const offered = getLegalActions(node.state, actor);
        if (
          offered.length !== 1 &&
          !node.state.pendingEffect &&
          node.state.phase !== "trigger" &&
          actor !== this.#person
        ) {
          continue;
        }
        for (const action of offered) {
          try {
            queue.push({
              state: apply(node.state, action),
              path: [...node.path, action],
            });
          } catch {
            // Rejected transition is not a valid path.
          }
        }
      }
    }
    const ours =
      this.#state.phase === "finished" ? this.#state.winner : undefined;
    const agrees = !this.divergence && ours === winner;
    this.ended = {
      winner,
      agrees,
      detail: this.divergence
        ? "the engine's game had already parted from the sim's"
        : ours === undefined
          ? `the sim ended the game for ${winner ?? "nobody"}, and the engine's game is still at ${awaits(this.#state).seat}'s ${awaits(this.#state).kind}`
          : agrees
            ? `both games end with ${winner ?? "nobody"} winning (${this.#state.resultReason ?? "no reason"})`
            : `the sim's winner is ${winner ?? "nobody"} and the engine's is ${ours ?? "nobody"}`,
    };
  }
}

function deckOf(side: SimSide): {
  leader: string;
  cards: Record<string, number>;
} {
  if (!side.deckList) throw new Error("a recorded game needs both deck lists");
  return { leader: side.leader.cardNumber, cards: countCards(side.deckList) };
}

function performable(
  action: LegalAction,
  ids: ReadonlyMap<string, string>,
  state: GameState,
): boolean {
  if (action.type === "resolve-effect" || action.type === "resolve-trigger") {
    return true;
  }
  try {
    return simMove(action, ids, state.phase).kind !== "defer";
  } catch {
    return false;
  }
}
