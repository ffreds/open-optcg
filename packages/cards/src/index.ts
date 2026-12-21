import type { CardFacts, CardRules } from "@one-piece-sim/protocol";
import {
  clausePartsOf,
  clauseTextOf,
  deriveRules,
  type ClauseId,
  type ClauseMarker,
  type ClauseParts,
} from "./rules-derivation.js";
import {
  loadedPrintedText,
  onPrintedTextChange,
  type PrintedText,
} from "./text.js";
import { formatCardRecords } from "./generated.js";
import { communityCardRecords } from "./generated-community.js";
import { op05CardRecords } from "./generated-op05.js";
import { op06CardRecords } from "./generated-op06.js";
import { op07CardRecords } from "./generated-op07.js";
import { op08CardRecords } from "./generated-op08.js";
import { op09CardRecords } from "./generated-op09.js";
import { op10CardRecords } from "./generated-op10.js";
import { op11CardRecords } from "./generated-op11.js";
import { op12CardRecords } from "./generated-op12.js";
import { op13CardRecords } from "./generated-op13.js";
import { op14CardRecords } from "./generated-op14.js";
import { op15CardRecords } from "./generated-op15.js";
import { op16CardRecords } from "./generated-op16.js";
import { op17CardRecords } from "./generated-op17.js";
import { op18CardRecords } from "./generated-op18.js";
import { eb05CardRecords } from "./generated-eb05.js";
import { eb04CardRecords } from "./generated-eb04.js";
import { eb03CardRecords } from "./generated-eb03.js";
import { eb02CardRecords } from "./generated-eb02.js";
import { eb01CardRecords } from "./generated-eb01.js";
import { prb02CardRecords } from "./generated-prb02.js";
import { st01CardRecords } from "./generated-st01.js";
import { st02CardRecords } from "./generated-st02.js";
import { st03CardRecords } from "./generated-st03.js";
import { st04CardRecords } from "./generated-st04.js";
import { st10CardRecords } from "./generated-st10.js";
import { st14CardRecords } from "./generated-st14.js";
import { st29CardRecords } from "./generated-st29.js";
import { st30CardRecords } from "./generated-st30.js";
import { st37CardRecords } from "./generated-st37.js";
import { st38CardRecords } from "./generated-st38.js";
import { st21CardRecords } from "./generated-st21.js";
import { st22CardRecords } from "./generated-st22.js";
import { st16CardRecords } from "./generated-st16.js";
import { st24CardRecords } from "./generated-st24.js";
import { st25CardRecords } from "./generated-st25.js";
import { st27CardRecords } from "./generated-st27.js";
import { pCardRecords } from "./generated-p.js";
import { st11CardRecords } from "./generated-st11.js";
import { st12CardRecords } from "./generated-st12.js";
import { st13CardRecords } from "./generated-st13.js";
import { st15CardRecords } from "./generated-st15.js";
import { st17CardRecords } from "./generated-st17.js";
import { st19CardRecords } from "./generated-st19.js";
import { st20CardRecords } from "./generated-st20.js";
import { sealedPromoCards } from "./sealed-promo.js";

export {
  UNIMPLEMENTED_CLAUSES,
  unimplementedClauses,
  type UnimplementedClause,
} from "./unimplemented-clauses.js";

export {
  CLAUSE_MARKERS,
  clauseTextOf,
  deriveRules,
  printedClausesOf,
  type ClauseId,
  type ClauseMarker,
  type ClauseParts,
  type RulesSource,
} from "./rules-derivation.js";
export {
  clearPrintedText,
  loadPrintedText,
  loadedPrintedText,
  loadedPrintedTextCount,
  loadedPrintedTextPack,
  onPrintedTextChange,
  parsePrintedTextPack,
  type PrintedText,
  type PrintedTextPack,
} from "./text.js";

export { cardBlockPrintings } from "./generated-blocks.js";

export {
  blockPrintingSnapshot,
  blockIconLegality,
  cardBlockIcons,
  cardFormatLegality,
  isStandardLegal,
  DEFAULT_FORMAT_REGION,
  STANDARD_FLOORS,
  UNSTAMPED_BLOCK_PRINTINGS,
  type BlockIcon,
  type DeckFormat,
  type FormatLegality,
  type FormatRegion,
  type StandardFloor,
} from "./block-icons.js";

export type CardRarity = "C" | "UC" | "R" | "SR" | "SEC" | "L" | "P";

export interface CardDefinition {
  cardNumber: string;
  name: string;
  category: string;
  cost: number | null;
  power: number | null;
  counter: number | null;
  colors?: readonly string[];
  types: readonly string[];
  attribute: string | null;
  // Absent on generated records; legality must read rules, and display must call printedText().
  effect?: string;
  trigger?: string;
  rules: CardRules;
  officialTextHash?: string;
  sourceMatch?: boolean;
  rarity?: CardRarity;
}

export type CardRecord = Omit<CardDefinition, "rules"> &
  Partial<Pick<CardDefinition, "rules">>;

export interface PlayableCardDefinition extends CardDefinition {
  cost: number;
  power: number;
}

export function resolveCardRecord(card: CardRecord): CardDefinition {
  if (card.rules) return card as CardDefinition;
  if (card.effect === undefined || card.trigger === undefined) {
    throw new Error(
      `CARD_WITHOUT_RULES_OR_TEXT: ${card.cardNumber} carries neither derived rules nor printed text`,
    );
  }
  return {
    ...card,
    rules: deriveRules({
      name: card.name,
      category: card.category,
      effect: card.effect,
      trigger: card.trigger,
    }),
  };
}

const fixtureCards: CardRecord[] = [
  {
    cardNumber: "FIX-LEADER-R",
    name: "Fixture Red Leader",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture"],
    attribute: "Strike",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-LEADER-B",
    name: "Fixture Blue Leader",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture"],
    attribute: "Strike",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-LEADER-UTA",
    name: "Uta",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture", "FILM"],
    attribute: "Special",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-LEADER-ODEN",
    name: "Kouzuki Oden",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture", "Land of Wano"],
    attribute: "Slash",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-LEADER-PERONA",
    name: "Perona",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture", "Thriller Bark Pirates"],
    attribute: "Special",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-LEADER-VEGAPUNK",
    name: "Vegapunk",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture", "Egghead"],
    attribute: "Wisdom",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-STAGE-ZOU",
    name: "Zou",
    category: "stage",
    cost: 1,
    power: null,
    counter: null,
    types: ["Fixture", "Minks"],
    attribute: null,
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-STAGE-ONIGASHIMA",
    name: "Onigashima Island",
    category: "stage",
    cost: 1,
    power: null,
    counter: null,
    types: ["Fixture", "Animal Kingdom Pirates"],
    attribute: null,
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-LEADER-EB04",
    name: "Nefeltari Vivi",
    category: "leader",
    cost: 5,
    power: 5000,
    counter: null,
    types: ["Fixture", "Minks", "Foxy Pirates", "CP0"],
    attribute: "Strike",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-001",
    name: "Fixture Deckhand",
    category: "character",
    cost: 1,
    power: 2000,
    counter: 1000,
    types: ["Fixture"],
    attribute: "Strike",
    effect: "",
    trigger: "",
  },
  {
    cardNumber: "FIX-002",
    name: "Fixture Captain",
    category: "character",
    cost: 2,
    power: 4000,
    counter: 1000,
    types: ["Fixture"],
    attribute: "Slash",
    effect: "",
    trigger: "",
  },
];

const setRecord = (card: CardRecord): [string, CardDefinition] => [
  card.cardNumber,
  resolveCardRecord(card),
];

export const cardRegistry = new Map<string, CardDefinition>([
  ...fixtureCards.map(setRecord),
  ...sealedPromoCards.map(setRecord),
  ...communityCardRecords.map(setRecord),
  ...formatCardRecords.map(setRecord),
  // Order matters: set spreads go last so duplicate cardNumbers keep set-level rarity and set-page rules over community/deck records.
  ...op05CardRecords.map(setRecord),
  ...op06CardRecords.map(setRecord),
  ...op07CardRecords.map(setRecord),
  ...op08CardRecords.map(setRecord),
  ...op09CardRecords.map(setRecord),
  ...op10CardRecords.map(setRecord),
  ...op11CardRecords.map(setRecord),
  ...op12CardRecords.map(setRecord),
  ...op13CardRecords.map(setRecord),
  ...op14CardRecords.map(setRecord),
  ...op15CardRecords.map(setRecord),
  ...op16CardRecords.map(setRecord),
  ...op17CardRecords.map(setRecord),
  ...op18CardRecords.map(setRecord),
  ...eb05CardRecords.map(setRecord),
  ...eb04CardRecords.map(setRecord),
  ...eb03CardRecords.map(setRecord),
  ...eb02CardRecords.map(setRecord),
  ...eb01CardRecords.map(setRecord),
  ...prb02CardRecords.map(setRecord),
  ...st01CardRecords.map(setRecord),
  ...st02CardRecords.map(setRecord),
  ...st03CardRecords.map(setRecord),
  ...st04CardRecords.map(setRecord),
  ...st10CardRecords.map(setRecord),
  ...st14CardRecords.map(setRecord),
  ...st29CardRecords.map(setRecord),
  ...st30CardRecords.map(setRecord),
  ...st37CardRecords.map(setRecord),
  ...st38CardRecords.map(setRecord),
  ...st21CardRecords.map(setRecord),
  ...st22CardRecords.map(setRecord),
  ...st16CardRecords.map(setRecord),
  ...st24CardRecords.map(setRecord),
  ...st25CardRecords.map(setRecord),
  ...st27CardRecords.map(setRecord),
  ...pCardRecords.map(setRecord),
  ...st11CardRecords.map(setRecord),
  ...st12CardRecords.map(setRecord),
  ...st13CardRecords.map(setRecord),
  ...st15CardRecords.map(setRecord),
  ...st17CardRecords.map(setRecord),
  ...st19CardRecords.map(setRecord),
  ...st20CardRecords.map(setRecord),
]);

export interface CardDatabase {
  get(cardNumber: string): CardDefinition | undefined;
  require(cardNumber: string): CardDefinition;
  facts(cardNumber: string): CardFacts;
  names(): ReadonlyMap<string, string>;
  cards(): Iterable<CardDefinition>;
}

export function createCardDatabase(
  sets: readonly (readonly CardRecord[])[],
): CardDatabase {
  const registry = new Map<string, CardDefinition>();
  for (const set of sets) {
    for (const card of set)
      registry.set(card.cardNumber, resolveCardRecord(card));
  }
  return databaseOver(registry);
}

function databaseOver(
  registry: ReadonlyMap<string, CardDefinition>,
): CardDatabase {
  const factsOf = new Map<string, CardFacts>();
  onPrintedTextChange(() => {
    factsOf.clear();
  });
  const require_ = (cardNumber: string): CardDefinition => {
    const card = registry.get(cardNumber);
    if (!card) throw new Error(`UNKNOWN_CARD: ${cardNumber}`);
    return card;
  };

  return {
    get: (cardNumber) => registry.get(cardNumber),
    require: require_,
    facts: (cardNumber) => {
      const cached = factsOf.get(cardNumber);
      if (cached) return cached;
      const facts = factsFromDefinition(cardNumber, require_(cardNumber));
      factsOf.set(cardNumber, facts);
      return facts;
    },
    names: () =>
      new Map(
        [...registry.values()].map((card) => [card.cardNumber, card.name]),
      ),
    cards: () => registry.values(),
  };
}

export const cards: CardDatabase = databaseOver(cardRegistry);

export function registerCards(records: readonly CardRecord[]): void {
  const shipped = records.filter((card) => cardRegistry.has(card.cardNumber));
  if (shipped.length > 0) {
    throw new Error(
      `CARD_ALREADY_SHIPPED: ${shipped.map((card) => card.cardNumber).join(", ")}`,
    );
  }
  // Resolve all records before mutating cardRegistry so a malformed entry leaves the registry unchanged.
  const resolved = records.map(setRecord);
  for (const [cardNumber, card] of resolved) cardRegistry.set(cardNumber, card);
}

export function printedText(cardNumber: string): PrintedText | undefined {
  const loaded = loadedPrintedText(cardNumber);
  if (loaded) return loaded;
  const card = cards.get(cardNumber);
  if (card?.effect === undefined || card.trigger === undefined)
    return undefined;
  return { effect: card.effect, trigger: card.trigger };
}

export function clauseText(
  cardNumber: string,
  marker: ClauseMarker,
): string | undefined {
  const text = printedText(cardNumber);
  return text ? clauseTextOf(text.effect, marker) : undefined;
}

export function counterClauseParts(
  cardNumber: string,
): ClauseParts | undefined {
  return clauseParts(cardNumber, "[Counter]");
}

export function clauseParts(
  cardNumber: string,
  marker: ClauseMarker,
): ClauseParts | undefined {
  const summary = requireKnownCard(cardNumber).rules.clauseSummaries[marker];
  if (!summary) return undefined;
  const text = printedText(cardNumber);
  const fromText = text ? clausePartsOf(text.effect, marker) : undefined;
  return fromText?.rest ? { ...summary, rest: fromText.rest } : { ...summary };
}

export function printedClauses(cardNumber: string): readonly ClauseId[] {
  return requireKnownCard(cardNumber).rules.clauses as readonly ClauseId[];
}

function factsFromDefinition(
  cardNumber: string,
  definition: CardDefinition,
): CardFacts {
  const { rules } = definition;
  const text = printedText(cardNumber);
  return {
    cardNumber,
    name: definition.name,
    category: definition.category as CardFacts["category"],
    cost: definition.cost ?? 0,
    power: definition.power ?? 0,
    counter: definition.counter ?? 0,
    colors: definition.colors ?? [],
    types: definition.types,
    attribute: definition.attribute,
    keywords: rules.keywords,
    donRequirement: rules.donRequirement,
    donDeckSize: rules.donDeckSize,
    hasTrigger: rules.hasTrigger,
    hasCounterEvent: rules.hasCounterEvent,
    rules,
    ...(text ? { effect: text.effect, trigger: text.trigger } : {}),
  };
}

export function cardFacts(cardNumber: string): CardFacts {
  return cards.facts(cardNumber);
}

export function cardNames(cardNumber: string): readonly string[] {
  const definition = requireKnownCard(cardNumber);
  return [definition.name, ...definition.rules.nameAliases];
}

export function isIdentityWildcard(cardNumber: string): boolean {
  return requireKnownCard(cardNumber).rules.identityWildcard;
}

export function hasCardName(cardNumber: string, name: string): boolean {
  if (isIdentityWildcard(cardNumber)) return true;
  return cardNames(cardNumber).includes(name);
}

export function hasCardType(cardNumber: string, type: string): boolean {
  if (isIdentityWildcard(cardNumber)) return true;
  return requireKnownCard(cardNumber).types.includes(type);
}

export function hasCardTypeIncluding(
  cardNumber: string,
  text: string,
): boolean {
  if (isIdentityWildcard(cardNumber)) return true;
  return requireKnownCard(cardNumber).types.some((type) => type.includes(text));
}

export function hasCardAttribute(
  cardNumber: string,
  attribute: string,
): boolean {
  if (isIdentityWildcard(cardNumber)) return true;
  return cardAttributes(requireKnownCard(cardNumber)).includes(attribute);
}

export function cardAttributes(card: CardDefinition): readonly string[] {
  return card.attribute?.split("/").map((part) => part.trim()) ?? [];
}

export function requireKnownCard(cardNumber: string): CardDefinition {
  return cards.require(cardNumber);
}

export function requirePlayableCard(
  cardNumber: string,
): PlayableCardDefinition {
  const card = requireKnownCard(cardNumber);
  if (card.cost === null || card.power === null) {
    throw new Error(`UNPLAYABLE_CARD_TYPE: ${cardNumber}`);
  }
  return card as PlayableCardDefinition;
}
