import {
  FirstLegalAgent,
  GenericRulesAgent,
  RegistryRulesAgent,
  SeededRandomAgent,
  type Agent,
} from "@one-piece-sim/agents/local";
import {
  isLearnedModelMessage,
  learnedModel,
  receiveLearnedModel,
  type LearnedModelMessage,
} from "./learned-model-source.js";
import {
  adapterFor,
  requestGpuDevice,
  type CompactAdapter,
  type CompactPack,
  type CompactScorerAgent,
} from "@one-piece-sim/agents/scorer";
import { createCompactScorerAgent } from "./compact-loader.js";
import {
  ClaudeChatClient,
  LlmAgent,
  llmMatchContext,
} from "@one-piece-sim/agents/llm-browser";
import { findDeckManifest, type DeckManifest } from "@one-piece-sim/decks";
import type { GameObservation } from "@one-piece-sim/protocol";
import type { ControllerKind } from "./controller.js";
import { rulesSeatLeader } from "./rules-seat.js";

const scorers = new Map<string, Promise<CompactScorerAgent>>();
let gpuDevice: ReturnType<typeof requestGpuDevice> | undefined;

function loadedScorer(
  pack: CompactPack,
  adapter?: CompactAdapter,
): Promise<CompactScorerAgent> {
  const key = adapter?.deck.id ?? "";
  const cached = scorers.get(key);
  if (cached) return cached;
  const loading = (async () => {
    const device = await (gpuDevice ??= requestGpuDevice());
    return createCompactScorerAgent(pack, adapter, device);
  })();
  scorers.set(key, loading);
  return loading;
}

interface ChooseRequest {
  id: number;
  agentKey: string;
  controller: Exclude<ControllerKind, "human">;
  deckId: string;
  deckManifest?: DeckManifest;
  seed: string;
  observation: GameObservation;
  /** Claude seats only: the player's own Anthropic API key, and the deck across the table. */
  apiKey?: string;
  opponentDeckId?: string;
  opponentDeckManifest?: DeckManifest;
}

type WorkerMessage = ChooseRequest | LearnedModelMessage;

const agents = new Map<string, Agent>();

function createAgent(request: ChooseRequest): Agent {
  if (request.controller === "first") return new FirstLegalAgent();
  if (request.controller === "random") {
    return new SeededRandomAgent(`${request.seed}:${request.agentKey}`);
  }
  if (request.controller === "scorer") {
    const manifest = request.deckManifest ?? findDeckManifest(request.deckId);
    const own = manifest?.cards;
    return {
      async chooseAction(observation) {
        const { pack, adapters } = await learnedModel();
        const adapter = manifest ? adapterFor(adapters, manifest) : undefined;
        const scorer = await loadedScorer(pack, adapter);
        const seat = own ? scorer.withDeck(own) : scorer;
        return seat.chooseAction(observation);
      },
    };
  }
  if (request.controller === "llm") return createClaudeAgent(request);
  const leader = rulesSeatLeader(request.deckId, request.deckManifest);
  return leader ? new RegistryRulesAgent(leader) : new GenericRulesAgent();
}

function createClaudeAgent(request: ChooseRequest): Agent {
  if (!request.apiKey) {
    throw new Error(
      "Claude needs an Anthropic API key; add one from the Claude seat.",
    );
  }
  const client = new ClaudeChatClient({
    apiKey: request.apiKey,
    browser: true,
  });
  const own = request.deckManifest ?? findDeckManifest(request.deckId);
  const opponent =
    request.opponentDeckManifest ??
    (request.opponentDeckId
      ? findDeckManifest(request.opponentDeckId)
      : undefined);
  const context =
    own && opponent && request.opponentDeckId
      ? llmMatchContext(request.deckId, own, request.opponentDeckId, opponent)
      : undefined;
  return new LlmAgent(client, context);
}

self.addEventListener("message", (event: MessageEvent<WorkerMessage>) => {
  if (isLearnedModelMessage(event.data)) {
    receiveLearnedModel(event.data);
    return;
  }
  const request = event.data;
  void Promise.resolve()
    .then(() => {
      const agent = agents.get(request.agentKey) ?? createAgent(request);
      agents.set(request.agentKey, agent);
      return agent.chooseAction(request.observation);
    })
    .then((action) => {
      self.postMessage({ id: request.id, actionId: action.actionId });
    })
    .catch((error: unknown) => {
      self.postMessage({
        id: request.id,
        error: error instanceof Error ? error.message : String(error),
      });
    });
});
