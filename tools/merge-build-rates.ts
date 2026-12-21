import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { DeckStanding } from "../packages/web/src/deck-standings.js";

export interface BuildRates {
  rates: Record<string, DeckStanding>;
  field?: string[];
}

export function readBuildRates(report: unknown): BuildRates {
  const decks = (report as { decks?: unknown }).decks;
  if (!Array.isArray(decks)) throw new Error("report has no `decks` array");
  const rates: Record<string, DeckStanding> = {};
  const add = (id: unknown, winRate: unknown, games: unknown): void => {
    if (
      typeof id === "string" &&
      typeof winRate === "number" &&
      winRate >= 0 &&
      winRate <= 1 &&
      typeof games === "number" &&
      games > 0
    ) {
      rates[id] = { winRate, games };
    }
  };
  for (const deck of decks as Record<string, unknown>[]) {
    if (Array.isArray(deck.builds)) {
      for (const build of deck.builds as Record<string, unknown>[]) {
        add(build.build, build.win_rate, build.games);
      }
    } else if ("candidate" in deck) {
      add(deck.deck, deck.candidate, deck.games);
    }
  }
  const field = (report as { field?: unknown }).field;
  return Array.isArray(field) &&
    field.every((id): id is string => typeof id === "string")
    ? { rates, field }
    : { rates };
}

export function mergeBuildRates(
  standings: Record<string, unknown>,
  reports: readonly BuildRates[],
): Record<string, unknown> {
  const builds: Record<string, DeckStanding> = {};
  let field: string[] | undefined;
  for (const report of reports) {
    Object.assign(builds, report.rates);
    field = report.field ?? field;
  }
  const rest = Object.fromEntries(
    Object.entries(standings).filter(
      ([key]) => key !== "builds" && key !== "buildField",
    ),
  );
  return {
    ...rest,
    builds: Object.fromEntries(
      Object.entries(builds).sort(([left], [right]) =>
        left.localeCompare(right),
      ),
    ),
    ...(field ? { buildField: field } : {}),
  };
}

function main(argv: readonly string[]): void {
  let standingsPath = "packages/web/src/deck-standings.json";
  let outPath: string | undefined;
  const reportPaths: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg === "--standings") standingsPath = argv[++index]!;
    else if (arg === "--out") outPath = argv[++index]!;
    else reportPaths.push(arg);
  }
  if (reportPaths.length === 0) {
    throw new Error(
      "usage: merge-build-rates <report.json>... [--standings FILE] [--out FILE]",
    );
  }
  const standings = JSON.parse(readFileSync(standingsPath, "utf8")) as Record<
    string,
    unknown
  >;
  const reports = reportPaths.map((path) => {
    const report = readBuildRates(JSON.parse(readFileSync(path, "utf8")));
    console.log(
      `${path}: ${Object.keys(report.rates).length} build rates${report.field ? ` against ${report.field.length} decks` : ""}`,
    );
    return report;
  });
  const merged = mergeBuildRates(standings, reports);
  const target = outPath ?? standingsPath;
  writeFileSync(target, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(
    `${target}: ${Object.keys(merged.builds as object).length} build rates`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
