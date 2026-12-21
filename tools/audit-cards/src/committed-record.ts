import { createHash } from "node:crypto";
import { deriveRules, type PrintedText } from "@one-piece-sim/cards";

export interface ParsedCardRecord extends PrintedText {
  cardNumber: string;
  name: string;
  category: string;
  cost: number | null;
  power: number | null;
  counter: number | null;
  colors: readonly string[];
  types: readonly string[];
  attribute: string | null;
  rarity?: string;
  sourceMatch: boolean;
}

function textHash(text: PrintedText): string {
  return createHash("sha256")
    .update(JSON.stringify({ effect: text.effect, trigger: text.trigger }))
    .digest("hex");
}

export function toCommittedRecord(record: ParsedCardRecord) {
  const { effect, trigger, ...rest } = record;
  return {
    ...rest,
    rules: deriveRules({
      name: record.name,
      category: record.category,
      effect,
      trigger,
    }),
    officialTextHash: textHash({ effect, trigger }),
  };
}

export function textPackEntry(record: ParsedCardRecord) {
  return {
    name: record.name,
    effect: record.effect,
    trigger: record.trigger,
  };
}

export function textPackFile(
  source: string,
  cards: Readonly<Record<string, ReturnType<typeof textPackEntry>>>,
): string {
  const sorted = Object.fromEntries(
    Object.entries(cards).sort(([left], [right]) => left.localeCompare(right)),
  );
  return `${JSON.stringify({ version: 1, source, cards: sorted }, null, 2)}\n`;
}
