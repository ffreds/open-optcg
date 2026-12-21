import { it } from "vitest";
import { loadedPrintedTextCount } from "@one-piece-sim/cards";

export function hasPrintedText(): boolean {
  return loadedPrintedTextCount() > 0;
}

export function itWithText(name: string, fn: () => void | Promise<void>): void {
  it.skipIf(!hasPrintedText())(name, fn);
}
