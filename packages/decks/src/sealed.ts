import {
  cardRegistry,
  unimplementedClauses,
  type CardDefinition,
  type CardRarity,
} from "@one-piece-sim/cards";
import { nextInt, seedRng } from "@one-piece-sim/protocol";
import type { DeckManifest } from "./index.js";

export const SEALED_DECK_SIZE = 40;

export const SEALED_PACK_COUNT = 6;

export const SEALED_LEADER = "SEALED-LUFFY";

export const SEALED_LEADER_IMAGE_URL =
  "https://cdn11.bigcommerce.com/s-ua4dd/images/stencil/1280x1280/products/257018/341684/518691__35034.1732611797.jpg?c=2";
export const SEALED_LEADER_SOURCE_PAGE =
  "https://www.gamenerdz.com/monkey-d-luffy-leader-pack-sealed-battle-2023-vol-1-one-piece-promotion-cards";

export interface PackSlot {
  readonly count: number;
  readonly options: readonly { rarity: CardRarity; weight: number }[];
}

export const BOOSTER_PACK: readonly PackSlot[] = [
  {
    count: 1,
    options: [
      { rarity: "L", weight: 8 },
      { rarity: "C", weight: 16 },
    ],
  },
  { count: 6, options: [{ rarity: "C", weight: 24 }] },
  { count: 3, options: [{ rarity: "UC", weight: 24 }] },
  { count: 1, options: [{ rarity: "R", weight: 24 }] },
  {
    count: 1,
    options: [
      { rarity: "R", weight: 65 },
      { rarity: "SR", weight: 6 },
      { rarity: "SEC", weight: 1 },
    ],
  },
];

export interface SealedExpansion {
  readonly code: string;
  readonly productCode: string;
  readonly title: string;
  readonly productPage: string;
  readonly packImageUrl: string;
}

export const SEALED_EXPANSIONS: readonly SealedExpansion[] = [
  {
    code: "OP10",
    productCode: "OP-10",
    title: "Royal Blood",
    productPage: "https://en.onepiece-cardgame.com/products/boosters/op10.php",
    packImageUrl:
      "https://en.onepiece-cardgame.com/renewal/images/products/boosters/op10/img_item01.webp",
  },
  {
    code: "OP11",
    productCode: "OP-11",
    title: "A Fist of Divine Speed",
    productPage: "https://en.onepiece-cardgame.com/products/boosters/op11.php",
    packImageUrl:
      "https://en.onepiece-cardgame.com/renewal/images/products/boosters/op11/img_item01.webp",
  },
  {
    code: "OP12",
    productCode: "OP-12",
    title: "Legacy of the Master",
    productPage: "https://en.onepiece-cardgame.com/products/boosters/op12.php",
    packImageUrl:
      "https://en.onepiece-cardgame.com/renewal/images/products/boosters/op12/img_item01.webp",
  },
  {
    code: "OP13",
    productCode: "OP-13",
    title: "Carrying On His Will",
    productPage: "https://en.onepiece-cardgame.com/products/boosters/op13/",
    packImageUrl:
      "https://en.onepiece-cardgame.com/products/boosters/op13/images/img_item01.webp",
  },
  {
    code: "OP14",
    productCode: "OP14-EB04",
    title: "The Azure Sea's Seven",
    productPage:
      "https://en.onepiece-cardgame.com/products/boosters/op14-eb04.php",
    packImageUrl:
      "https://en.onepiece-cardgame.com/renewal/images/products/boosters/op14/img_item01.webp",
  },
  {
    code: "OP15",
    productCode: "OP15-EB04",
    title: "Adventure on Kami's Island",
    productPage:
      "https://en.onepiece-cardgame.com/products/boosters/op15-eb04.php",
    packImageUrl:
      "https://en.onepiece-cardgame.com/renewal/images/products/boosters/op15-eb04/img_item01.webp",
  },
  {
    code: "OP16",
    productCode: "OP-16",
    title: "The Time of Battle",
    productPage: "https://en.onepiece-cardgame.com/products/op16.html",
    packImageUrl:
      "https://en.onepiece-cardgame.com/onepiececg/bccard/en/products/2026/03/26/olc1E9Gg9WXeLP6V/img_item01.webp",
  },
  {
    code: "OP17",
    productCode: "OP-17",
    title: "The World's Strongest Warriors",
    productPage: "https://en.onepiece-cardgame.com/products/boosters/op17/",
    packImageUrl:
      "https://en.onepiece-cardgame.com/products/boosters/op17/images/others/product_pack.webp",
  },
  {
    code: "OP18",
    productCode: "OP-18",
    title: "The Dominance of God",
    productPage: "https://en.onepiece-cardgame.com/products/op18.html",
    packImageUrl:
      "https://en.onepiece-cardgame.com/onepiececg/bccard/en/products/2026/09/18/rGCJ1ZUyi5qrA7zL/img_item01.webp",
  },
];

export const DEFAULT_SEALED_EXPANSION = SEALED_EXPANSIONS.at(-1)!.code;

export function sealedExpansion(code: string): SealedExpansion | undefined {
  return SEALED_EXPANSIONS.find((expansion) => expansion.code === code);
}

export function requireSealedExpansion(code: string): SealedExpansion {
  const expansion = sealedExpansion(code);
  if (!expansion) throw new Error(`UNKNOWN_SEALED_EXPANSION: ${code}`);
  return expansion;
}

export function sealedSetPrefix(code: string): string {
  return `${requireSealedExpansion(code).code}-`;
}

export interface SealedPool {
  readonly seed: string;
  readonly expansion: string;
  readonly packCount: number;
  readonly packs: readonly (readonly string[])[];
  readonly cards: readonly string[];
}

type Draw = (maximum: number) => number;

function seededDraw(seed: string): Draw {
  let state = seedRng(seed);
  return (maximum: number) => {
    const result = nextInt(state, maximum);
    state = result.state;
    return result.value;
  };
}

export function sealedCardsByRarity(
  expansion: string = DEFAULT_SEALED_EXPANSION,
): ReadonlyMap<CardRarity, readonly CardDefinition[]> {
  const prefix = sealedSetPrefix(expansion);
  const buckets = new Map<CardRarity, CardDefinition[]>();
  const sorted = [...cardRegistry.values()]
    .filter((card) => card.cardNumber.startsWith(prefix))
    // Sort by cardNumber so pool RNG is independent of cardRegistry insertion order.
    .sort((left, right) => left.cardNumber.localeCompare(right.cardNumber));
  for (const card of sorted) {
    if (!card.rarity) continue;
    const bucket = buckets.get(card.rarity) ?? [];
    bucket.push(card);
    buckets.set(card.rarity, bucket);
  }
  return buckets;
}

function pickRarity(slot: PackSlot, draw: Draw): CardRarity {
  const total = slot.options.reduce((sum, option) => sum + option.weight, 0);
  let roll = draw(total);
  for (const option of slot.options) {
    if (roll < option.weight) return option.rarity;
    roll -= option.weight;
  }
  return slot.options.at(-1)!.rarity;
}

export function openPacks(
  seed: string,
  packCount: number = SEALED_PACK_COUNT,
  expansion: string = DEFAULT_SEALED_EXPANSION,
): SealedPool {
  // Namespace seed so pack opening and game RNG do not share a stream.
  const draw = seededDraw(`sealed:${seed}`);
  const buckets = sealedCardsByRarity(expansion);
  const packs: string[][] = [];

  for (let index = 0; index < packCount; index += 1) {
    const needed = new Map<CardRarity, number>();
    for (const slot of BOOSTER_PACK) {
      for (let n = 0; n < slot.count; n += 1) {
        const rarity = pickRarity(slot, draw);
        needed.set(rarity, (needed.get(rarity) ?? 0) + 1);
      }
    }
    const opened: string[] = [];
    for (const [rarity, count] of needed) {
      const bucket = buckets.get(rarity) ?? [];
      const remaining = [...bucket];
      for (let n = 0; n < count && remaining.length > 0; n += 1) {
        const [chosen] = remaining.splice(draw(remaining.length), 1);
        opened.push(chosen!.cardNumber);
      }
    }
    packs.push(opened);
  }

  return {
    seed,
    expansion: requireSealedExpansion(expansion).code,
    packCount,
    packs,
    cards: packs.flat(),
  };
}

export function poolCounts(pool: SealedPool): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const cardNumber of pool.cards) {
    counts.set(cardNumber, (counts.get(cardNumber) ?? 0) + 1);
  }
  return counts;
}

export function playablePoolCards(
  pool: SealedPool,
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const [cardNumber, count] of poolCounts(pool)) {
    const card = cardRegistry.get(cardNumber);
    if (!card || card.category === "leader") continue;
    counts.set(cardNumber, count);
  }
  return counts;
}

export interface SealedPoolCoverage {
  mainDeckCards: number;
  partialCards: ReadonlyMap<string, readonly string[]>;
}

export function sealedPoolCoverage(pool: SealedPool): SealedPoolCoverage {
  const partialCards = new Map<string, readonly string[]>();
  let mainDeckCards = 0;
  for (const [cardNumber, count] of poolCounts(pool)) {
    const card = cardRegistry.get(cardNumber);
    if (!card || card.category === "leader") continue;
    mainDeckCards += count;
    const gaps = unimplementedClauses(cardNumber);
    if (gaps.length > 0) partialCards.set(cardNumber, gaps);
  }
  return {
    mainDeckCards,
    partialCards,
  };
}

export interface SealedDeck {
  readonly cards: Readonly<Record<string, number>>;
}

export interface SealedValidation {
  cardCount: number;
  errors: readonly string[];
}

export function validateSealedDeck(
  deck: SealedDeck,
  pool: SealedPool,
): SealedValidation {
  const errors: string[] = [];
  const available = poolCounts(pool);
  let cardCount = 0;

  for (const [cardNumber, quantity] of Object.entries(deck.cards)) {
    cardCount += quantity;
    const card = cardRegistry.get(cardNumber);
    if (!card) {
      errors.push(`${cardNumber} is not a known card.`);
      continue;
    }
    if (card.category === "leader") {
      errors.push(`${cardNumber} is a Leader and cannot be in the main deck.`);
      continue;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      errors.push(`${cardNumber} must have a positive whole-number quantity.`);
    }
    // No colour check and no copy limit: both are lifted in sealed.
    const opened = available.get(cardNumber) ?? 0;
    if (quantity > opened) {
      errors.push(
        `${cardNumber}: deck uses ${quantity} but the pool opened ${opened}.`,
      );
    }
  }

  if (cardCount !== SEALED_DECK_SIZE) {
    errors.unshift(
      `A sealed deck must contain exactly ${SEALED_DECK_SIZE} cards (currently ${cardCount}).`,
    );
  }
  return { cardCount, errors };
}

export function sealedSideboard(
  deck: SealedDeck,
  pool: SealedPool,
): ReadonlyMap<string, number> {
  const remaining = new Map(poolCounts(pool));
  for (const [cardNumber, quantity] of Object.entries(deck.cards)) {
    const left = (remaining.get(cardNumber) ?? 0) - quantity;
    if (left > 0) remaining.set(cardNumber, left);
    else remaining.delete(cardNumber);
  }
  return remaining;
}

export function sealedDeckManifest(
  deck: SealedDeck,
  pool: SealedPool,
): DeckManifest {
  return {
    id: `SEALED-${pool.expansion}-${pool.seed}`,
    leader: SEALED_LEADER,
    cards: { ...deck.cards },
    deckSize: SEALED_DECK_SIZE,
  };
}

export function sealedPoolIsBuildable(pool: SealedPool): {
  buildable: boolean;
  playable: number;
  shortfall: number;
} {
  const playable = [...playablePoolCards(pool).values()].reduce(
    (total, count) => total + count,
    0,
  );
  return {
    buildable: playable >= SEALED_DECK_SIZE,
    playable,
    shortfall: Math.max(0, SEALED_DECK_SIZE - playable),
  };
}

export interface RankedSealedCandidate {
  cardNumber: string;
  score: number;
}

export function rankSealedPoolCandidates(
  pool: SealedPool,
): RankedSealedCandidate[] {
  const candidates: RankedSealedCandidate[] = [];
  for (const [cardNumber, count] of playablePoolCards(pool)) {
    const card = cardRegistry.get(cardNumber)!;
    const cost = card.cost ?? 0;
    const counter = card.counter ?? 0;
    const eventPenalty =
      card.category === "event"
        ? card.rules.eventConditionDependsOnPool
          ? 15
          : 5
        : 0;
    const score = cost * 10 - counter / 500 + eventPenalty;
    for (let copy = 0; copy < count; copy += 1) {
      candidates.push({ cardNumber, score });
    }
  }
  candidates.sort(
    (left, right) =>
      left.score - right.score ||
      left.cardNumber.localeCompare(right.cardNumber),
  );
  return candidates;
}

export function autoBuildSealedDeck(pool: SealedPool): SealedDeck {
  const candidates = rankSealedPoolCandidates(pool);
  const cards: Record<string, number> = {};
  for (const candidate of candidates.slice(0, SEALED_DECK_SIZE)) {
    cards[candidate.cardNumber] = (cards[candidate.cardNumber] ?? 0) + 1;
  }
  return { cards };
}

export type GrapeBucket = "G" | "R" | "A" | "P" | "E";

function isGrapeBomb(card: CardDefinition): boolean {
  const cost = card.cost ?? 0;
  const power = card.power ?? 0;
  if (card.category !== "character") return false;
  if (cost >= 8 && power >= 8000) return true;
  return card.rules.tokens.includes("[Rush]") && cost >= 6 && power >= 7000;
}

function isGrapeProtection(card: CardDefinition): boolean {
  return (
    card.category === "character" &&
    (card.rules.tokens.includes("[Blocker]") || (card.counter ?? 0) >= 2000)
  );
}

export function classifyGrape(card: CardDefinition): GrapeBucket {
  if (isGrapeBomb(card)) return "G";
  if (card.rules.removalText) return "R";
  if (card.rules.advantageText) return "A";
  if (isGrapeProtection(card)) return "P";
  return "E";
}

export const GRAPE_FILL_ORDER: readonly GrapeBucket[] = [
  "G",
  "R",
  "A",
  "E",
  "P",
];

export function rankSealedPoolCandidatesGrape(
  pool: SealedPool,
): RankedSealedCandidate[] {
  const buckets: Record<GrapeBucket, RankedSealedCandidate[]> = {
    G: [],
    R: [],
    A: [],
    P: [],
    E: [],
  };
  for (const [cardNumber, count] of playablePoolCards(pool)) {
    const card = cardRegistry.get(cardNumber)!;
    const bucket = classifyGrape(card);
    const score =
      bucket === "G"
        ? -(card.power ?? 0)
        : bucket === "E"
          ? (card.cost ?? 0) * 10 - (card.counter ?? 0) / 500
          : (card.cost ?? 0) * 10;
    for (let copy = 0; copy < count; copy += 1) {
      buckets[bucket].push({ cardNumber, score });
    }
  }
  for (const bucket of Object.values(buckets)) {
    bucket.sort(
      (left, right) =>
        left.score - right.score ||
        left.cardNumber.localeCompare(right.cardNumber),
    );
  }
  return GRAPE_FILL_ORDER.flatMap((letter) => buckets[letter]);
}

export function autoBuildSealedDeckGrape(pool: SealedPool): SealedDeck {
  const candidates = rankSealedPoolCandidatesGrape(pool);
  const cards: Record<string, number> = {};
  for (const candidate of candidates.slice(0, SEALED_DECK_SIZE)) {
    cards[candidate.cardNumber] = (cards[candidate.cardNumber] ?? 0) + 1;
  }
  return { cards };
}
