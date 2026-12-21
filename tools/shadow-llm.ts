import { readFileSync } from "node:fs";
import { GameService } from "@one-piece-sim/engine-core";
import { resolveMatchDecks } from "@one-piece-sim/decks";
import { LlmAgent } from "@one-piece-sim/agents/llm";
import { createChatClient } from "@one-piece-sim/agents/chat-client";
import { llmMatchContext } from "@one-piece-sim/agents/llm-dossiers";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { rulesSeatLeader } from "../packages/web/src/rules-seat.js";
import { parseExportedMatch } from "../packages/web/src/diagnostics.js";
import { loadDotEnv } from "./load-env.js";
import {
  flagString,
  manifestFor,
  optionalFlagString,
  parseFlags,
} from "./cli-helpers.js";
import type { GameObservation, PlayerId } from "@one-piece-sim/protocol";

loadDotEnv();

const flags = parseFlags(process.argv.slice(2));
const file = optionalFlagString(flags, "file")!;
const seat = flagString(flags, "seat", "p2") as PlayerId;
const onlyRevisions = optionalFlagString(flags, "revisions")
  ?.split(",")
  .map(Number);
const repeats = Number(flagString(flags, "repeat", "1"));
const recordedContext = flags.has("recorded-context");
const effort = optionalFlagString(flags, "effort");

const text = readFileSync(file, "utf8");
const match = parseExportedMatch(text);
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

const model = optionalFlagString(flags, "model") ?? process.env.LLM_MODEL!;
const client = createChatClient({
  model,
  sessionLabel: `shadow:${selfDeck}`,
  reasoningSummary: flags.has("provider-summary") ? "auto" : null,
});
const selfDossier =
  (seat === "p1" ? config.p1Dossier : config.p2Dossier) ?? selfDeck;
const oppDossier =
  (seat === "p1" ? config.p2Dossier : config.p1Dossier) ?? oppDeck;
const llm = new LlmAgent(
  client,
  llmMatchContext(selfDossier, selfManifest, oppDossier, oppManifest),
  effort
    ? { reasoningEffort: { default: effort as "low" | "medium" | "high" } }
    : undefined,
);
const rulesLeader = rulesSeatLeader(selfDeck, selfManifest);
const rules = (rulesLeader
  ? new RegistryRulesAgent(rulesLeader)
  : createRulesAgent(selfDeck)) as never as {
  chooseAction: (o: GameObservation) => Promise<{ actionId: string }>;
  lastDecision?: { reasons?: string[]; moduleId?: string };
};

function replayTo(revision: number): GameObservation {
  let scratch = service.create({
    ...resolveMatchDecks(config),
    seed: config.seed,
    ...(config.seedMode ? { seedMode: config.seedMode } : {}),
    startingPlayer: config.startingPlayer,
    ...(config.timeLimit ? { timeLimit: config.timeLimit } : {}),
  });
  for (const actionId of match.actions) {
    if (scratch.revision === revision) break;
    scratch = service.act(scratch.gameId, scratch.revision, actionId);
  }
  return scratch;
}

async function walkPlan(revision: number) {
  let scratch = replayTo(revision);
  const before = scratch.self.activeDon;
  const names = new Map(
    scratch.self.board.map((c) => [c.instanceId, c.cardNumber]),
  );
  const attachments = new Map<string, number>();
  let first: string | undefined;
  let attack: string | undefined;
  const defence: string[] = [];
  for (let step = 0; step < 40 && scratch.activePlayer === seat; step += 1) {
    llm.usePlanner(service.plannerFor(scratch.gameId, seat));
    const chosen = await llm.chooseAction(scratch);
    first ??= chosen.actionId;
    if (chosen.type === "attach-don") {
      const id = (chosen as { targetInstanceId: string }).targetInstanceId;
      attachments.set(id, (attachments.get(id) ?? 0) + 1);
    }
    if (chosen.type === "attack") {
      const a = chosen as unknown as {
        attackPower: number;
        counterShortfall: number;
      };
      attack = `attack at ${a.attackPower} (needs ${a.counterShortfall} Counter)`;
      break;
    }
    if (
      chosen.type === "counter" ||
      chosen.type === "activate-counter-event" ||
      chosen.type === "block"
    ) {
      defence.push(chosen.summary);
    }
    if (chosen.type === "pass") {
      if (scratch.phase !== "main") defence.push("no further counters");
      break;
    }
    scratch = service.act(scratch.gameId, scratch.revision, chosen.actionId);
  }
  const given = [...attachments]
    .map(
      ([id, n]) =>
        `${id === `${seat}-leader` ? "Leader" : (names.get(id) ?? id)} x${n}`,
    )
    .join(", ");
  const spent = [...attachments.values()].reduce((sum, n) => sum + n, 0);
  if (defence.length > 0) {
    return { first: first ?? "?", line: defence.join(" then ") };
  }
  return {
    first: first ?? "?",
    line: [
      given ? `DON!! ${given}` : "no DON!! given",
      attack ?? "no attack",
      `${before - spent} DON!! left`,
    ].join("; "),
  };
}

async function askRecorded(revision: number) {
  const entry = readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .find(
      (candidate) =>
        candidate["revision"] === revision + 1 &&
        (candidate["llm"] as { rawRequest?: unknown } | undefined)?.rawRequest,
    );
  if (!entry)
    return { first: "?", line: `no recorded request at r${revision}` };
  const raw = (entry["llm"] as { rawRequest: unknown }).rawRequest;
  const response = await fetch(
    `${process.env.LLM_BASE_URL ?? "https://api.openai.com/v1"}/responses`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify(raw),
    },
  );
  const body = (await response.json()) as {
    output_text?: string;
    output?: Array<{ content?: Array<{ text?: string }> }>;
    error?: { message?: string };
  };
  if (body.error) return { first: "?", line: `ERROR ${body.error.message}` };
  const text =
    body.output_text ??
    body.output?.flatMap((o) => o.content ?? []).find((c) => c.text)?.text ??
    "{}";
  const parsed = JSON.parse(text) as { actionIds?: string[] };
  return {
    first: parsed.actionIds?.[0] ?? "?",
    line: parsed.actionIds?.join(" + ") ?? "?",
  };
}

function board(side: GameObservation["self"] | GameObservation["opponent"]) {
  return side.board
    .map(
      (c) =>
        `${c.cardNumber}(${c.currentPower}${c.rested ? "r" : "a"}${c.attachedDon ? `+${c.attachedDon}don` : ""})`,
    )
    .join(" ");
}

console.log(`model ${model}; seat ${seat} = ${selfDeck}\n`);

for (const actionId of match.actions) {
  const acting = observation.activePlayer;
  const revision = observation.revision + 1;
  const shouldAsk =
    acting === seat &&
    observation.legalActions.length > 1 &&
    (!onlyRevisions || onlyRevisions.includes(revision));
  if (shouldAsk) {
    const rulesAction = await rules.chooseAction(observation);
    const rulesWhy = rules.lastDecision;
    console.log(
      `     r${revision} t${observation.turn} ${observation.phase} (${observation.legalActions.length} options)`,
    );
    console.log(
      `      board self[${board(observation.self)}] opp[${board(observation.opponent)}] don ${observation.self.activeDon}a/${observation.self.restedDon}r life ${observation.self.lifeCount}-${observation.opponent.lifeCount} hand[${observation.self.hand.map((c) => c.cardNumber).join(",")}]`,
    );
    const label = (id: string) =>
      observation.legalActions.find((a) => a.actionId === id)?.summary ?? id;
    console.log(`      recorded(rules): ${actionId}  ${label(actionId)}`);
    if (rulesAction.actionId !== actionId)
      console.log(`      rules-now:       ${rulesAction.actionId}`);
    if (rulesWhy?.reasons?.length)
      console.log(
        `      rules why:       [${rulesWhy.moduleId ?? "?"}] ${rulesWhy.reasons.join(" | ")}`,
      );
    for (let run = 1; run <= repeats; run += 1) {
      llm.reset();
      let plan: { first: string; line: string };
      try {
        plan = recordedContext
          ? await askRecorded(revision - 1)
          : await walkPlan(revision - 1);
      } catch (error) {
        console.log(
          `      llm ${run}:  ERROR ${error instanceof Error ? error.message : String(error)}`,
        );
        continue;
      }
      const mark = plan.first === actionId ? "==" : "!!";
      console.log(`      llm ${mark} ${run}: ${plan.first}  ${plan.line}`);
      console.log(`      llm why ${run}:       ${llm.lastReasoning ?? "-"}`);
    }
    console.log();
  }
  observation = service.act(observation.gameId, observation.revision, actionId);
}
console.log("replay complete");
