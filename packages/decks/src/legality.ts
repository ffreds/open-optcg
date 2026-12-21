import {
  cardFormatLegality,
  cardRegistry,
  type CardDefinition,
  type DeckFormat,
} from "@one-piece-sim/cards";

export interface EditableDeck {
  leader: string;
  cards: Record<string, number>;
  format?: DeckFormat;
}

export interface DeckValidation {
  cardCount: number;
  format: DeckFormat;
  errors: readonly string[];
}

const BANNED_CARDS = new Set([
  "OP06-047",
  "OP03-040",
  "OP06-086",
  "ST10-001",
  "OP06-116",
  "OP14-020",
]);
const BANNED_PAIRS: readonly (readonly [string, string])[] = [
  ["OP07-115", "EB04-058"],
  ["OP11-040", "OP11-067"],
  ["OP11-040", "OP08-069"],
];

export const isEventRestricted = (card: CardDefinition): boolean =>
  card.rules.eventRestricted;

export function copyLimit(card: CardDefinition): number {
  return card.rules.copyLimit;
}

export function validateDeck(deck: EditableDeck): DeckValidation {
  const errors: string[] = [];
  const format = deck.format ?? "standard";
  const leader = cardRegistry.get(deck.leader);
  if (!leader || leader.category !== "leader") {
    errors.push("Choose one supported Leader card.");
  } else if (BANNED_CARDS.has(leader.cardNumber)) {
    errors.push(
      `${leader.cardNumber} is currently banned from official decks. Choose another Leader.`,
    );
  } else if (isEventRestricted(leader)) {
    errors.push(
      `${leader.cardNumber} may only be used in designated events, not in constructed decks.`,
    );
  } else {
    const leaderLegality = cardFormatLegality(leader.cardNumber, format);
    if (!leaderLegality.legal) {
      errors.push(
        `${leader.cardNumber} is not legal in Standard: ${leaderLegality.reason}. Build this deck for Extra Regulation, or choose another Leader.`,
      );
    }
  }

  let cardCount = 0;
  for (const [cardNumber, quantity] of Object.entries(deck.cards)) {
    cardCount += quantity;
    if (BANNED_CARDS.has(cardNumber)) {
      errors.push(`${cardNumber} is currently banned from official decks.`);
    }
    const card = cardRegistry.get(cardNumber);
    if (!card || card.category === "leader") {
      errors.push(`${cardNumber} is not a supported main-deck card.`);
      continue;
    }
    const legality = cardFormatLegality(cardNumber, format);
    if (!legality.legal) {
      errors.push(
        `${cardNumber} is not legal in Standard: ${legality.reason}. Build this deck for Extra Regulation, or replace it.`,
      );
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      errors.push(`${cardNumber} must have a positive whole-number quantity.`);
    } else if (quantity > copyLimit(card)) {
      errors.push(`${cardNumber} allows at most ${copyLimit(card)} copies.`);
    }
    if (
      leader?.colors?.length &&
      card.colors?.length &&
      !card.colors.some((color) => leader.colors!.includes(color))
    ) {
      errors.push(
        `${cardNumber} (${card.colors.join("/")}) does not match the Leader's ${leader.colors.join("/")} colors.`,
      );
    }
    const requiredType = leader?.rules.deckTypeRestriction ?? "";
    if (requiredType && !card.types.includes(requiredType)) {
      errors.push(
        `${cardNumber} is not a {${requiredType}} type card, which ${leader!.cardNumber} restricts the deck to.`,
      );
    }
    const eventCostLimit = leader?.rules.deckEventCostLimit ?? null;
    if (
      eventCostLimit !== null &&
      card.category === "event" &&
      (card.cost ?? 0) >= eventCostLimit
    ) {
      errors.push(
        `${cardNumber} is an Event with a cost of ${card.cost}, and ${leader!.cardNumber} bars Events with a cost of ${eventCostLimit} or more.`,
      );
    }
    const costLimit = leader?.rules.deckCostLimit ?? null;
    if (costLimit !== null && (card.cost ?? 0) >= costLimit) {
      errors.push(
        `${cardNumber} has a cost of ${card.cost}, and ${leader!.cardNumber} bars cards with a cost of ${costLimit} or more.`,
      );
    }
  }
  for (const [first, second] of BANNED_PAIRS) {
    if (deck.cards[first] && deck.cards[second]) {
      errors.push(
        `${first} and ${second} cannot be included in the same deck.`,
      );
    }
  }
  if (cardCount !== 50)
    errors.unshift(
      `The deck must contain exactly 50 cards (currently ${cardCount}).`,
    );
  return { cardCount, format, errors };
}
