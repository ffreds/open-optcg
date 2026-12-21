import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPrintedText, parsePrintedTextPack } from "./text.js";

export const PRINTED_TEXT_CACHE = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "printed-text.json",
);

export function loadPrintedTextCache(
  path: string = PRINTED_TEXT_CACHE,
): number {
  if (!existsSync(path)) return 0;
  const pack = parsePrintedTextPack(readFileSync(path, "utf8"));
  return loadPrintedText(pack.cards);
}
