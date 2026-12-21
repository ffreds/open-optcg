import type { Agent } from "@one-piece-sim/agents/local";
import {
  type CompactScorerAgent,
  adapterFor,
  isCompactPack,
  requestGpuDevice,
} from "@one-piece-sim/agents/scorer";
import { createCompactScorerAgent } from "./compact-loader.js";
import { findDeckManifest, type DeckManifest } from "@one-piece-sim/decks";
import {
  matchupSeed,
  offerSample,
  playAnalyticsGame,
  type AnalyticsGame,
  type SampleGame,
} from "./analytics.js";
import {
  isLearnedModelMessage,
  learnedModel,
  receiveLearnedModel,
  type LearnedModel,
  type LearnedModelMessage,
} from "./learned-model-source.js";

export type AnalyticsPilot = "rules" | "scorer";

interface RunRequest {
  type: "run";
  runId: number;
  pairs: Array<[string, string]>;
  seeds: number;
  seedPrefix: string;
  maxActions: number;
  customDecks?: Record<string, DeckManifest>;
  pilot?: AnalyticsPilot;
  shard?: { index: number; count: number };
}

interface CancelRequest {
  type: "cancel";
}

export type AnalyticsRequest = RunRequest | CancelRequest;

export type AnalyticsResponse =
  | { type: "started"; runId: number; total: number }
  | {
      type: "game";
      runId: number;
      game: AnalyticsGame;
      completed: number;
      sample?: SampleGame;
    }
  | { type: "done"; runId: number; cancelled: boolean }
  | { type: "error"; runId: number; message: string };

let activeRunId = 0;

self.addEventListener(
  "message",
  (event: MessageEvent<AnalyticsRequest | LearnedModelMessage>) => {
    if (isLearnedModelMessage(event.data)) {
      receiveLearnedModel(event.data);
      return;
    }
    if (event.data.type === "cancel") {
      activeRunId = 0;
      return;
    }
    void run(event.data);
  },
);

const models = new Map<string, CompactScorerAgent>();
let gpu: Awaited<ReturnType<typeof requestGpuDevice>> | undefined;
const GPU_CONCURRENT_GAMES = 16;

function learnedSeat(
  { pack, adapters }: LearnedModel,
  deckId: string,
  custom: Readonly<Record<string, DeckManifest>>,
): Agent {
  if (!isCompactPack(pack)) throw new Error("SCORER_PACK_MISSING");
  const manifest = custom[deckId] ?? findDeckManifest(deckId);
  const adapter = manifest ? adapterFor(adapters, manifest) : undefined;
  const key = adapter?.deck.id ?? "";
  let model = models.get(key);
  if (!model) {
    model = createCompactScorerAgent(pack, adapter, gpu);
    models.set(key, model);
  }
  return manifest ? model.withDeck(manifest.cards) : model;
}

async function run(request: RunRequest): Promise<void> {
  activeRunId = request.runId;
  const shard = request.shard ?? { index: 0, count: 1 };
  const custom = request.customDecks ?? {};
  post({
    type: "started",
    runId: request.runId,
    total: request.pairs.length * request.seeds,
  });
  let learned: LearnedModel | null = null;
  if (request.pilot === "scorer") {
    try {
      learned = await learnedModel();
    } catch (error) {
      post({
        type: "error",
        runId: request.runId,
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    if (gpu === undefined) gpu = await requestGpuDevice();
  }
  const games: Array<{
    firstDeck: string;
    secondDeck: string;
    index: number;
    order: number;
  }> = [];
  let order = 0;
  for (const [firstDeck, secondDeck] of request.pairs)
    for (let index = 0; index < request.seeds; index += 1) {
      if (order % shard.count === shard.index)
        games.push({ firstDeck, secondDeck, index, order });
      order += 1;
    }
  const samples = new Map<string, SampleGame>();
  const cancelled = () => activeRunId !== request.runId;
  let completed = 0;
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < games.length && !cancelled()) {
      const { firstDeck, secondDeck, index, order } = games[next]!;
      next += 1;
      const { actionIds, ...game }: AnalyticsGame = await playAnalyticsGame({
        firstDeck,
        secondDeck,
        seed: matchupSeed(request.seedPrefix, firstDeck, secondDeck, index),
        maxActions: request.maxActions,
        recordActions: true,
        ...(request.customDecks ? { customDecks: request.customDecks } : {}),
        ...(learned
          ? {
              agents: {
                first: learnedSeat(learned, firstDeck, custom),
                second: learnedSeat(learned, secondDeck, custom),
              },
            }
          : {}),
      });
      if (cancelled()) return;
      completed += 1;
      const sample: SampleGame | undefined =
        game.winner && actionIds
          ? {
              firstDeck,
              secondDeck,
              seed: game.seed,
              winner: game.winner,
              order,
              actionIds,
            }
          : undefined;
      post({
        type: "game",
        runId: request.runId,
        game,
        completed,
        ...(sample && offerSample(samples, sample) ? { sample } : {}),
      });
      await yieldToEventLoop();
    }
  };
  try {
    const lanes = learned && gpu ? GPU_CONCURRENT_GAMES : 1;
    await Promise.all(Array.from({ length: lanes }, lane));
    post({ type: "done", runId: request.runId, cancelled: cancelled() });
  } catch (error) {
    post({
      type: "error",
      runId: request.runId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

// Uses MessageChannel for a macrotask yield (letting cancel messages land) without setTimeout(0)'s 4ms browser nesting clamp.
const yieldChannel = new MessageChannel();
const yieldWaiters: Array<() => void> = [];
yieldChannel.port1.onmessage = () => yieldWaiters.shift()?.();

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    yieldWaiters.push(resolve);
    yieldChannel.port2.postMessage(null);
  });
}

function post(response: AnalyticsResponse): void {
  self.postMessage(response);
}
