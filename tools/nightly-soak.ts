/**
 * The nightly robot run: AI-vs-AI games across the selectable decks, looking
 * for the failures a person notices only by luck -- the engine throwing, a
 * position with no legal action, a game that never ends. Each problem game is
 * written as a match file the app's "Load match" reads, so it replays to the
 * exact move that went wrong, and the run ends with a short Markdown report.
 *
 *   pnpm soak --games 200 --seed 2026-12-22 --out soak-report
 *
 * The pairings and seeds come from --seed, so the same night replays the same
 * games. Exits non-zero only when a problem was found.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  GameService,
  assertGameStateInvariants,
  rulesStamp,
  type GameState,
} from "@one-piece-sim/engine-core";
import { acceptsSimulator } from "@one-piece-sim/agents/local";
import { SELECTABLE_DECK_IDS, resolveMatchDecks } from "@one-piece-sim/decks";
import type { GameObservation, PlayerId } from "@one-piece-sim/protocol";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import type { MatchConfig } from "../packages/web/src/controller.js";

const args = process.argv.slice(2);

/* A real game ends in well under this many decisions; one that reaches it is
   reported as stalled rather than left to run all night. */
const ACTION_CAP = Number(flagAt("cap") ?? 2000);

function flagAt(name: string): string | undefined {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
}
function flag(name: string, fallback: string): string {
  return flagAt(name) ?? fallback;
}
const games = Number(flag("games", "200"));
const seed = flag("seed", "soak");
const outDir = flag("out", "soak-report");
const timeBudgetMs = Number(flag("minutes", "300")) * 60_000;

type ProblemKind =
  | "engine error"
  | "agent error"
  | "no legal action"
  | "stalled"
  | "broken game state"
  | "cards lost or gained";
interface Problem {
  kind: ProblemKind;
  game: number;
  config: MatchConfig;
  actions: string[];
  turn: number;
  detail: string;
}

/** A seat's main-deck cards, wherever they are. */
function mainCards(state: GameState, seat: PlayerId): number {
  const player = state.players[seat];
  return (
    player.deck.length +
    player.hand.length +
    player.life.length +
    player.board.length +
    (player.stage ? 1 : 0) +
    player.trash.length
  );
}

/** A small deterministic stream from the night's seed, for the pairings. */
function pairingStream(text: string): () => number {
  let state = 2166136261;
  for (const char of text)
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  };
}

const decks = [...SELECTABLE_DECK_IDS];
const next = pairingStream(seed);
const problems: Problem[] = [];
const deckStats = new Map<string, { games: number; wins: number }>();
let finished = 0;
let firstPlayerWins = 0;
let totalTurns = 0;
let played = 0;
const started = Date.now();

for (let game = 0; game < games; game += 1) {
  if (Date.now() - started > timeBudgetMs) break;
  const p1Deck = decks[Math.floor(next() * decks.length)]!;
  const p2Deck = decks[Math.floor(next() * decks.length)]!;
  const config: MatchConfig = {
    p1Deck,
    p2Deck,
    p1Controller: "rules",
    p2Controller: "rules",
    seed: `${seed}-${game}`,
    startingPlayer: "random",
  };
  played += 1;
  const actions: string[] = [];
  const service = new GameService();
  let observation: GameObservation | undefined;
  const fail = (kind: ProblemKind, detail: string) =>
    problems.push({
      kind,
      game,
      config,
      actions: [...actions],
      turn: observation?.turn ?? 0,
      detail,
    });

  try {
    observation = service.create({
      ...resolveMatchDecks(config),
      seed: config.seed,
      startingPlayer: config.startingPlayer,
    });
  } catch (error) {
    fail("engine error", `creating the game: ${String(error)}`);
    continue;
  }
  const agents: Record<PlayerId, ReturnType<typeof createRulesAgent>> = {
    p1: createRulesAgent(p1Deck),
    p2: createRulesAgent(p2Deck),
  };
  const firstPlayer = observation.activePlayer;
  const startState = service.save(observation.gameId).state;
  const startCards = {
    p1: mainCards(startState, "p1"),
    p2: mainCards(startState, "p2"),
  };
  let turnCounted = observation.turn;

  let failed = false;
  while (observation.phase !== "finished") {
    if (actions.length >= ACTION_CAP) {
      fail("stalled", `no winner after ${ACTION_CAP} decisions`);
      failed = true;
      break;
    }
    if (observation.legalActions.length === 0) {
      fail("no legal action", `phase ${observation.phase}`);
      failed = true;
      break;
    }
    const seat = observation.activePlayer;
    const agent = agents[seat];
    let actionId: string;
    try {
      if (acceptsSimulator(agent)) {
        agent.useSimulator(service.simulatorFor(observation.gameId, seat));
      }
      actionId = (await agent.chooseAction(observation)).actionId;
    } catch (error) {
      fail("agent error", String(error));
      failed = true;
      break;
    }
    try {
      observation = service.act(
        observation.gameId,
        observation.revision,
        actionId,
      );
      actions.push(actionId);
    } catch (error) {
      actions.push(actionId);
      fail("engine error", String(error));
      failed = true;
      break;
    }
    /* The engine's own invariants (one owner per card, the Leader's DON!!
       count, no expired modifiers...) after every move, and the main-deck
       count as each turn starts, when no effect is part-way through moving a
       card. */
    const state = service.save(observation.gameId).state;
    try {
      assertGameStateInvariants(state);
    } catch (error) {
      fail("broken game state", String(error));
      failed = true;
      break;
    }
    if (observation.turn !== turnCounted) {
      turnCounted = observation.turn;
      const lost = (["p1", "p2"] as const).find(
        (seat) => mainCards(state, seat) !== startCards[seat],
      );
      if (lost) {
        fail(
          "cards lost or gained",
          `${lost} has ${mainCards(state, lost)} cards, started with ${startCards[lost]}`,
        );
        failed = true;
        break;
      }
    }
  }
  if (failed || !observation.winner) continue;

  finished += 1;
  totalTurns += observation.turn;
  if (observation.winner === firstPlayer) firstPlayerWins += 1;
  for (const seat of ["p1", "p2"] as const) {
    const deck = seat === "p1" ? p1Deck : p2Deck;
    const entry = deckStats.get(deck) ?? { games: 0, wins: 0 };
    entry.games += 1;
    if (observation.winner === seat) entry.wins += 1;
    deckStats.set(deck, entry);
  }
}

mkdirSync(outDir, { recursive: true });
const stamp = rulesStamp();
problems.forEach((problem, index) => {
  /* The same shape as the app's own export: a header line, then one decision
     line per action, so "Load match" replays it. */
  const lines = [
    {
      kind: "header",
      version: 1,
      exportedAt: new Date().toISOString(),
      config: problem.config,
      rules: stamp,
      events: [],
      report: {
        note: `${problem.kind}: ${problem.detail}`,
        turn: problem.turn,
        actions: problem.actions.length,
      },
    },
    ...problem.actions.map((actionId) => ({ kind: "decision", actionId })),
  ];
  writeFileSync(
    join(outDir, `problem-${String(index + 1).padStart(2, "0")}.jsonl`),
    `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`,
  );
});

const minutes = ((Date.now() - started) / 60_000).toFixed(1);
const percent = (part: number, whole: number) =>
  whole ? `${Math.round((100 * part) / whole)}%` : "–";
const deckRows = [...deckStats.entries()]
  .sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games)
  .map(
    ([deck, entry]) =>
      `| ${deck} | ${entry.games} | ${percent(entry.wins, entry.games)} |`,
  );
const report = [
  `# Nightly robot run — ${seed}`,
  "",
  problems.length
    ? `**${problems.length} problem game${problems.length === 1 ? "" : "s"} found.** Each is saved as a match file beside this report; load it in the app to replay it.`
    : "**No problems found.**",
  "",
  `- Games played: ${played} in ${minutes} min (${finished} finished normally)`,
  `- Average length: ${finished ? (totalTurns / finished).toFixed(1) : "–"} turns`,
  `- Player going first won: ${percent(firstPlayerWins, finished)}`,
  `- Engine: ${stamp.rulesVersion}, card data ${stamp.cardDataHash.slice(0, 12)}`,
  "",
  ...(problems.length
    ? [
        "## Problems",
        "",
        "| File | Kind | Decks | Turn | Detail |",
        "| --- | --- | --- | --- | --- |",
        ...problems.map(
          (problem, index) =>
            `| problem-${String(index + 1).padStart(2, "0")}.jsonl | ${problem.kind} | ${problem.config.p1Deck} vs ${problem.config.p2Deck} | ${problem.turn} | ${problem.detail.replace(/\|/g, "/").slice(0, 160)} |`,
        ),
        "",
      ]
    : []),
  "## Decks",
  "",
  "| Deck | Games | Won |",
  "| --- | --- | --- |",
  ...deckRows,
  "",
].join("\n");
writeFileSync(join(outDir, "report.md"), report);
console.log(report);
process.exitCode = problems.length ? 1 : 0;
