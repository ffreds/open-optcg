/**
 * Reads what a printed card allows, one sentence at a time. It understands the
 * regular part of the wording -- who may be chosen, how many, what cost or
 * power -- and answers "allowed" whenever a sentence is beyond it, so a flag
 * always rests on words the card does print.
 */
import type { OfficialCard } from "./official-cards.js";

const CIRCLED = "①②③④⑤⑥⑦⑧⑨";
const CIRCLED_SOLID = "➀➁➂➃➄➅➆➇➈";

/** Both texts on one card, with "K.O." made safe to split sentences around. */
export function fullText(card: OfficialCard): string {
  return `${card.effect}\n${card.trigger}`
    .replace(/K\.O\./g, "KO")
    .replace(/−|–/g, "-");
}

export function sentences(text: string): string[] {
  return text
    .split(/\n|\.\s|\.$|:\s|;\s/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** The lines of a card's effect that open with a given tag. */
export function clausesTagged(card: OfficialCard, tag: string): string[] {
  return fullText(card)
    .split("\n")
    .filter((line) => leadingTags(line).includes(tag));
}

export function leadingTags(line: string): string[] {
  const lead = /^(?:\s*\/?\s*\[[^\]]+\])+/.exec(line)?.[0] ?? "";
  return [...lead.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]!);
}

/** A keyword the card simply has, with no condition in front of it. */
export function hasPrintedKeyword(card: OfficialCard, keyword: string) {
  return card.effect
    .split("\n")
    .some((line) => leadingTags(line).join("|").split("|")[0] === keyword);
}

export interface ActivationCost {
  donMinus: number;
  donRested: number;
  restsSelf: boolean;
  trashesFromHand: number;
}

/** What stands before the colon of an ability, as far as it is countable. */
export function activationCost(clause: string): ActivationCost {
  const colon = clause.indexOf(":", clause.lastIndexOf("]", 60) + 1);
  const written = colon < 0 ? "" : clause.slice(0, colon);
  // "trash a Character or a card from your hand": either half will do.
  const cost = /\bor\b/.test(written) ? "" : written;
  const circled = Array.from(cost).reduce(
    (sum, char) =>
      sum + Math.max(CIRCLED.indexOf(char), CIRCLED_SOLID.indexOf(char)) + 1,
    0,
  );
  return {
    donMinus: Number(/DON!! ?-(\d+)/.exec(cost)?.[1] ?? 0),
    donRested:
      circled + Number(/rest (\d+) of your DON!!/.exec(cost)?.[1] ?? 0),
    restsSelf: /rest this (?:Character|Leader|Stage|card)/.test(cost),
    trashesFromHand: Number(
      /trash (\d+) [^:]*?from your hand/.exec(cost)?.[1] ?? 0,
    ),
  };
}

export type Verb =
  "ko" | "to-hand" | "to-deck" | "rest" | "play" | "add-to-hand" | "to-life";

const VERBS: Record<Verb, RegExp> = {
  ko: /\bKO\b(?!'d)/,
  "to-hand": /\breturn\b.*\bhand\b/i,
  "to-deck": /\b(?:place|return)\b.*\bdeck\b/i,
  rest: /\brest\b/i,
  play: /\bplay\b/i,
  "add-to-hand": /\badd\b.*\bhand\b/i,
  "to-life": /\bLife\b/,
};

export interface Candidate {
  card: OfficialCard;
  /** Every value the rules could be reading: printed, current, after a debuff. */
  costs: readonly number[];
  powers: readonly number[];
  /** True when it belongs to the player using the effect. */
  own: boolean;
}

/** The part of a sentence that says what may be chosen. */
function selection(sentence: string): string {
  return sentence
    .replace(/^(?:\s*\/?\s*\[[^\]]+\])+\s*/, "")
    .replace(/^(?:Then, )?[Ii]f [^,]*?,(?: and [^,]*?,)? /, "");
}

/**
 * Whether one sentence lets this card be chosen. `undefined` when it does not
 * use the verb at all.
 */
export function sentenceAllows(
  sentence: string,
  verb: Verb,
  target: Candidate,
): string | true | undefined {
  const text = selection(sentence);
  if (!VERBS[verb].test(text)) return undefined;
  // "other than [X]" ends where a second choice ("or up to 1 [Y]") begins: Koala [EB03-042] excludes itself but names Nico Robin as the other pick.
  const exclusions = text.match(/other than(?:(?! or up to )[^,.])*/g) ?? [];
  const chosen = exclusions.reduce((rest, cut) => rest.replace(cut, ""), text);
  if (
    /equal to|the revealed cards?|for (?:each|every)|the same|\bor less than\b/.test(
      text,
    )
  )
    return true;
  const within = (
    pattern: RegExp,
    values: readonly number[],
    label: string,
  ): string | true => {
    const limits = [...chosen.matchAll(pattern)];
    if (limits.length === 0) return true;
    const fits = limits.some((limit) => {
      const bound = Number(limit[1]);
      const word = limit[2] ?? "exactly";
      return values.some((value) =>
        word.includes("less")
          ? value <= bound
          : word.includes("more")
            ? value >= bound
            : word.startsWith("to ")
              ? value >= bound && value <= Number(word.slice(3))
              : value === bound,
      );
    });
    return (
      fits ||
      `${label} ${values.join("/")} is outside "${limits.map((limit) => limit[0]).join(", ")}"`
    );
  };
  const cost = within(
    /(?:base )?cost of (\d+)( or less| or more)?/g,
    target.costs,
    "cost",
  );
  if (cost !== true && !/cost of \d+ (?:to|or) \d/.test(chosen)) return cost;
  const power = within(
    /(\d+) (?:base )?power( or less| or more)?/g,
    target.powers,
    "power",
  );
  if (power !== true && !/total|\d+ to \d+/.test(chosen)) return power;
  if (
    (verb === "ko" || verb === "rest" || verb === "to-hand") &&
    target.own &&
    /opponent's/.test(chosen) &&
    !/\byour (?!opponent)|\bthis\b/.test(chosen)
  )
    return "the card says your opponent's Characters, and this is the player's own";
  const names = [...chosen.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]!);
  const types = [...chosen.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]!);
  const partial = [...chosen.matchAll(/including "([^"]+)"/g)].map(
    (match) => match[1]!,
  );
  if (
    (verb === "play" || verb === "add-to-hand") &&
    names.length + types.length + partial.length > 0 &&
    !/Trigger|Counter|Blocker|Main|On Play/.test(names.join()) &&
    !/<[^>]+>|＜/.test(chosen) &&
    !/\bthis\b/.test(chosen)
  ) {
    const fits =
      names.some((name) => target.card.name.includes(name)) ||
      types.some((type) => target.card.types.includes(type)) ||
      partial.some((part) =>
        target.card.types.some((type) => type.includes(part)),
      ) ||
      /treat|name/.test(target.card.effect);
    if (!fits)
      return `it is not one of ${[...names, ...types, ...partial].join(", ")}`;
  }
  const banned = [...exclusions.join(" ").matchAll(/\[([^\]]+)\]/g)].map(
    (match) => match[1]!,
  );
  if (verb !== "rest" && banned.includes(target.card.name))
    return `the card excludes [${target.card.name}]`;
  return true;
}

/**
 * Whether any sentence of the card lets it do this to that card. Returns the
 * reason when every sentence with the verb rules it out, and `undefined` when
 * the card never uses the verb.
 */
export function textAllows(
  text: string,
  verb: Verb,
  target: Candidate,
): string | true | undefined {
  let reason: string | undefined;
  for (const sentence of sentences(text)) {
    const answer = sentenceAllows(sentence, verb, target);
    if (answer === true) return true;
    if (answer !== undefined) reason ??= answer;
  }
  return reason;
}

/** The most cards one use of the card may draw, or undefined if uncountable. */
export function mostCardsDrawn(text: string): number | undefined {
  if (/draw[^.]*(?:until|equal|for (?:each|every)|the same)/i.test(text))
    return undefined;
  const counts = [...text.matchAll(/draws? (?:up to )?(\d+) card/gi)].map(
    (match) => Number(match[1]),
  );
  return counts.reduce((sum, count) => sum + count, 0);
}
