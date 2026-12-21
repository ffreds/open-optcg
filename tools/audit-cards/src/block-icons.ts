import { load, type CheerioAPI } from "cheerio";

export const normalize = (value: string | null | undefined) =>
  (value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();

export function bodyText($: CheerioAPI, element: unknown): string {
  const clone = $(element as never).clone();
  clone.find("h3").remove();
  clone.find("br").replaceWith("\n");
  return normalize(clone.text());
}

const BLOCK_ICONS = new Set(["1", "2", "3", "4", "5", "X"]);

export function parseBlockIcons(html: string): Array<[string, string]> {
  const $ = load(html);
  return $("dl.modalCol")
    .toArray()
    .flatMap((element): Array<[string, string]> => {
      const cardNumber = normalize(
        $(element).find(".infoCol span").first().text(),
      );
      if (!cardNumber)
        throw new Error("Bandai record is missing a card number");
      const icon = bodyText($, $(element).find(".block").get(0));
      if (!icon || icon === "-") return [];
      if (!BLOCK_ICONS.has(icon))
        throw new Error(`${cardNumber}: unknown block icon ${icon}`);
      return [[cardNumber, icon]];
    });
}

export function parseBlockUpdates(html: string): Array<[string, string]> {
  const $ = load(html);
  const updates: Array<[string, string]> = [];
  const sections = $("h3").toArray();
  if (sections.length === 0)
    throw new Error("block-update page carried no section headings");
  for (const heading of sections) {
    const title = normalize($(heading).text());
    const icon = blockFromHeading(title);
    const cardNumbers = $(heading)
      .closest(".row")
      .find("li")
      .toArray()
      .map(
        (item) => normalize($(item).text()).match(/\b[A-Z]+\d{2}-\d{3}\b/)?.[0],
      )
      .filter((cardNumber): cardNumber is string => cardNumber !== undefined);
    if (icon === null) continue;
    if (cardNumbers.length === 0)
      throw new Error(`block-update section "${title}" listed no card numbers`);
    for (const cardNumber of cardNumbers) updates.push([cardNumber, icon]);
  }
  return updates;
}

const CIRCLED_DIGITS = "①②③④⑤";

function blockFromHeading(title: string): string | null {
  if (/^Cards Generally Permitted in Standard Regulation$/i.test(title))
    return "X";
  const eligible = /^Cards Eligible for Use Under Block Number (.)$/i.exec(
    title,
  );
  if (eligible) {
    const digit = CIRCLED_DIGITS.indexOf(eligible[1]!) + 1;
    const icon = digit > 0 ? String(digit) : eligible[1]!;
    if (!BLOCK_ICONS.has(icon))
      throw new Error(
        `block-update heading names unknown block ${eligible[1]}`,
      );
    return icon;
  }
  if (/^Updated Block Number and cards that have been reprinted$/i.test(title))
    return null;
  throw new Error(`unrecognised block-update section: "${title}"`);
}

export function foldBlockPrintings(
  pages: Iterable<Array<[string, string]>>,
): Map<string, Set<string>> {
  const printings = new Map<string, Set<string>>();
  for (const page of pages) {
    for (const [cardNumber, icon] of page) {
      let icons = printings.get(cardNumber);
      if (!icons) printings.set(cardNumber, (icons = new Set()));
      icons.add(icon);
    }
  }
  return printings;
}

export type BlockPrintingMap = Readonly<Record<string, readonly string[]>>;

export function toBlockPrintingMap(
  printings: Map<string, Set<string>>,
): Record<string, string[]> {
  return Object.fromEntries(
    [...printings.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([cardNumber, icons]) => [cardNumber, [...icons].sort()]),
  );
}

export interface BlockPrintingDiff {
  added: ReadonlyArray<{ cardNumber: string; blocks: readonly string[] }>;
  gained: ReadonlyArray<{
    cardNumber: string;
    before: readonly string[];
    after: readonly string[];
  }>;
  lost: ReadonlyArray<{
    cardNumber: string;
    before: readonly string[];
    after: readonly string[];
  }>;
  newBlocks: readonly string[];
}

export function diffBlockPrintings(
  committed: BlockPrintingMap,
  live: BlockPrintingMap,
): BlockPrintingDiff {
  const added: BlockPrintingDiff["added"][number][] = [];
  const gained: BlockPrintingDiff["gained"][number][] = [];
  const lost: BlockPrintingDiff["lost"][number][] = [];
  const knownBlocks = new Set(Object.values(committed).flat());
  const newBlocks = new Set<string>();

  for (const [cardNumber, blocks] of Object.entries(live).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    for (const block of blocks) {
      if (!knownBlocks.has(block)) newBlocks.add(block);
    }
    const before = committed[cardNumber];
    if (!before) {
      added.push({ cardNumber, blocks });
      continue;
    }
    const missing = before.filter((block) => !blocks.includes(block));
    const extra = blocks.filter((block) => !before.includes(block));
    if (missing.length > 0) lost.push({ cardNumber, before, after: blocks });
    else if (extra.length > 0)
      gained.push({ cardNumber, before, after: blocks });
  }

  for (const [cardNumber, before] of Object.entries(committed).sort(
    ([a], [b]) => a.localeCompare(b),
  )) {
    if (!live[cardNumber]) lost.push({ cardNumber, before, after: [] });
  }

  return {
    added,
    gained,
    lost: lost.sort((left, right) =>
      left.cardNumber.localeCompare(right.cardNumber),
    ),
    newBlocks: [...newBlocks].sort(),
  };
}

export function diffIsEmpty(diff: BlockPrintingDiff): boolean {
  return (
    diff.added.length === 0 &&
    diff.gained.length === 0 &&
    diff.lost.length === 0 &&
    diff.newBlocks.length === 0
  );
}
