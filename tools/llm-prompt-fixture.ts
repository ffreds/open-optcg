import { readFileSync, writeFileSync } from "node:fs";
import { GameService } from "@one-piece-sim/engine-core";
import { resolveMatchDecks } from "@one-piece-sim/decks";
import { LlmAgent } from "@one-piece-sim/agents/llm";
import { llmMatchContext } from "@one-piece-sim/agents/llm-dossiers";
import { parseExportedMatch } from "../packages/web/src/diagnostics.js";
import type { LlmChatClient, LlmChatRequest } from "@one-piece-sim/agents/llm";
import type { PlayerId } from "@one-piece-sim/protocol";
import { flagString, manifestFor, parseFlags } from "./cli-helpers.js";

const flags = parseFlags(process.argv.slice(2));
const file = flagString(flags, "file", "");
const seat = flagString(flags, "seat", "p2") as PlayerId;
const count = Number(flagString(flags, "count", "3"));
const out = flagString(flags, "out", "llm-prompt-fixture.json");
const minOptions = Number(flagString(flags, "min-options", "8"));
const fromTurn = Number(flagString(flags, "from-turn", "0"));

const CAPTURED = "PROMPT_FIXTURE_CAPTURED";

class RecordingClient implements LlmChatClient {
  request: LlmChatRequest | undefined;
  async complete(request: LlmChatRequest): Promise<never> {
    this.request = request;
    throw new Error(CAPTURED);
  }
}

const match = parseExportedMatch(readFileSync(file, "utf8"));
const { config } = match;
const service = new GameService();
let observation = service.create({
  ...resolveMatchDecks(config),
  seed: config.seed,
  ...(config.seedMode ? { seedMode: config.seedMode } : {}),
  startingPlayer: config.startingPlayer,
  ...(config.timeLimit ? { timeLimit: config.timeLimit } : {}),
});

const selfDeck = seat === "p1" ? config.p1Deck : config.p2Deck;
const oppDeck = seat === "p1" ? config.p2Deck : config.p1Deck;
const selfManifest = manifestFor(
  selfDeck,
  seat === "p1" ? config.p1CustomDeck : config.p2CustomDeck,
);
const oppManifest = manifestFor(
  oppDeck,
  seat === "p1" ? config.p2CustomDeck : config.p1CustomDeck,
);
const selfDossier =
  (seat === "p1" ? config.p1Dossier : config.p2Dossier) ?? selfDeck;
const oppDossier =
  (seat === "p1" ? config.p2Dossier : config.p1Dossier) ?? oppDeck;

const recorder = new RecordingClient();
const llm = new LlmAgent(
  recorder,
  llmMatchContext(selfDossier, selfManifest, oppDossier, oppManifest),
);

interface Captured {
  revision: number;
  turn: number;
  phase: string;
  options: number;
  messages: LlmChatRequest["messages"];
  promptCacheKey: string | undefined;
}
const captured: Captured[] = [];

for (const actionId of match.actions) {
  if (captured.length >= count) break;
  const acting = observation.activePlayer;
  if (
    acting === seat &&
    observation.turn >= fromTurn &&
    observation.legalActions.length >= minOptions
  ) {
    llm.reset();
    llm.usePlanner(service.plannerFor(observation.gameId, seat));
    try {
      await llm.chooseAction(observation);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes(CAPTURED)) {
        throw error;
      }
    }
    const request = recorder.request;
    if (request) {
      captured.push({
        revision: observation.revision + 1,
        turn: observation.turn,
        phase: observation.phase,
        options: observation.legalActions.length,
        messages: request.messages,
        promptCacheKey: request.promptCacheKey,
      });
    }
  }
  observation = service.act(observation.gameId, observation.revision, actionId);
}

const chars = (text: string) => `${(text.length / 1024).toFixed(1)}KB`;
for (const item of captured) {
  console.log(
    `r${item.revision} t${item.turn} ${item.phase}: ${item.options} options; ` +
      `system ${chars(item.messages[0]!.content)}, ` +
      `position ${chars(item.messages[1]?.content ?? "")}`,
  );
}
writeFileSync(
  out,
  JSON.stringify({ file, seat, deck: selfDeck, captured }, null, 2),
);
console.log(`\n${captured.length} decisions -> ${out}`);
