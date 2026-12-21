import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  printedClauses,
  requireKnownCard,
  type ClauseId,
} from "@one-piece-sim/cards";
import { deckManifests, SELECTABLE_DECK_IDS } from "@one-piece-sim/decks";

import { clauseCoverageGaps } from "./clause-coverage-gaps.js";

const TEST_DIR = path.join(process.cwd(), "test");

export interface ClauseRequirement {
  cardNumber: string;
  name: string;
  clause: ClauseId;
  deckIds: readonly string[];
  coveredBy: readonly string[];
  acceptedGap?: string;
}

const COVERS_CALL =
  /\bcovers\(\s*("(?:[^"\\]|\\.)*"(?:\s*,\s*"(?:[^"\\]|\\.)*")*)\s*,?\s*\)/gs;

function testFiles(dir: string = TEST_DIR): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return testFiles(full);
    return entry.name.endsWith(".test.ts") ? [full] : [];
  });
}

function annotatedCoverage(): Map<string, Map<string, string[]>> {
  const coverage = new Map<string, Map<string, string[]>>();
  for (const file of testFiles()) {
    const relative = path.relative(process.cwd(), file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(COVERS_CALL)) {
      const args = [...(match[1] ?? "").matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(
        (arg) => arg[1] ?? "",
      );
      const [cardNumber, ...clauses] = args;
      if (!cardNumber) continue;
      const byClause = coverage.get(cardNumber) ?? new Map<string, string[]>();
      for (const clause of clauses) {
        byClause.set(clause, [...(byClause.get(clause) ?? []), relative]);
      }
      coverage.set(cardNumber, byClause);
    }
  }
  return coverage;
}

function coveredIdentities(): Map<string, string[]> {
  const identities = new Map<string, string[]>();
  for (const deckId of SELECTABLE_DECK_IDS) {
    const manifest = deckManifests[deckId];
    if (!manifest) continue;
    for (const cardNumber of [
      manifest.leader,
      ...Object.keys(manifest.cards),
    ]) {
      identities.set(cardNumber, [
        ...new Set([...(identities.get(cardNumber) ?? []), deckId]),
      ]);
    }
  }
  return identities;
}

export function clauseCoverage(): ClauseRequirement[] {
  const annotated = annotatedCoverage();
  return [...coveredIdentities()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([cardNumber, deckIds]) =>
      printedClauses(cardNumber).map((clause) => {
        const coveredBy = annotated.get(cardNumber)?.get(clause) ?? [];
        const accepted = clauseCoverageGaps[`${cardNumber}:${clause}`];
        return {
          cardNumber,
          name: requireKnownCard(cardNumber).name,
          clause,
          deckIds,
          coveredBy,
          ...(accepted === undefined ? {} : { acceptedGap: accepted }),
        };
      }),
    );
}

export function clauseCoverageErrors(
  requirements: readonly ClauseRequirement[] = clauseCoverage(),
): string[] {
  const errors = requirements
    .filter(
      (requirement) =>
        requirement.coveredBy.length === 0 &&
        requirement.acceptedGap === undefined,
    )
    .map(
      (requirement) =>
        `${requirement.cardNumber} ${requirement.name}: ${requirement.clause} has no covers() annotation (${requirement.deckIds.join(", ")})`,
    );

  for (const requirement of requirements) {
    if (
      requirement.acceptedGap !== undefined &&
      requirement.coveredBy.length > 0
    ) {
      errors.push(
        `${requirement.cardNumber}:${requirement.clause}: accepted gap is stale -- ${requirement.coveredBy.join(", ")} covers it; drop it from clause-coverage-gaps.ts`,
      );
    }
  }

  const required = new Set(
    requirements.map(
      (requirement) => `${requirement.cardNumber}:${requirement.clause}`,
    ),
  );
  for (const [cardNumber, byClause] of annotatedCoverage()) {
    if (!coveredIdentities().has(cardNumber)) continue;
    for (const [clause, files] of byClause) {
      if (!required.has(`${cardNumber}:${clause}`)) {
        errors.push(
          `${cardNumber}:${clause}: annotated by ${files.join(", ")} but the card does not print it`,
        );
      }
    }
  }

  for (const key of Object.keys(clauseCoverageGaps)) {
    if (!required.has(key)) {
      errors.push(`${key}: accepted gap names a clause no deck card prints`);
    }
  }

  return errors;
}

function main(): void {
  const requirements = clauseCoverage();
  const errors = clauseCoverageErrors(requirements);
  if (process.argv.includes("--check")) {
    if (errors.length === 0) {
      const covered = requirements.filter((r) => r.coveredBy.length > 0).length;
      process.stdout.write(
        `Clause coverage: ${covered}/${requirements.length} printed clauses have a scenario test, ${requirements.length - covered} accepted gaps\n`,
      );
      return;
    }
    process.stderr.write(`${errors.join("\n")}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `${JSON.stringify({ schemaVersion: 1, requirements, errors }, null, 2)}\n`,
  );
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(path.basename(process.argv[1]))
) {
  main();
}
