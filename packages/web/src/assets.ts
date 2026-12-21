import { loadPrintedText } from "@one-piece-sim/cards";

function assetKey(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, "")
    .trim()
    .toUpperCase();
}

export function assetUrl(cardNumber: string): string | null {
  const key = assetKey(cardNumber);
  // typeof guard prevents ReferenceError in unit tests where esbuild does not substitute this build-time global.
  const builtIn =
    typeof __BUILT_IN_CARD_ART__ !== "undefined" ? __BUILT_IN_CARD_ART__ : {};
  return builtIn[key] ?? null;
}

export function loadBuiltInPrintedText(): number {
  const builtIn =
    typeof __BUILT_IN_PRINTED_TEXT__ !== "undefined"
      ? __BUILT_IN_PRINTED_TEXT__
      : null;
  if (!builtIn) return 0;
  return loadPrintedText(builtIn);
}
