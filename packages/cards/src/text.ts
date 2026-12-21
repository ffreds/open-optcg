export interface PrintedText {
  effect: string;
  trigger: string;
}

export interface PrintedTextPack {
  version: 1;
  source?: string;
  cards: Readonly<Record<string, PrintedText & { name?: string }>>;
}

export function parsePrintedTextPack(json: string): PrintedTextPack {
  const parsed: unknown = JSON.parse(json);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    (parsed as { version?: unknown }).version !== 1 ||
    typeof (parsed as { cards?: unknown }).cards !== "object" ||
    (parsed as { cards?: unknown }).cards === null
  ) {
    throw new Error("PRINTED_TEXT_PACK_INVALID");
  }
  return parsed as PrintedTextPack;
}

const loaded = new Map<string, PrintedText>();
const listeners = new Set<() => void>();

export function loadPrintedText(
  entries:
    | Readonly<Record<string, Partial<PrintedText> & { name?: string }>>
    | Iterable<readonly [string, PrintedText]>,
): number {
  const pairs: Iterable<readonly [string, Partial<PrintedText>]> =
    Symbol.iterator in entries ? entries : Object.entries(entries);
  let count = 0;
  for (const [cardNumber, text] of pairs) {
    loaded.set(cardNumber, {
      effect: text.effect ?? "",
      trigger: text.trigger ?? "",
    });
    count += 1;
  }
  for (const listener of listeners) listener();
  return count;
}

export function loadedPrintedText(cardNumber: string): PrintedText | undefined {
  return loaded.get(cardNumber);
}

export function loadedPrintedTextCount(): number {
  return loaded.size;
}

export function loadedPrintedTextPack(): Record<string, PrintedText> {
  return Object.fromEntries(loaded);
}

export function clearPrintedText(): void {
  loaded.clear();
  for (const listener of listeners) listener();
}

export function onPrintedTextChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
