import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rulesStamp } from "@one-piece-sim/engine-core";
import {
  playGame,
  type BenchmarkCheckpoint,
  type BenchmarkDeckId,
} from "../packages/cli/src/deck-benchmark.js";
import { buildDiagnosticsJsonl } from "../packages/web/src/diagnostics.js";
import type {
  MatchConfig,
  TraceCheckpoint,
} from "../packages/web/src/controller.js";
import type { PublicEvent } from "@one-piece-sim/protocol";
import { flagString, optionalFlagString, parseFlags } from "./cli-helpers.js";

const flags = parseFlags(process.argv.slice(2));

const reportPath = optionalFlagString(flags, "report");
const outputDirectory = flagString(flags, "out", "analysis/traces");
const deck = optionalFlagString(flags, "deck");
const opponent = optionalFlagString(flags, "opponent");
const result = flagString(flags, "result", "all");
const limit = Number(flagString(flags, "limit", "20"));
const maxActions = Number(flagString(flags, "max-actions", "1000"));

if (!reportPath || !deck) {
  throw new Error(
    'USAGE: pnpm trace:dump --report <report.json> --deck "<deck id>" [--opponent "<deck id>"] [--result won|lost] [--limit 20] [--out dir]',
  );
}
if (result !== "all" && result !== "won" && result !== "lost") {
  throw new Error(`INVALID_RESULT: ${result}; use won, lost or all`);
}

interface ReportGame {
  seed: string;
  p1Deck: string;
  p2Deck: string;
  winnerDeck: string | null;
  turns: number;
  completed: boolean;
}

const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
  games?: readonly ReportGame[];
};
const games = report.games ?? [];
if (games.length === 0) throw new Error(`NO_GAMES_IN_REPORT: ${reportPath}`);

const selected = games
  .filter((game) => game.p1Deck === deck || game.p2Deck === deck)
  .filter(
    (game) =>
      opponent === undefined ||
      game.p1Deck === opponent ||
      game.p2Deck === opponent,
  )
  .filter((game) => game.completed)
  .filter((game) => {
    if (result === "all") return true;
    const won = game.winnerDeck === deck;
    return result === "won" ? won : !won;
  })
  .slice(0, limit);

if (selected.length === 0) {
  throw new Error(
    `NO_MATCHING_GAMES: deck=${deck} opponent=${opponent ?? "any"} result=${result}`,
  );
}

mkdirSync(outputDirectory, { recursive: true });
console.log(
  `${selected.length} of ${games.length} games selected; replaying into ${outputDirectory}`,
);

let drifted = 0;
for (const [index, row] of selected.entries()) {
  const initialEvents: PublicEvent[] = [];
  const checkpoints: TraceCheckpoint[] = [];
  const played = await playGame(
    row.p1Deck as BenchmarkDeckId,
    row.p2Deck as BenchmarkDeckId,
    row.seed,
    maxActions,
    undefined,
    {
      onCreate(events) {
        initialEvents.push(...events);
      },
      onCheckpoint(checkpoint: BenchmarkCheckpoint) {
        checkpoints.push(checkpoint);
      },
    },
  );
  if (played.winnerDeck !== row.winnerDeck || played.turns !== row.turns) {
    drifted += 1;
    console.log(
      `  ! ${row.seed}: report says ${row.winnerDeck} on turn ${row.turns}, replay says ${played.winnerDeck} on turn ${played.turns} -- report is stale`,
    );
    continue;
  }
  const config: MatchConfig = {
    p1Deck: row.p1Deck,
    p2Deck: row.p2Deck,
    p1Controller: "rules",
    p2Controller: "rules",
    seed: row.seed,
    startingPlayer: "random",
  };
  const outcome = played.winnerDeck === deck ? "won" : "lost";
  const file = join(
    outputDirectory,
    `game-${String(index).padStart(3, "0")}-${outcome}-t${played.turns}.jsonl`,
  );
  writeFileSync(
    file,
    buildDiagnosticsJsonl({
      trace: {
        version: 1,
        config,
        actions: checkpoints.map((checkpoint) => checkpoint.actionId),
        initialEvents,
        checkpoints,
        rules: rulesStamp(),
      },
      llmRecords: [],
      exportedAt: new Date().toISOString(),
    }),
  );
  console.log(
    `  ${file}  ${outcome} on turn ${played.turns}, ${checkpoints.length} decisions`,
  );
}

console.log(
  drifted === 0
    ? `done: ${selected.length - drifted} traces`
    : `done: ${selected.length - drifted} traces, ${drifted} rows stale`,
);
