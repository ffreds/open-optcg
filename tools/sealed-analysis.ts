import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  DECK_BUILDERS,
  MIN_CARD_SAMPLE_GAMES,
  impactRows,
  runSealedAnalysis,
  summarizeCardPicks,
  usageRows,
  type CardPickStatistics,
  type SealedAnalysisSummary,
} from "../packages/cli/src/sealed-analysis.js";
import { flagString, parseFlags, positiveInteger } from "./cli-helpers.js";

const options = parseFlags(process.argv.slice(2));
const seeds = positiveInteger(flagString(options, "seeds", "200"), "--seeds");
const seedPrefix = flagString(options, "seed-prefix", "sealed-analysis");
const maxActions = positiveInteger(
  flagString(options, "max-actions", "800"),
  "--max-actions",
);
const minGames = positiveInteger(
  flagString(options, "min-games", String(MIN_CARD_SAMPLE_GAMES)),
  "--min-games",
);
const top = positiveInteger(flagString(options, "top", "25"), "--top");
const builderName = flagString(options, "builder", "heuristic");
const deckBuilder = DECK_BUILDERS[builderName];
if (!deckBuilder) {
  throw new Error(
    `--builder must be one of ${Object.keys(DECK_BUILDERS).join(", ")} (got "${builderName}")`,
  );
}

let lastPercent = -1;
const { games, failures } = await runSealedAnalysis({
  seeds,
  seedPrefix,
  maxActions,
  deckBuilder,
  onProgress(completed, total) {
    const percent = Math.floor((completed / total) * 100);
    if (percent !== lastPercent && (percent % 5 === 0 || completed === total)) {
      process.stderr.write(`\r${completed}/${total} games (${percent}%)`);
      lastPercent = percent;
    }
  },
});
process.stderr.write("\n");

if (failures.length > 0) {
  process.stderr.write(
    `${failures.length} seed(s) threw instead of finishing (engine bug, not a stalemate):\n`,
  );
  for (const failure of failures)
    process.stderr.write(`  ${failure.seed}: ${failure.message}\n`);
}

const summary = summarizeCardPicks(games);

const output = options.get("output");
if (typeof output === "string") {
  const filePath = resolve(output);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(
    filePath,
    `${JSON.stringify({ builder: builderName, summary, games, failures }, null, 2)}\n`,
  );
  process.stdout.write(`Wrote ${games.length} games to ${filePath}\n`);
}

if (options.get("json")) {
  process.stdout.write(
    `${JSON.stringify({ builder: builderName, summary, games, failures }, null, 2)}\n`,
  );
} else {
  process.stdout.write(`builder: ${builderName}\n`);
  printReport(summary, top, minGames);
}

function printReport(
  report: SealedAnalysisSummary,
  topCount: number,
  minimumGames: number,
): void {
  process.stdout.write(
    `${report.completed}/${report.games} games completed (${report.incomplete} incomplete), ` +
      `avg ${report.averageTurns} turns / ${report.averageActions} actions\n\n`,
  );
  process.stdout.write(
    "Win-rate delta is an association, not a pick order: a card correlates with\n" +
      "winning partly because of what else its pool held, and the auto-builder's\n" +
      "curve heuristic decides what gets cut here, not a human drafting it. Treat\n" +
      "this as a hint of what to prioritize when a real pack drops the card, not a\n" +
      "guarantee.\n\n",
  );

  const impact = impactRows(report.cards, minimumGames).slice(0, topCount);
  process.stdout.write(
    `Top ${impact.length} by win-rate delta (kept vs cut, min ${minimumGames} decided games each side):\n`,
  );
  console.table(impact.map(formatRow));

  const usage = usageRows(report.cards).slice(0, topCount);
  process.stdout.write(`\nTop ${usage.length} most-often-kept cards:\n`);
  console.table(usage.map(formatRow));
}

function formatRow(card: CardPickStatistics) {
  return {
    card: card.cardNumber,
    poolGames: card.poolGames,
    pickRate: `${(card.pickRate * 100).toFixed(1)}%`,
    kept: `${card.winsIncluded}/${card.deckGamesDecided} (${(card.winRateIncluded * 100).toFixed(1)}%)`,
    cut: `${card.winsCut}/${card.cutGamesDecided} (${(card.winRateCut * 100).toFixed(1)}%)`,
    delta: `${(card.delta * 100).toFixed(1)}pp`,
    plays: card.plays,
    attacks: card.attacks,
    blocks: card.blocks,
  };
}
