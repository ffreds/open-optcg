import { load, type CheerioAPI } from "cheerio";
import { bodyText, normalize } from "./block-icons.js";

export interface OfficialCard {
  cardNumber: string;
  rarity: string;
  category: string;
  name: string;
  cost: number | null;
  power: number | null;
  counter: number | null;
  color: string[];
  types: string[];
  attribute: string | null;
  effect: string;
  trigger: string;
}

// Unclosed <Slash> tags must be escaped pre-parse because parse5 nests following text inside them; unknown tags throw later.
const ATTRIBUTE_ICONS = [
  "Slash",
  "Strike",
  "Ranged",
  "Wisdom",
  "Special",
] as const;

const ATTRIBUTE_ICON_PATTERN = new RegExp(
  `<(${ATTRIBUTE_ICONS.join("|")})>`,
  "g",
);

export const escapeAttributeIcons = (html: string): string =>
  html.replace(ATTRIBUTE_ICON_PATTERN, (_, name: string) => `&lt;${name}&gt;`);

const PRINTED_TEXT_ELEMENTS = new Set(["h3", "br"]);

export const nullableNumber = (value: string): number | null => {
  const normalized = normalize(value);
  return /^\d+$/.test(normalized) ? Number(normalized) : null;
};

// Bandai prints literal 0 as "-", so "-" is 0 when the category always prints that field (cost/power) and null otherwise (e.g. Counter).
export const printedNumber = (value: string, categoryPrintsIt: boolean) =>
  nullableNumber(value) ?? (categoryPrintsIt ? 0 : null);

export const split = (value: string) =>
  normalize(value)
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);

// Normalize ASCII "-" before digits to U+2212 here, not in normalize() which also runs on PREFIX-NNN card numbers.
const printedText = ($: CheerioAPI, element: unknown) =>
  bodyText($, element).replace(/-(?=\d)/g, "\u2212");

export function parseOfficialCards(html: string): OfficialCard[] {
  const $ = load(escapeAttributeIcons(html));
  return $("dl.modalCol")
    .toArray()
    .map((element) => {
      const spans = $(element)
        .find(".infoCol span")
        .toArray()
        .map((span) => normalize($(span).text()));
      const cardNumber = spans[0];
      if (!cardNumber)
        throw new Error("Bandai record is missing a card number");
      for (const stray of $(element).find(".text, .trigger").find("*")) {
        const tag = stray.tagName.toLowerCase();
        if (PRINTED_TEXT_ELEMENTS.has(tag)) continue;
        throw new Error(
          `${cardNumber}: unknown element <${tag}> in printed text`,
        );
      }
      const category = spans[2] ?? "";
      return {
        cardNumber,
        rarity: spans[1] ?? "",
        category,
        name: normalize($(element).find(".cardName").text()),
        cost: printedNumber(
          bodyText($, $(element).find(".cost").get(0)),
          category !== "LEADER",
        ),
        power: printedNumber(
          bodyText($, $(element).find(".power").get(0)),
          category === "LEADER" || category === "CHARACTER",
        ),
        counter: nullableNumber(
          bodyText($, $(element).find(".counter").get(0)),
        ),
        color: split(bodyText($, $(element).find(".color").get(0))),
        types: split(bodyText($, $(element).find(".feature").get(0))),
        attribute: normalize($(element).find(".attribute i").text()) || null,
        effect: printedText($, $(element).find(".text").get(0)),
        trigger: printedText($, $(element).find(".trigger").get(0)),
      };
    });
}
