import type {
  CardKeyword,
  CardRules,
  ClauseSummary,
} from "@one-piece-sim/protocol";
import type { PrintedText } from "./text.js";

const KEYWORD_MARKERS: ReadonlyArray<[string, CardKeyword]> = [
  ["[Rush: Character]", "Rush: Character"],
  ["[Rush]", "Rush"],
  ["[Blocker]", "Blocker"],
  ["[Double Attack]", "Double Attack"],
  ["[Banish]", "Banish"],
  ["[Unblockable]", "Unblockable"],
];

const GRANTED_KEYWORD =
  /gains?\s+(?:(?:\[[^\]]+\]|[+\-\u2212]\d+\s+power)\s*(?:,\s*(?:and|or)?|and|or)\s*)*$/;

const DENIED_KEYWORD = /cannot activate\s+$/;

const OPPONENT_KEYWORD =
  /(?:opponent|they)\s+activates?\s+(?:an?\s+)?(?:Event\s+or\s+)?$/;

const FILTER_KEYWORD = /^\s*Characters?\b/;

const LACKED_KEYWORD = /\bwithout\s+$/;

function keywordsOf(effect: string): CardKeyword[] {
  return KEYWORD_MARKERS.filter(([marker]) => {
    let printed = false;
    for (
      let index = effect.indexOf(marker);
      index !== -1 && !printed;
      index = effect.indexOf(marker, index + marker.length)
    ) {
      const before = effect.slice(0, index);
      const after = effect.slice(index + marker.length);
      printed =
        !FILTER_KEYWORD.test(after) &&
        !LACKED_KEYWORD.test(before) &&
        !GRANTED_KEYWORD.test(before) &&
        !DENIED_KEYWORD.test(before) &&
        !OPPONENT_KEYWORD.test(before);
    }
    return printed;
  }).map(([, keyword]) => keyword);
}

function donRequirementOf(effect: string): number {
  const counts = [...effect.matchAll(/\[DON!!\s*[x×]\s*(\d+)\]/g)].map(
    (match) => Number(match[1]),
  );
  return counts.length > 0 ? Math.max(...counts) : 0;
}

// Omit qualifier tags ([Once Per Turn], [DON!! xN]) and keywords; these are truncation boundaries for clauseTextOf and staticTextOf.
export const CLAUSE_MARKERS = [
  "[Activate: Main]",
  "[Main]",
  "[Counter]",
  "[On Play]",
  "[On K.O.]",
  "[When Attacking]",
  "[When Blocking]",
  "[On Block]",
  "[On Your Opponent's Attack]",
  // Keep alongside [On Your Opponent's Attack]; OP17-064 uses this short spelling and markers are matched literally.
  "[On Opponent's Attack]",
  "[End of Your Turn]",
  "[End of Your Opponent's Turn]",
  "[Opponent's Turn]",
  "[Your Turn]",
  "[Trigger]",
] as const;

export type ClauseMarker = (typeof CLAUSE_MARKERS)[number];

export function clauseTextOf(
  effect: string,
  marker: ClauseMarker,
): string | undefined {
  const start = effect.indexOf(marker);
  if (start === -1) return undefined;
  const body = effect.slice(start + marker.length);
  const end = CLAUSE_MARKERS.map((candidate) => body.indexOf(candidate))
    .filter((index) => index !== -1)
    .reduce((earliest, index) => Math.min(earliest, index), body.length);
  return body
    .slice(0, end)
    .replace(/\([^()]*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([:,.])/g, "$1")
    .trim();
}

export type ClauseParts = ClauseSummary & {
  rest?: string;
};

const BATTLE_POWER_SENTENCE =
  /^(?:then, )?(?:if [^,]+, )?(?:up to \d+ of your .+?|your leader|that card) gains(?: an additional)? \+\d+ power during this battle\.?$/i;

function compactCostPhrase(phrase: string): string {
  const trash = /^trash (\d+) cards? from your hand$/i.exec(phrase);
  if (trash) return `Trash ${trash[1]}`;
  const rest = /^rest (\d+) of your cards$/i.exec(phrase);
  if (rest) return `Rest ${rest[1]}`;
  const restedDon = /^rest (\d+) of your DON!! cards$/i.exec(phrase);
  if (restedDon) return `Rest ${restedDon[1]} DON!!`;
  const returned = /^return (\d+) of your Characters\b/i.exec(phrase);
  if (returned) return `Return ${returned[1]}`;
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

function compactClauseCost(cost: string): string {
  const [first, ...others] = cost
    .replace(/^You may /i, "")
    .split(/ and (?=\w)/)
    .map(compactCostPhrase);
  return [
    first,
    ...others.map((phrase) => phrase.charAt(0).toLowerCase() + phrase.slice(1)),
  ].join(" and ");
}

export function clausePartsOf(
  effect: string,
  marker: ClauseMarker,
): ClauseParts | undefined {
  const printed = clauseTextOf(effect, marker);
  if (printed === undefined) return undefined;
  const clause = printed
    .replace(/^(?:\[Once Per Turn\]|\[DON!!\s*[x×]\s*\d+\])\s*/g, "")
    .trim();
  const colon = clause.indexOf(":");
  const cost =
    colon !== -1 && !clause.slice(0, colon).includes(".")
      ? compactClauseCost(clause.slice(0, colon).trim())
      : undefined;
  const body = colon !== -1 && cost ? clause.slice(colon + 1).trim() : clause;
  const sentences = body
    .split(/(?<=\.)\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
  const grants = sentences.filter((sentence) =>
    BATTLE_POWER_SENTENCE.test(sentence),
  );
  const power = grants.reduce(
    (total, sentence) =>
      total + Number(/\+(\d+) power/.exec(sentence)?.[1] ?? 0),
    0,
  );
  const rest = sentences
    .filter((sentence) => !BATTLE_POWER_SENTENCE.test(sentence))
    .join(" ")
    .replace(/^Then,\s*/, "");
  return {
    ...(cost ? { cost } : {}),
    ...(rest ? { rest: rest.charAt(0).toUpperCase() + rest.slice(1) } : {}),
    ...(power > 0 ? { power } : {}),
    hasOtherEffect: rest !== "",
  };
}

function staticTextOf(effect: string): string {
  const firstMarker = CLAUSE_MARKERS.map((marker) => effect.indexOf(marker))
    .filter((index) => index !== -1)
    .reduce((earliest, index) => Math.min(earliest, index), effect.length);
  const residual = effect
    .slice(0, firstMarker)
    .replace(/\([^()]*\)/g, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/[^a-zA-Z]/g, "");
  return residual.length >= 3 ? residual : "";
}

export type ClauseId = ClauseMarker | `[${CardKeyword}]` | "static";

function opensClause(effect: string, index: number): boolean {
  const before = effect.slice(0, index).trimEnd();
  return before.length === 0 || /[.!?:)\]"/]$/.test(before);
}

function markerIsPrinted(effect: string, marker: string): boolean {
  for (
    let index = effect.indexOf(marker);
    index !== -1;
    index = effect.indexOf(marker, index + marker.length)
  ) {
    if (opensClause(effect, index)) return true;
  }
  return false;
}

const clauseMention = (marker: ClauseMarker): RegExp =>
  new RegExp(
    `(?:a|an|the|no|your|card's)\\s+${marker.replace(/[[\]]/g, "\\$&")}\\s+effect`,
    "gi",
  );

function onlyMentioned(effect: string, marker: ClauseMarker): boolean {
  const occurrences = effect.split(marker).length - 1;
  const mentions = effect.match(clauseMention(marker))?.length ?? 0;
  return mentions >= occurrences;
}

export function printedClausesOf(
  text: PrintedText,
  category: string,
): readonly ClauseId[] {
  const effect = text.effect === "-" ? "" : text.effect;
  const clauses: ClauseId[] = [];

  const markers = CLAUSE_MARKERS.filter(
    (marker) =>
      markerIsPrinted(effect, marker) && !onlyMentioned(effect, marker),
  ).sort((a, b) => effect.indexOf(a) - effect.indexOf(b));
  clauses.push(...markers);

  // Events cannot carry keywords; excluding them avoids treating mentioned keywords in Event text as printed clauses.
  if (category !== "event") {
    for (const keyword of keywordsOf(effect)) clauses.push(`[${keyword}]`);
  }

  if (staticTextOf(effect).length > 0) clauses.push("static");
  if (text.trigger.length > 0 && !clauses.includes("[Trigger]")) {
    clauses.push("[Trigger]");
  }
  return clauses;
}

const DEFAULT_DON_DECK_SIZE = 10;

function eventCostLimitOf(effect: string): number | null {
  const match = DECK_EVENT_COST_LIMIT.exec(effect);
  return match?.[1] ? Number(match[1]) : null;
}

function costLimitOf(effect: string): number | null {
  const match = DECK_COST_LIMIT.exec(effect);
  return match?.[1] ? Number(match[1]) : null;
}

function donDeckSizeOf(effect: string): number {
  const match = /DON!!\s*deck consists of (\d+) cards/.exec(effect);
  return match?.[1] ? Number(match[1]) : DEFAULT_DON_DECK_SIZE;
}

function nameAliasesOf(effect: string, name: string): string[] {
  const clause =
    /also treat this card's name as ((?:\[[^\]]+\](?:,| and)? ?)+)/i.exec(
      effect,
    );
  const aliases = clause?.[1]
    ? [...clause[1].matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]!)
    : [];
  return aliases.filter((alias) => alias !== name);
}

const IDENTITY_WILDCARD =
  /treated as a card with all card names, types, and attributes/i;

// Leading (?<!, ) and trailing period are load-bearing: avoids matching conditional ", this ... cannot attack" or "... cannot attack <target>."
const CANNOT_ATTACK = /(?<!, )this (?:Leader|Character) cannot attack\./i;

const SURVIVES_EMPTY_DECK = /you do not lose when your deck has 0 cards/i;

const WINS_ON_EMPTY_DECK =
  /when your deck is reduced to 0, you win the game instead of losing/i;

const DECK_TYPE_RESTRICTION =
  /you can only include \{([^}]+)\} type cards in your deck/i;

const DECK_EVENT_COST_LIMIT =
  /cannot include Events with a cost of (\d+) or more in your deck/i;

const DECK_COST_LIMIT =
  /cannot include cards with a cost of (\d+) or more in your deck/i;

const OPENING_STAGE_TYPE =
  /at the start of the game, play up to 1 \{([^}]+)\} type Stage card from your deck/i;

function isDeadWeightDebuff(triggerText: string): boolean {
  if (!/opponent/i.test(triggerText)) return false;
  if (!/[−-]\s?\d[\d,]*\s*power/i.test(triggerText)) return false;
  if (!/during this (turn|battle)/i.test(triggerText)) return false;
  return !/\b(K\.O\.|draw|rest|play|trash|add|return|search)/i.test(
    triggerText,
  );
}

function eventConditionDependsOnPool(effect: string): boolean {
  if (!/\bif\b/i.test(effect)) return false;
  return !/if your leader/i.test(effect);
}

const REMOVAL_TEXT =
  /(K\.O\.|\brest\b|\breturn\b|\bbottom\b)[^.]{0,70}opponent|opponent[^.]{0,70}(K\.O\.|\brest\b|\breturn\b|\bbottom\b)/i;

function stripLeadingTriggerTag(effect: string): string {
  return effect.replace(/^\[[^\]]*\]\s*/, "");
}

const ADVANTAGE_TEXT =
  /\bdraw\b|\bsearch\b|look at[^.]{0,40}top[^.]{0,20}(deck|life)|add[^.]{0,40}to your hand|opponent[^.]{0,40}(discard|trash)/i;

function tokensOf(effect: string): string[] {
  const markers = new Set<string>(CLAUSE_MARKERS);
  return [
    ...new Set([...effect.matchAll(/\[[^\]]+\]/g)].map((m) => m[0])),
  ].filter((token) => !markers.has(token) || markerIsPrinted(effect, token));
}

function copyLimitOf(effect: string): number {
  if (/any number of this card/i.test(effect)) return 50;
  const statedLimit = /up to (\d+) copies? of this card/i.exec(effect);
  return statedLimit ? Number(statedLimit[1]) : 4;
}

export interface RulesSource extends PrintedText {
  name: string;
  category: string;
}

export function deriveRules(card: RulesSource): CardRules {
  const effect = card.effect === "-" ? "" : card.effect;
  const trigger = card.trigger;
  const clauseSummaries: Record<string, ClauseSummary> = {};
  for (const marker of CLAUSE_MARKERS) {
    const parts = clausePartsOf(effect, marker);
    if (!parts) continue;
    clauseSummaries[marker] = {
      ...(parts.cost !== undefined ? { cost: parts.cost } : {}),
      ...(parts.power !== undefined ? { power: parts.power } : {}),
      hasOtherEffect: parts.hasOtherEffect,
    };
  }
  const koClause = clauseTextOf(effect, "[On K.O.]");
  return {
    keywords: keywordsOf(effect),
    donRequirement: donRequirementOf(effect),
    donDeckSize: donDeckSizeOf(effect),
    hasTrigger: trigger.trim().length > 0,
    hasCounterEvent: effect.includes("[Counter]"),
    hasPrintedEffect: effect.trim().length > 0,
    clauses: printedClausesOf({ effect, trigger }, card.category),
    tokens: tokensOf(effect),
    nameAliases: nameAliasesOf(effect, card.name),
    identityWildcard: IDENTITY_WILDCARD.test(effect),
    cannotAttack: CANNOT_ATTACK.test(effect),
    mentionsCannotAttack: effect.includes("cannot attack"),
    survivesEmptyDeck: SURVIVES_EMPTY_DECK.test(effect),
    winsOnEmptyDeck: WINS_ON_EMPTY_DECK.test(effect),
    deckTypeRestriction: DECK_TYPE_RESTRICTION.exec(effect)?.[1] ?? "",
    deckEventCostLimit: eventCostLimitOf(effect),
    deckCostLimit: costLimitOf(effect),
    openingStageType: OPENING_STAGE_TYPE.exec(effect)?.[1] ?? "",
    searchRevealPublic: effect.includes("reveal"),
    clauseSummaries,
    copyLimit: copyLimitOf(effect),
    eventRestricted: /can only be used in designated events/i.test(effect),
    triggerIsDeadWeightDebuff: isDeadWeightDebuff(trigger),
    buffsAllCharacters: /all of your Characters/i.test(effect),
    koClauseMentionsLife: koClause !== undefined && /\bLife\b/i.test(koClause),
    costBoosts: [...effect.matchAll(/\+(\d+) cost/g)].map((m) => Number(m[1])),
    addsDonFromDonDeck: effect.includes("DON!! card from your DON!! deck"),
    eventConditionDependsOnPool: eventConditionDependsOnPool(effect),
    removalText: REMOVAL_TEXT.test(stripLeadingTriggerTag(effect)),
    advantageText: ADVANTAGE_TEXT.test(effect),
  };
}
