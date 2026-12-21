import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  blockPrintingSnapshot,
  cardBlockPrintings,
  DEFAULT_FORMAT_REGION,
  STANDARD_FLOORS,
} from "@one-piece-sim/cards";

import {
  diffBlockPrintings,
  diffIsEmpty,
  foldBlockPrintings,
  parseBlockIcons,
  parseBlockUpdates,
  toBlockPrintingMap,
  type BlockPrintingDiff,
} from "./block-icons.js";

const checkOnly = process.argv.includes("--check");
const write = process.argv.includes("--write");
const today =
  process.argv.find((argument) => /^\d{4}-\d{2}-\d{2}$/.test(argument)) ??
  new Date().toISOString().slice(0, 10);

interface ManifestSource {
  id: string;
  url: string;
}

async function cardlistSources(): Promise<ManifestSource[]> {
  const manifest = JSON.parse(
    await readFile(
      join(
        process.cwd(),
        "fixtures",
        "reference",
        blockPrintingSnapshot,
        "manifest.json",
      ),
      "utf8",
    ),
  ) as { sources: ManifestSource[] };
  return manifest.sources.filter(
    (source) =>
      source.id.startsWith("bandai-cardlist-") ||
      source.id === "bandai-block-updates",
  );
}

async function readLiveBlockPrintings(): Promise<Record<string, string[]>> {
  const sources = await cardlistSources();
  const pages: Array<Array<[string, string]>> = [];
  for (const source of sources) {
    const response = await fetch(source.url, { redirect: "follow" });
    if (!response.ok)
      throw new Error(
        `${source.id}: ${response.status} ${response.statusText}`,
      );
    const html = await response.text();
    const page =
      source.id === "bandai-block-updates"
        ? parseBlockUpdates(html)
        : parseBlockIcons(html);
    if (page.length === 0)
      throw new Error(`${source.id}: page carried no card records`);
    pages.push(page);
  }
  return toBlockPrintingMap(foldBlockPrintings(pages));
}

function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

function floorStatus(): { due: boolean; line: string } {
  const floor = STANDARD_FLOORS[DEFAULT_FORMAT_REGION];
  const remaining = daysBetween(today, floor.reviewBy);
  const due = remaining <= 60;
  return {
    due,
    line:
      remaining < 0
        ? `Standard floor review is ${-remaining} days OVERDUE (block ${floor.block}, verified ${floor.verifiedOn}, due ${floor.reviewBy})`
        : `Standard floor review due in ${remaining} days (block ${floor.block}, verified ${floor.verifiedOn}, due ${floor.reviewBy})`,
  };
}

function describe(diff: BlockPrintingDiff): string[] {
  const lines: string[] = [];
  if (diff.newBlocks.length > 0) {
    lines.push(
      `NEW BLOCK ICON: ${diff.newBlocks.join(", ")} -- a block this repo has never seen. Re-read the rotation schedule; the floor may have moved.`,
    );
  }
  if (diff.lost.length > 0) {
    lines.push(
      `LOST PRINTINGS (${diff.lost.length}) -- a printing does not stop existing, so treat this as a page that failed to render, not as data:`,
    );
    for (const entry of diff.lost.slice(0, 20)) {
      lines.push(
        `  ${entry.cardNumber}: ${entry.before.join("/")} -> ${entry.after.join("/") || "(gone)"}`,
      );
    }
  }
  if (diff.gained.length > 0) {
    lines.push(`Reprinted into another block (${diff.gained.length}):`);
    for (const entry of diff.gained.slice(0, 40)) {
      lines.push(
        `  ${entry.cardNumber}: ${entry.before.join("/")} -> ${entry.after.join("/")}`,
      );
    }
    if (diff.gained.length > 40)
      lines.push(`  ... and ${diff.gained.length - 40} more`);
  }
  if (diff.added.length > 0) {
    const blocks = [...new Set(diff.added.flatMap((entry) => entry.blocks))]
      .sort()
      .join(", ");
    lines.push(
      `New identities (${diff.added.length}), in block ${blocks}: ${diff.added
        .slice(0, 12)
        .map((entry) => entry.cardNumber)
        .join(", ")}${diff.added.length > 12 ? ", ..." : ""}`,
    );
  }
  return lines;
}

const live = await readLiveBlockPrintings();
const diff = diffBlockPrintings(cardBlockPrintings, live);
const floor = floorStatus();
const writable = diff.added.length > 0 || diff.gained.length > 0;
const needsHuman = !diffIsEmpty(diff) || floor.due;

if (write) {
  if (diff.lost.length > 0) {
    process.stderr.write(
      `Refusing to write: ${diff.lost.length} identities lost printings, which cannot be a real change.\n`,
    );
    process.exitCode = 1;
  } else if (!writable) {
    process.stdout.write("No block-icon changes to write.\n");
  } else {
    const path = join(
      process.cwd(),
      "packages",
      "cards",
      "src",
      "generated-blocks.ts",
    );
    const source = await readFile(path, "utf8");
    await writeFile(
      path,
      source
        .replace(
          /export const blockPrintingSnapshot = "[^"]+";/,
          `export const blockPrintingSnapshot = ${JSON.stringify(today)};`,
        )
        .replace(
          /export const cardBlockPrintings: Readonly<[\s\S]*$/,
          `export const cardBlockPrintings: Readonly<Record<string, readonly GeneratedBlockIcon[]>> = ${JSON.stringify(live, null, 2)};\n`,
        ),
    );
    process.stdout.write(
      `Wrote ${Object.keys(live).length} identities to generated-blocks.ts, stamped ${today}.\n`,
    );
  }
} else {
  const lines = [
    `Rotation check against ${blockPrintingSnapshot} data, read ${today}.`,
    floor.line,
    ...(diffIsEmpty(diff) ? ["Block icons unchanged."] : describe(diff)),
  ];
  const report = `${lines.join("\n")}\n`;
  if (checkOnly && needsHuman) process.stderr.write(report);
  else process.stdout.write(report);
  if (checkOnly && needsHuman) process.exitCode = 1;
}
