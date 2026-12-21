import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  isShardWorker,
  parseShard,
  reportShardProgress,
  reportShardResult,
  resolveJobs,
  runShards,
  shardGroups,
  stripFlags,
  type Shard,
} from "./shard.js";
import {
  BENCHMARK_DECK_IDS,
  BENCHMARK_SCHEMA_VERSION,
  benchmarkPairs,
  defaultBenchmarkDecks,
  filterReport,
  mergeShardedReports,
  runBenchmark,
  summarizeGames,
  type BenchmarkFilter,
  type BenchmarkDeckId,
  type BenchmarkReport,
} from "../packages/cli/src/deck-benchmark.js";
import {
  flagString,
  optionalFlagString,
  parseFlags,
  positiveInteger,
} from "./cli-helpers.js";

const args = process.argv.slice(2);
const command = args[0];

if (command === "run") await runCommand(args.slice(1));
else if (command === "report") await reportCommand(args.slice(1));
else printUsage(command ? `Unknown command: ${command}` : undefined);

async function runCommand(arguments_: string[]): Promise<void> {
  const options = parseFlags(arguments_);
  const deck = options.get("deck");
  const focusDeck = deck ? requireDeck(deck) : undefined;
  const mode = options.get("all") ? "all-vs-all" : "one-vs-all";
  if (mode === "one-vs-all" && !focusDeck) {
    printUsage("run requires --deck <ID> or --all");
    return;
  }
  const seedsPerMatchup = positiveInteger(
    flagString(options, "seeds", "100"),
    "--seeds",
  );
  const maxActions = positiveInteger(
    flagString(options, "max-actions", "800"),
    "--max-actions",
  );
  const field = flagString(options, "field", "roster");
  if (field !== "format" && field !== "roster") {
    printUsage("--field takes format or roster");
    return;
  }
  const opponents =
    options.get("opponents") === undefined
      ? undefined
      : flagString(options, "opponents", "")
          .split(",")
          .filter(Boolean)
          .map(requireDeck);
  const seedPrefix = flagString(options, "seed-prefix", "rules-benchmark");
  const rulesVersion = flagString(options, "rules-version", "current");
  const decks =
    opponents && focusDeck
      ? [focusDeck, ...opponents.filter((deck) => deck !== focusDeck)]
      : defaultBenchmarkDecks(mode, focusDeck, field);
  const pairs = benchmarkPairs(mode, decks, focusDeck);
  const shard = parseShard(optionalFlagString(options, "shard"));
  const totalGames = shardGroups(pairs, shard).length * seedsPerMatchup * 2;
  const jobs = resolveJobs(
    optionalFlagString(options, "jobs"),
    shardGroups(pairs, shard).length,
  );
  const common = {
    mode,
    ...(focusDeck ? { focusDeck } : {}),
    decks,
    seedsPerMatchup,
    seedPrefix,
    rulesVersion,
    maxActions,
  } as const;

  const report =
    jobs > 1
      ? await runSharded(common, pairs, jobs, arguments_, totalGames, shard)
      : await runBenchmark({
          ...common,
          ...(shard ? { shard } : {}),
          onProgress: shardAwareProgress(totalGames),
        });
  process.stderr.write("\n");
  await outputReport(
    report,
    options.get("output"),
    Boolean(options.get("json")),
    true,
  );
  if (report.summary.incomplete > 0) process.exitCode = 1;
}

function shardAwareProgress(
  totalGames: number,
): (completed: number, total: number) => void {
  if (isShardWorker())
    return (completed) => {
      reportShardProgress(completed);
    };
  let lastPercent = -1;
  return (completed, total) => {
    const percent = Math.floor((completed / total) * 100);
    if (percent !== lastPercent && (percent % 5 === 0 || completed === total)) {
      process.stderr.write(`\r${completed}/${totalGames} games (${percent}%)`);
      lastPercent = percent;
    }
  };
}

async function runSharded(
  common: Omit<Parameters<typeof runBenchmark>[0], "onProgress" | "shard">,
  pairs: readonly [BenchmarkDeckId, BenchmarkDeckId][],
  jobs: number,
  arguments_: readonly string[],
  totalGames: number,
  shard: Shard | undefined,
): Promise<BenchmarkReport> {
  const reports = await runShards<BenchmarkReport>({
    arguments: ["run", ...stripFlags(arguments_, ["jobs", "shard", "output"])],
    jobs,
    totalGames,
    ...(shard ? { shard } : {}),
  });
  const games = mergeShardedReports(reports, pairs);
  return {
    schemaVersion: BENCHMARK_SCHEMA_VERSION,
    rulesVersion: common.rulesVersion,
    createdAt: new Date().toISOString(),
    configuration: {
      mode: common.mode,
      focusDeck: common.focusDeck ?? null,
      decks: [...(common.decks ?? [])],
      seedsPerMatchup: common.seedsPerMatchup,
      pairedSeats: true,
      seedPrefix: common.seedPrefix,
      maxActions: common.maxActions ?? 800,
    },
    summary: summarizeGames(games),
    games,
  };
}

async function reportCommand(arguments_: string[]): Promise<void> {
  const input = arguments_.find((argument) => !argument.startsWith("--"));
  if (!input) {
    printUsage("report requires an input JSON file");
    return;
  }
  const options = parseFlags(
    arguments_.filter((argument) => argument !== input),
  );
  const parsed: unknown = JSON.parse(await readFile(resolve(input), "utf8"));
  if (!isBenchmarkReport(parsed)) throw new Error("Invalid benchmark report");
  const report = parsed;
  const deck = options.get("deck");
  const opponent = options.get("opponent");
  const seat = options.get("seat");
  const winner = options.get("winner");
  const filter: BenchmarkFilter = {
    ...(deck ? { deck: requireDeck(deck) } : {}),
    ...(opponent ? { opponent: requireDeck(opponent) } : {}),
    ...(seat ? { seat: requireSeat(seat) } : {}),
    ...(winner ? { winner: requireDeck(winner) } : {}),
    ...(options.get("incomplete") ? { incompleteOnly: true } : {}),
  };
  if ((filter.opponent || filter.seat) && !filter.deck)
    throw new Error("--opponent and --seat require --deck");
  await outputReport(
    filterReport(report, filter),
    options.get("output"),
    Boolean(options.get("json")),
    false,
  );
}

async function outputReport(
  report: BenchmarkReport,
  output: string | boolean | undefined,
  json: boolean,
  jsonWithoutOutput: boolean,
): Promise<void> {
  if (isShardWorker()) {
    reportShardResult(report);
    return;
  }
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  if (typeof output === "string") {
    const filePath = resolve(output);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, serialized);
    process.stdout.write(
      `Wrote ${report.summary.games} games to ${filePath}\n`,
    );
  }
  if (json || (!output && jsonWithoutOutput)) process.stdout.write(serialized);
  else printSummary(report);
}

function printSummary(report: BenchmarkReport): void {
  process.stdout.write(
    `${report.rulesVersion}: ${report.summary.completed}/${report.summary.games} completed, ${report.summary.incomplete} incomplete\n`,
  );
  console.table(
    report.summary.decks.map((deck) => ({
      deck: deck.deck,
      games: deck.games,
      wins: deck.wins,
      losses: deck.losses,
      incomplete: deck.incomplete,
      winRate: `${(deck.winRate * 100).toFixed(1)}%`,
      p1: `${deck.p1Wins}/${deck.p1Games}`,
      p2: `${deck.p2Wins}/${deck.p2Games}`,
      starts: `${deck.startedWins}/${deck.startedGames}`,
      avgTurns: deck.averageTurns,
    })),
  );
  console.table(
    report.summary.matchups.map((matchup) => {
      const [left, right] = matchup.decks;
      return {
        matchup: `${left} vs ${right}`,
        games: matchup.games,
        incomplete: matchup.incomplete,
        left: `${left} ${matchup.wins[left] ?? 0} (${((matchup.winRates[left] ?? 0) * 100).toFixed(1)}%)`,
        right: `${right} ${matchup.wins[right] ?? 0} (${((matchup.winRates[right] ?? 0) * 100).toFixed(1)}%)`,
      };
    }),
  );
}

function requireDeck(value: string | boolean): BenchmarkDeckId {
  if (
    typeof value !== "string" ||
    !BENCHMARK_DECK_IDS.includes(value as BenchmarkDeckId)
  )
    throw new Error(
      `Unknown deck '${String(value)}'; use ${BENCHMARK_DECK_IDS.join(", ")}`,
    );
  return value as BenchmarkDeckId;
}

function requireSeat(value: string | boolean): "p1" | "p2" {
  if (value !== "p1" && value !== "p2")
    throw new Error("--seat must be p1 or p2");
  return value;
}

function isBenchmarkReport(value: unknown): value is BenchmarkReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "schemaVersion" in value &&
    value.schemaVersion === BENCHMARK_SCHEMA_VERSION &&
    "summary" in value &&
    "games" in value &&
    Array.isArray(value.games)
  );
}

function printUsage(error?: string): void {
  if (error) process.stderr.write(`${error}\n\n`);
  process.stderr.write(`Usage:
  pnpm deck:benchmark run --deck "(Red) Monkey.D.Luffy - Starter Deck 31" [--seeds 100] [--field roster|format]
    [--opponents ID,ID] [--rules-version v1] [--output report.json]
  pnpm deck:benchmark run --all [--seeds 100] [--jobs 4] [--output report.json]
  pnpm deck:benchmark report <report.json> [--deck "(Red) Monkey.D.Luffy - Starter Deck 31"] [--opponent "(Green) Roronoa Zoro - Starter Deck 32"] [--seat p1|p2]
    [--winner "(Red) Monkey.D.Luffy - Starter Deck 31"] [--incomplete] [--output filtered.json] [--json]\n`);
  process.exitCode = 1;
}
