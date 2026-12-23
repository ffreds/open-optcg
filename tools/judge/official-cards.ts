/**
 * The judge's own card reference, read from a file of official card records
 * rather than from the engine: a judge that asked the engine what a card costs
 * could never catch the engine being wrong about it.
 *
 * The file holds printed text, so it is never in the repo. Without one the
 * judge still rules on the game rules, using the engine's numbers, and skips
 * every check that has to read a card.
 */
import { existsSync, readFileSync } from "node:fs";
import { cards } from "@one-piece-sim/cards";

export interface OfficialCard {
  id: string;
  name: string;
  category: string;
  colors: readonly string[];
  cost: number | null;
  life: number | null;
  power: number | null;
  counter: number | null;
  types: readonly string[];
  effect: string;
  trigger: string;
}

export interface CardReference {
  /** Whether the printed text is there to be read. */
  hasText: boolean;
  source: string;
  get(cardNumber: string): OfficialCard;
}

/** One card in the text pack `pnpm assets:download` writes. */
interface TextEntry {
  effect?: string;
  trigger?: string;
}

/**
 * Where to look, best first. `official-cards.json` holds whole records from a
 * source other than the one the engine's data was built from, so it can catch
 * a wrong cost or power; the text packs hold only words.
 */
const DEFAULT_FILES = [
  process.env["JUDGE_CARDS"],
  "official-cards.json",
  "packages/cards/printed-text.json",
  "open-optcg-assets/printed-text.json",
];

/** Slips in the reference file, corrected from Bandai's own card list. */
const CORRECTIONS: Readonly<Record<string, Partial<OfficialCard>>> = {
  // en.onepiece-cardgame.com/cardlist, read 2026-12-23: Counter 1000.
  "ST37-002": { counter: 1000 },
};

export function engineRecord(cardNumber: string): OfficialCard {
  const card = cards.require(cardNumber);
  return {
    id: cardNumber,
    name: card.name,
    category: card.category,
    colors: card.colors ?? [],
    cost: card.category === "leader" ? null : card.cost,
    life: card.category === "leader" ? card.cost : null,
    power: card.power,
    counter: card.counter,
    types: card.types,
    effect: "",
    trigger: "",
  };
}

export function referenceFrom(
  records: readonly OfficialCard[],
  source: string,
): CardReference {
  const byId = new Map(
    records.map((card) => [card.id, { ...card, ...CORRECTIONS[card.id] }]),
  );
  return {
    hasText: byId.size > 0,
    source,
    get: (cardNumber) => byId.get(cardNumber) ?? engineRecord(cardNumber),
  };
}

const LINE_TAG =
  "\\[(?:On Play|When Attacking|Activate: Main|Main|Counter|Trigger|On K\\.O\\.|On Block|On Your Opponent's Attack|End of Your Turn|End of Your Opponent's Turn|Your Turn|Opponent's Turn|Once Per Turn|DON!! x\\d+|Blocker|Rush|Rush: Character|Banish|Double Attack|Unblockable)\\]";
const KEYWORD_LINE =
  "\\[(?:Blocker|Rush|Rush: Character|Banish|Double Attack|Unblockable)\\]";

/**
 * The text pack runs a card's lines together and spells out what each keyword
 * does. A line starts at a bullet, at a tag that follows the end of a
 * sentence, or after a keyword standing on its own.
 */
export function splitLines(text: string): string {
  return text
    .replace(/^-$/, "")
    .replace(new RegExp(`(${KEYWORD_LINE}) ?\\([^)]*\\)`, "g"), "$1")
    .replace(/ (?=•)/g, "\n")
    .replace(new RegExp(`([.)]) ?(?=${LINE_TAG})`, "g"), "$1\n")
    .replace(new RegExp(`(^|\\n)(${KEYWORD_LINE}) ?(?=[[\\w])`, "g"), "$1$2\n");
}

export function loadCardReference(file?: string): CardReference {
  const path = file ?? DEFAULT_FILES.find((name) => name && existsSync(name));
  if (!path) return referenceFrom([], "the engine's own card data (no text)");
  const { cards: records } = JSON.parse(readFileSync(path, "utf8")) as {
    cards: OfficialCard[] | Record<string, TextEntry>;
  };
  if (Array.isArray(records)) return referenceFrom(records, path);
  return referenceFrom(
    Object.entries(records)
      .filter(([cardNumber]) => cards.get(cardNumber))
      .map(([cardNumber, { effect, trigger }]) => ({
        ...engineRecord(cardNumber),
        effect: splitLines(effect ?? ""),
        trigger: trigger ?? "",
      })),
    `${path}, with the engine's own costs and powers`,
  );
}
