import { cardRegistry } from "@one-piece-sim/cards";
import { canonicalJson } from "./canonical.js";
import { RULES_VERSION } from "./rules-version.js";
import { mechanicProgramsByClause } from "./card-mechanics.js";
import { sha256Hex } from "@one-piece-sim/protocol";
import { STATIC_ABILITIES } from "./static-abilities.js";

export interface RulesStamp {
  rulesVersion: string;
  cardDataHash: string;
  programHash: string;
}

let cached: { stamp: RulesStamp; cardCount: number } | undefined;

// Cache invalidation keys only on cardRegistry.size; assumes registerCards is append-only and never removes or mutates existing cards.
export function rulesStamp(): RulesStamp {
  if (cached?.cardCount === cardRegistry.size) return cached.stamp;
  const cards = [...cardRegistry.values()]
    .map((card) => ({
      cardNumber: card.cardNumber,
      category: card.category,
      cost: card.cost,
      power: card.power,
      counter: card.counter,
      colors: card.colors,
      types: card.types,
      attribute: card.attribute,
      rules: card.rules,
      officialTextHash: card.officialTextHash ?? null,
    }))
    .sort((left, right) => left.cardNumber.localeCompare(right.cardNumber));
  const programs = [...mechanicProgramsByClause()]
    .map(([clause, claimed]) => [clause, [...claimed].sort()] as const)
    .sort((left, right) => left[0].localeCompare(right[0]));
  const statics = STATIC_ABILITIES.map((ability) => ability.cardNumber).sort();

  const stamp = {
    rulesVersion: RULES_VERSION,
    cardDataHash: sha256Hex(canonicalJson(cards)),
    programHash: sha256Hex(canonicalJson({ programs, statics })),
  };
  cached = { stamp, cardCount: cardRegistry.size };
  return stamp;
}

export { RULES_VERSION } from "./rules-version.js";

// Returns null when recorded is undefined so pre-stamp traces can still attempt replay.
export function describeStampMismatch(
  recorded: RulesStamp | undefined,
  current: RulesStamp = rulesStamp(),
): string | null {
  if (!recorded) return null;
  if (recorded.rulesVersion !== current.rulesVersion) {
    return `This recording was made under rules ${recorded.rulesVersion}; this build implements ${current.rulesVersion}.`;
  }
  if (recorded.cardDataHash !== current.cardDataHash) {
    return "This recording was made under different card data (text or stats changed since), so its actions may no longer be legal.";
  }
  if (recorded.programHash !== current.programHash) {
    return "This recording was made before a card-implementation change, so its actions may no longer be legal.";
  }
  return null;
}
