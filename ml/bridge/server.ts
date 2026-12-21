import { readFileSync, writeFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { createInterface } from "node:readline";
import {
  applyOfferedAction,
  assertGameStateInvariants,
  cloneGameData,
  createGame,
  nextInt,
  observe,
  rulesStamp,
  seedRng,
  simulateAction,
  toGameAction,
  type CardInstance,
  type GameState,
  type RngState,
} from "@one-piece-sim/engine-core";
import { acceptsSimulator, type Agent } from "@one-piece-sim/agents/local";
import {
  STANDARD_TIME_LIMIT,
  type LegalAction,
  type PlayerId,
} from "@one-piece-sim/protocol";
import { SELECTABLE_DECK_IDS } from "@one-piece-sim/decks";
import {
  TRAINING_DECK_IDS,
  createTrainingRulesAgent,
  resolveTrainingDeck,
  trainingDeckDivision,
  trainingManifest,
  TRAINING_DECK_VARIANTS,
} from "./decks.js";
import {
  RENDER_VERSION,
  historyFacts,
  renderDecision,
} from "../../packages/agents/src/scorer/render.js";
import { attackAudit } from "./attack-audit.js";
import { DecisionTokenizer } from "./decision-tokens.js";
import {
  compactDecision,
  type CompactDecision,
} from "../../packages/agents/src/scorer/compact.js";
import { prunedActions } from "../../packages/agents/src/scorer/dominance.js";
import { privilegedFeatures } from "./privileged.js";
import { importPosition } from "../../tools/table-bridge/position.js";
import type { TableSnapshot } from "../../tools/table-bridge/snapshot.js";
import {
  chooseWithCliffLookahead,
  isCliffDecision,
} from "../../tools/table-bridge/cliff-lookahead.js";
import {
  loadCompact,
  type CompactPack,
} from "../../packages/agents/src/scorer/pack.js";
import type { CompactModel } from "../../packages/agents/src/scorer/compact-model.js";

const AUDIT = process.env.SYS1_AUDIT === "1";
const PRIVILEGED = process.env.SYS1_PRIVILEGED === "1";
function loadCardRows(path: string): Map<string, number> {
  const numbers = Object.keys(
    JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>,
  ).sort();
  return new Map(numbers.map((number, index) => [number, index]));
}

const CARD_ROWS = process.env.SYS1_CARDS
  ? loadCardRows(process.env.SYS1_CARDS)
  : undefined;

const TOKENS =
  process.env.SYS1_TOKENIZER &&
  process.env.SYS1_CARDS &&
  process.env.SYS1_RENDERS !== "none"
    ? new DecisionTokenizer(process.env.SYS1_TOKENIZER, process.env.SYS1_CARDS)
    : undefined;

const RENDERS =
  process.env.SYS1_RENDERS === "none"
    ? []
    : (process.env.SYS1_RENDERS ?? String(RENDER_VERSION))
        .split(",")
        .map(Number);

const COMPACT = process.env.SYS1_COMPACT === "1";

const LOOKAHEAD_PACK = process.env.SYS1_LOOKAHEAD_PACK;
let lookaheadModel: CompactModel | undefined;
function lookaheadPilot(): CompactModel {
  if (!LOOKAHEAD_PACK)
    throw new Error("a lookahead seat needs SYS1_LOOKAHEAD_PACK");
  lookaheadModel ??= loadCompact(
    JSON.parse(readFileSync(LOOKAHEAD_PACK, "utf8")) as CompactPack,
  );
  return lookaheadModel;
}

const PROFILE = process.env.SYS1_PROFILE === "1";
let spent: Record<string, number> = {};

function timed<T>(stage: string, run: () => T): T {
  if (!PROFILE) return run();
  const start = performance.now();
  try {
    return run();
  } finally {
    spent[stage] = (spent[stage] ?? 0) + performance.now() - start;
  }
}

async function timedAsync<T>(stage: string, run: () => Promise<T>): Promise<T> {
  if (!PROFILE) return run();
  const start = performance.now();
  try {
    return await run();
  } finally {
    spent[stage] = (spent[stage] ?? 0) + performance.now() - start;
  }
}

function takeProfile(handled: number): Record<string, number> {
  const inside = ["rules", "compact", "pack", "privileged"].reduce(
    (sum, stage) => sum + (spent[stage] ?? 0),
    0,
  );
  const out = { ...spent, engine: handled - inside };
  spent = {};
  return out;
}

// Wire format unpacked by ml/sys1/env.py: raw-deflated little-endian float32s in [global, cards, options] order.
function pack(decision: CompactDecision) {
  const values = [
    ...decision.global,
    ...decision.cards.flat(),
    ...decision.options.flat(),
  ];
  return {
    cards: decision.cards.length,
    options: decision.options.length,
    deflated: deflateRawSync(new Float32Array(values), { level: 1 }).toString(
      "base64",
    ),
  };
}

function floats(values: number[]): string {
  return Buffer.from(new Float32Array(values).buffer).toString("base64");
}

const TRAINING_TIME_LIMIT = STANDARD_TIME_LIMIT;

const MAX_ACTIONS = 1500;

const LAST_STEP = process.env.SYS1_LAST_STEP
  ? `${process.env.SYS1_LAST_STEP}.${process.pid}`
  : undefined;

let lastStepBroken = false;

function markStep(game: Game, doing: string): void {
  if (!LAST_STEP || lastStepBroken) return;
  try {
    writeFileSync(
      LAST_STEP,
      JSON.stringify({
        error: `last step: ${doing}`,
        spec: game.spec,
        taken: game.taken,
      }),
    );
  } catch (error) {
    lastStepBroken = true;
    process.stderr.write(
      `SYS1_LAST_STEP: ${error instanceof Error ? error.message : String(error)}; not writing it\n`,
    );
  }
}

interface Game {
  state: GameState;
  starting: PlayerId;
  actions: number;
  rules: Partial<Record<PlayerId, Agent>>;
  pending: LegalAction[];
  log?: RecordedAction[];
  spec: ResetSpec & {
    p1: string;
    p2: string;
    timeLimit: typeof TRAINING_TIME_LIMIT;
  };
  taken: string[];
  ownDecks?: Record<PlayerId, Record<string, number>>;
  cliffs: { decisions: number; overrides: number };
}

interface RecordedAction {
  revision: number;
  actionId: string;
  turn: number;
  player: PlayerId;
  offered?: string[];
}

interface ResetSpec {
  id: number;
  p1: string;
  p2: string;
  seed: string;
  rules?: PlayerId | "both" | "none";
  startingPlayer?: PlayerId | "random";
  record?: boolean;
  snapshot?: TableSnapshot;
  lookahead?: PlayerId;
}

const games = new Map<number, Game>();

function act(game: Game, action: LegalAction, offered?: LegalAction[]): void {
  game.log?.push({
    revision: game.state.revision,
    actionId: action.actionId,
    turn: game.state.turn,
    player: game.state.activePlayer,
    ...(offered ? { offered: offered.map((a) => a.actionId) } : {}),
  });
  game.taken.push(action.actionId);
  game.state = applyOfferedAction(
    game.state,
    toGameAction(action, game.state.revision),
    action,
  ).state;
  game.actions += 1;
}

async function advance(id: number, game: Game) {
  while (game.state.phase !== "finished" && game.actions < MAX_ACTIONS) {
    const seat = game.state.activePlayer;
    const observation = observe(game.state, seat);
    const agent = game.rules[seat];
    markStep(game, agent ? `rules agent ${seat} choosing` : "offering");
    if (agent) {
      if (acceptsSimulator(agent)) {
        const frozen = game.state;
        agent.useSimulator((actionId) =>
          simulateAction(frozen, actionId, seat),
        );
      }
      const picked = await timedAsync("rules", () =>
        agent.chooseAction(observation),
      );
      markStep(game, `rules agent ${seat} applying ${picked.actionId}`);
      const chosen = observation.legalActions.find(
        (offer) => offer.actionId === picked.actionId,
      );
      if (!chosen)
        throw new Error(
          `rules agent ${seat} chose unoffered ${picked.actionId}`,
        );
      act(game, chosen);
      continue;
    }
    const pruned = prunedActions(observation);
    const offered = observation.legalActions.filter((_, i) => !pruned.has(i));
    if (offered.length === 1) {
      act(game, offered[0]!);
      continue;
    }
    game.pending = offered;
    const [primary, ...others] = RENDERS.map((version) => {
      const rendered = renderDecision(observation, version);
      return {
        version,
        state: rendered.state,
        actions: rendered.actions.filter((_, i) => !pruned.has(i)),
      };
    });
    return {
      id,
      seat,
      turn: observation.turn,
      ...(primary
        ? {
            render: primary.version,
            ...(TOKENS
              ? { tokens: TOKENS.decision(primary.state, primary.actions) }
              : { state: primary.state, actions: primary.actions }),
          }
        : {}),
      ...Object.fromEntries(
        others.map((other) => [
          `tokens_v${other.version}`,
          TOKENS!.decision(other.state, other.actions),
        ]),
      ),
      done: false,
      ...(COMPACT && CARD_ROWS
        ? {
            compact: ((rows) => timed("pack", () => pack(rows)))(
              timed("compact", () =>
                compactDecision(observation, offered, CARD_ROWS, {
                  ownDeck: game.ownDecks?.[seat] ?? deckList(game.spec[seat]),
                }),
              ),
            ),
          }
        : {}),
      ...(AUDIT
        ? { audit: attackAudit(game.state, observation, offered) }
        : {}),
      ...(PRIVILEGED
        ? {
            privileged: timed("privileged", () => ({
              packed: floats(privilegedFeatures(game.state, seat)),
            })),
          }
        : {}),
    };
  }
  game.pending = [];
  const truncated = game.state.phase !== "finished";
  return {
    id,
    done: true,
    winner: game.state.winner,
    starting: game.starting,
    truncated,
    ...(truncated ? { capped: game.state.turnPlayerId } : {}),
    ...(game.spec.lookahead ? { cliffs: game.cliffs } : {}),
    turn: game.state.turn,
    ...(game.log
      ? {
          trace: {
            rules: rulesStamp(),
            timeLimit: TRAINING_TIME_LIMIT,
            actions: game.log,
          },
        }
      : {}),
  };
}

function collectReferencedStrings(value: unknown, out: Set<string>): void {
  if (!value) return;
  if (typeof value === "string") {
    out.add(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectReferencedStrings(item, out);
    return;
  }
  if (typeof value === "object") {
    for (const val of Object.values(value as Record<string, unknown>)) {
      collectReferencedStrings(val, out);
    }
  }
}

function shuffleInPlace(items: CardInstance[], rng: RngState): RngState {
  let state = rng;
  for (let i = items.length - 1; i > 0; i -= 1) {
    const step = nextInt(state, i + 1);
    state = step.state;
    const j = step.value;
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return state;
}

function determinizeHiddenState(
  state: GameState,
  offered: readonly LegalAction[],
  reseed: string,
): GameState {
  const { events, ...position } = state;
  const copy: GameState = { ...cloneGameData(position), events: [...events] };
  const viewer = copy.activePlayer;
  const oppId: PlayerId = viewer === "p1" ? "p2" : "p1";
  const self = copy.players[viewer];
  const opp = copy.players[oppId];

  const pinned = new Set<string>();
  collectReferencedStrings(copy.pendingEffect, pinned);
  collectReferencedStrings(copy.pendingTrigger, pinned);
  collectReferencedStrings(offered, pinned);
  if (self.knownOwnDeckTop) pinned.add(self.knownOwnDeckTop.instanceId);
  if (self.knownOpponentDeckTop)
    pinned.add(self.knownOpponentDeckTop.instanceId);

  let rng = seedRng(reseed);

  const selfDeckIdx: number[] = [];
  const selfLifeIdx: number[] = [];
  const selfPool: CardInstance[] = [];
  for (let i = 0; i < self.deck.length; i += 1) {
    const c = self.deck[i]!;
    if (!pinned.has(c.instanceId)) {
      selfDeckIdx.push(i);
      selfPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
    }
  }
  for (let i = 0; i < self.life.length; i += 1) {
    const c = self.life[i]!;
    if (!c.faceUp && !pinned.has(c.instanceId)) {
      selfLifeIdx.push(i);
      selfPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
    }
  }
  rng = shuffleInPlace(selfPool, rng);
  let sp = 0;
  for (const idx of selfDeckIdx) self.deck[idx] = selfPool[sp++]!;
  for (const idx of selfLifeIdx) self.life[idx] = selfPool[sp++]!;

  const knownOppHand = historyFacts(
    observe(copy, viewer, undefined, [...offered]),
  ).known;
  const pinnedOppHandIdx = new Set<number>();
  for (const cardNum of knownOppHand) {
    const found = opp.hand.findIndex(
      (c, idx) =>
        !pinnedOppHandIdx.has(idx) &&
        !pinned.has(c.instanceId) &&
        c.cardNumber === cardNum,
    );
    if (found >= 0) pinnedOppHandIdx.add(found);
  }

  const oppHandIdx: number[] = [];
  const oppDeckIdx: number[] = [];
  const oppLifeIdx: number[] = [];
  const oppPool: CardInstance[] = [];
  for (let i = 0; i < opp.hand.length; i += 1) {
    const c = opp.hand[i]!;
    if (!pinnedOppHandIdx.has(i) && !pinned.has(c.instanceId)) {
      oppHandIdx.push(i);
      oppPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
    }
  }
  for (let i = 0; i < opp.deck.length; i += 1) {
    const c = opp.deck[i]!;
    if (!pinned.has(c.instanceId)) {
      oppDeckIdx.push(i);
      oppPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
    }
  }
  for (let i = 0; i < opp.life.length; i += 1) {
    const c = opp.life[i]!;
    if (!c.faceUp && !pinned.has(c.instanceId)) {
      oppLifeIdx.push(i);
      oppPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
    }
  }
  rng = shuffleInPlace(oppPool, rng);
  let op = 0;
  for (const idx of oppHandIdx) opp.hand[idx] = oppPool[op++]!;
  for (const idx of oppDeckIdx) opp.deck[idx] = oppPool[op++]!;
  for (const idx of oppLifeIdx) opp.life[idx] = oppPool[op++]!;

  delete opp.knownOwnDeckTop;
  delete opp.knownOpponentDeckTop;
  copy.rngState = rng;
  assertGameStateInvariants(copy);
  return copy;
}

function snapshotDeckCounts(
  state: GameState,
  seat: PlayerId,
  explicit?: readonly string[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (explicit && explicit.length > 0) {
    for (const num of explicit) counts[num] = (counts[num] ?? 0) + 1;
    return counts;
  }
  const p = state.players[seat];
  for (const c of [
    ...p.deck,
    ...p.hand,
    ...p.board,
    ...(p.stage ? [p.stage] : []),
    ...p.trash,
    ...p.life,
  ]) {
    counts[c.cardNumber] = (counts[c.cardNumber] ?? 0) + 1;
  }
  return counts;
}

function rulesAgentFor(deckId: string): Agent {
  try {
    return createTrainingRulesAgent(deckId);
  } catch {
    return createTrainingRulesAgent(TRAINING_DECK_IDS[0]!);
  }
}

async function reset(spec: ResetSpec) {
  const p1 = spec.p1 === "random" ? pick(spec.seed, 1) : spec.p1;
  const p2 = spec.p2 === "random" ? pick(spec.seed, 2, p1) : spec.p2;
  const seats: PlayerId[] =
    spec.rules === "both"
      ? ["p1", "p2"]
      : spec.rules && spec.rules !== "none"
        ? [spec.rules]
        : [];
  let state: GameState;
  let starting: PlayerId;
  let ownDecks: Record<PlayerId, Record<string, number>> | undefined;
  if (spec.snapshot) {
    const imported = importPosition(spec.snapshot);
    imported.state.timeLimit = TRAINING_TIME_LIMIT;
    const initialOffered = observe(
      imported.state,
      imported.state.activePlayer,
    ).legalActions;
    state = determinizeHiddenState(imported.state, initialOffered, spec.seed);
    assertGameStateInvariants(state);
    starting =
      spec.snapshot.first ??
      (spec.snapshot.turn % 2 === 1
        ? spec.snapshot.turnPlayer
        : spec.snapshot.turnPlayer === "p1"
          ? "p2"
          : "p1");
    ownDecks = {
      p1: snapshotDeckCounts(state, "p1", spec.snapshot.players.p1.deckList),
      p2: snapshotDeckCounts(state, "p2", spec.snapshot.players.p2.deckList),
    };
  } else {
    state = createGame({
      gameId: `sys1-rl-${spec.id}-${spec.seed}`,
      p1: resolveTrainingDeck(p1),
      p2: resolveTrainingDeck(p2),
      seed: spec.seed,
      startingPlayer: spec.startingPlayer ?? "random",
      timeLimit: TRAINING_TIME_LIMIT,
    });
    starting = state.activePlayer;
  }
  const game: Game = {
    state,
    starting,
    actions: 0,
    rules: Object.fromEntries(
      seats.map((seat) => [seat, rulesAgentFor(seat === "p1" ? p1 : p2)]),
    ),
    pending: [],
    ...(spec.record ? { log: [] } : {}),
    ...(ownDecks ? { ownDecks } : {}),
    spec: { ...spec, p1, p2, timeLimit: TRAINING_TIME_LIMIT },
    taken: [],
    cliffs: { decisions: 0, overrides: 0 },
  };
  games.set(spec.id, game);
  return { ...(await advance(spec.id, game)), p1, p2 };
}

const deckLists = new Map<string, Record<string, number>>();

function deckList(deckId: string): Record<string, number> {
  let list = deckLists.get(deckId);
  if (!list) {
    list = {};
    for (const number of resolveTrainingDeck(deckId).cards)
      list[number] = (list[number] ?? 0) + 1;
    deckLists.set(deckId, list);
  }
  return list;
}

function pick(seed: string, salt: number, other?: string): string {
  let hash = salt;
  for (let index = 0; index < seed.length; index += 1)
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  const pool = TRAINING_DECK_IDS.filter((deck) => deck !== other);
  return pool[hash % pool.length]!;
}

async function guarded(
  id: number,
  run: () => Promise<Record<string, unknown>>,
  requested?: ResetSpec,
): Promise<Record<string, unknown>> {
  try {
    return await run();
  } catch (error) {
    const game = games.get(id);
    games.delete(id);
    return {
      id,
      done: true,
      winner: null,
      truncated: true,
      failed: {
        error: error instanceof Error ? error.message : String(error),
        ...(game
          ? { spec: game.spec, taken: game.taken }
          : { spec: requested, taken: [] }),
      },
    };
  }
}

async function step(id: number, action: number) {
  const game = games.get(id);
  if (!game) throw new Error(`Unknown game ${id}`);
  let chosen = game.pending[action];
  if (!chosen) throw new Error(`game ${id}: no pending action ${action}`);
  const seat = game.state.activePlayer;
  if (game.spec.lookahead === seat) {
    const observation = observe(game.state, seat);
    if (isCliffDecision(observation)) {
      game.cliffs.decisions += 1;
      const model = lookaheadPilot();
      const picked = await chooseWithCliffLookahead(
        game.state,
        seat,
        observation,
        model,
        model,
        game.ownDecks?.[seat] ?? deckList(game.spec[seat]),
      );
      const override = picked.overridden
        ? game.pending.find((a) => a.actionId === picked.action.actionId)
        : undefined;
      if (override && override.actionId !== chosen.actionId) {
        game.cliffs.overrides += 1;
        chosen = override;
      }
    }
  }
  markStep(game, `applying ${chosen.actionId}`);
  act(game, chosen, game.pending);
  return advance(id, game);
}

async function dispatch(request: Record<string, unknown>): Promise<unknown> {
  switch (request.cmd) {
    case "decks":
      return {
        decks: [...TRAINING_DECK_IDS],
        divisions: Object.fromEntries(
          TRAINING_DECK_IDS.map((deck) => [deck, trainingDeckDivision(deck)]),
        ),
        variants: TRAINING_DECK_VARIANTS,
        leaders: Object.fromEntries(
          TRAINING_DECK_IDS.map((deck) => [
            deck,
            trainingManifest(deck)?.leader,
          ]),
        ),
        selectable: [...SELECTABLE_DECK_IDS],
      };
    case "reset": {
      const results = [];
      for (const spec of request.games as ResetSpec[])
        results.push(await guarded(spec.id, () => reset(spec), spec));
      return { results };
    }
    case "step": {
      const results = [];
      for (const entry of request.actions as {
        id: number;
        action: number;
        next?: ResetSpec;
      }[]) {
        const result = await guarded(entry.id, () =>
          step(entry.id, entry.action),
        );
        const next = entry.next;
        results.push(
          result.done && next
            ? {
                ...result,
                next: await guarded(next.id, () => reset(next), next),
              }
            : result,
        );
      }
      return { results };
    }
    default:
      throw new Error(`Unknown cmd ${String(request.cmd)}`);
  }
}

// Requests must stay serialized in arrival order: the client pairs replies by position, so concurrent async handling would interleave them.
let queue: Promise<void> = Promise.resolve();
createInterface({ input: process.stdin, crlfDelay: Infinity }).on(
  "line",
  (line) => {
    if (!line.trim()) return;
    queue = queue.then(async () => {
      try {
        const request = timed(
          "parse",
          () => JSON.parse(line) as Record<string, unknown>,
        );
        const handled = performance.now();
        const result = await dispatch(request);
        if (PROFILE && result && typeof result === "object")
          (result as Record<string, unknown>).profile = takeProfile(
            performance.now() - handled,
          );
        const text = timed("stringify", () => JSON.stringify(result));
        timed("write", () => process.stdout.write(`${text}\n`));
      } catch (error) {
        process.stdout.write(
          `${JSON.stringify({ error: error instanceof Error ? error.message : String(error) })}\n`,
        );
      }
    });
  },
);
