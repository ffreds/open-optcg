import { cardRegistry, type CardDefinition } from "@one-piece-sim/cards";
import {
  deckFormat,
  deckManifests,
  FORMAT_DECK_IDS,
  isEventRestricted,
  type DeckManifest,
  type EditableDeck,
  type FormatDeckId,
} from "@one-piece-sim/decks";

export {
  copyLimit,
  exportDeckList,
  parseDeckList,
  validateDeck,
  type DeckValidation,
  type EditableDeck,
} from "@one-piece-sim/decks";

export const supportedCards = [...cardRegistry.values()]
  .filter((card) => !card.cardNumber.startsWith("FIX-"))
  .sort((left, right) => left.cardNumber.localeCompare(right.cardNumber));

export const supportedLeaders = supportedCards.filter(
  (card) => card.category === "leader" && !isEventRestricted(card),
);

const supportedMainDeckCards = supportedCards.filter(
  (card) => card.category !== "leader",
);

export function cardsForLeader(leaderCardNumber: string): CardDefinition[] {
  const leader = supportedLeaders.find(
    (card) => card.cardNumber === leaderCardNumber,
  );
  if (!leader?.colors?.length) return [];
  return supportedMainDeckCards.filter((card) =>
    card.colors?.some((color) => leader.colors!.includes(color)),
  );
}

export function deckFromBase(deckId: FormatDeckId): EditableDeck {
  const manifest = deckManifests[deckId]!;
  return {
    leader: manifest.leader,
    cards: { ...manifest.cards },
    format: deckFormat(manifest),
  };
}

export function toManifest(deck: EditableDeck, id: string): DeckManifest {
  return {
    id,
    leader: deck.leader,
    cards: { ...deck.cards },
    format: deck.format ?? "standard",
  };
}

export interface CostBucket {
  cost: number;
  label: string;
  count: number;
}

export interface DeckAnalytics {
  total: number;
  curve: readonly CostBucket[];
  peak: number;
  averageCost: number;
  categories: { character: number; event: number; stage: number };
  counters: { plus1000: number; plus2000: number };
  counterPower: number;
  counterEvents: number;
  triggers: number;
  blockers: number;
  leaderTypes: readonly string[];
  sharedType: number;
  named: number;
  colors: readonly { color: string; count: number }[];
}

const CURVE_CAP = 7;

function referencedNames(card: CardDefinition): Set<string> {
  return new Set(
    card.rules.tokens.map((token) => token.replace(/^\[|\]$/g, "")),
  );
}

export function deckAnalytics(deck: EditableDeck): DeckAnalytics {
  const counts = Array.from({ length: CURVE_CAP + 1 }, () => 0);
  const leader = cardRegistry.get(deck.leader);
  const leaderTypes = leader?.types ?? [];
  const leaderColors = leader?.colors ?? [];
  const leaderRefers = leader ? referencedNames(leader) : new Set<string>();
  const colorCounts = new Map(leaderColors.map((color) => [color, 0]));
  const analytics: DeckAnalytics = {
    total: 0,
    curve: [],
    peak: 0,
    averageCost: 0,
    categories: { character: 0, event: 0, stage: 0 },
    counters: { plus1000: 0, plus2000: 0 },
    counterPower: 0,
    counterEvents: 0,
    triggers: 0,
    blockers: 0,
    leaderTypes,
    sharedType: 0,
    named: 0,
    colors: [],
  };
  let costTotal = 0;
  for (const [cardNumber, quantity] of Object.entries(deck.cards)) {
    const card = cardRegistry.get(cardNumber);
    if (!card || quantity <= 0) continue;
    analytics.total += quantity;
    const cost = card.cost ?? 0;
    costTotal += cost * quantity;
    counts[Math.min(cost, CURVE_CAP)]! += quantity;
    if (card.category === "character")
      analytics.categories.character += quantity;
    else if (card.category === "event") analytics.categories.event += quantity;
    else if (card.category === "stage") analytics.categories.stage += quantity;
    const counter = card.counter ?? 0;
    if (counter >= 2000) analytics.counters.plus2000 += quantity;
    else if (counter >= 1000) analytics.counters.plus1000 += quantity;
    analytics.counterPower += counter * quantity;
    if (card.rules.hasCounterEvent) {
      analytics.counterEvents += quantity;
      analytics.counterPower +=
        (card.rules.clauseSummaries["[Counter]"]?.power ?? 0) * quantity;
    }
    if (card.rules.hasTrigger) analytics.triggers += quantity;
    if (card.rules.keywords.includes("Blocker")) analytics.blockers += quantity;
    if (card.types.some((type) => leaderTypes.includes(type)))
      analytics.sharedType += quantity;
    const cardRefers = referencedNames(card);
    const namedByLeader =
      leaderRefers.has(card.name) ||
      card.types.some((type) => leaderRefers.has(type));
    const namesLeader =
      leader !== undefined &&
      (cardRefers.has(leader.name) ||
        leaderTypes.some((type) => cardRefers.has(type)));
    if (namedByLeader || namesLeader) analytics.named += quantity;
    for (const color of card.colors ?? []) {
      if (colorCounts.has(color))
        colorCounts.set(color, colorCounts.get(color)! + quantity);
    }
  }
  analytics.curve = counts.map((count, cost) => ({
    cost,
    label: cost === CURVE_CAP ? `${cost}+` : `${cost}`,
    count,
  }));
  analytics.peak = Math.max(...counts);
  analytics.averageCost = analytics.total ? costTotal / analytics.total : 0;
  analytics.colors = [...colorCounts].map(([color, count]) => ({
    color,
    count,
  }));
  return analytics;
}

export { FORMAT_DECK_IDS };
