import {
  cards,
  hasCardTypeIncluding,
  type CardDatabase,
  type CardDefinition,
} from "@one-piece-sim/cards";
import { storedBasePower } from "./base-power.js";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, CardInstance, GameState } from "./model.js";

export type Keyword =
  | "Blocker"
  | "Rush"
  | "Rush: Character"
  | "Unblockable"
  | "Double Attack"
  | "Banish";

export interface AbilityContext {
  state: GameState;
  playerId: PlayerId;
  card: CardInstance;
  isLeader: boolean;
  db: CardDatabase;
}

type PowerLayer =
  | { kind: "set-base"; value: (context: AbilityContext) => number | undefined }
  | { kind: "add"; value: (context: AbilityContext) => number };

export interface StaticAbility {
  cardNumber: string;
  scope:
    | "self"
    | "controller-aura"
    | "board-aura"
    | "opponent-aura"
    | "opponent-board-aura"
    | "stage-aura"
    | "opponent-stage-aura";
  // Read by card-support tests for continuous rows implementing timed clauses (e.g. OP16-055 applies only while attack is open).
  implementsClause?: "[When Attacking]";
  // Board auras only: a copy on the field projects the aura only while its own state satisfies this (e.g. ST02-014 rested with DON!! x1).
  sourceActive?: (state: GameState, source: BoardCard) => boolean;
  power?: PowerLayer;
  // Per Bandai OP-17 Q&A, scope: "self" cost layers apply only on the controller's field (not hand/trash/deck) unless costZone is set.
  cost?: (context: AbilityContext) => number;
  costZone?: "hand";
  handCounter?: { category: string; amount: number };
  keyword?: { keyword: Keyword; when: (context: AbilityContext) => boolean };
  readsDon?: readonly DonCountRead[];
  attacksActive?: (context: AbilityContext) => boolean;
  charactersPlayRested?: (context: AbilityContext) => boolean;
  trashPlayRush?: (context: AbilityContext, cardNumber: string) => boolean;
  // Applies only to rules-based Life damage (not effects that add a Life card to hand).
  faceUpLifeGoesToDeckBottom?: (context: AbilityContext) => boolean;
  donPhaseDonToLeader?: (context: AbilityContext) => boolean;
  battleKoImmune?: (
    context: AbilityContext,
    attacker: BattleKoAttacker,
  ) => boolean;
  winsOnOpponentBlock?: (context: AbilityContext) => boolean;
  onPlayNegated?: (context: AbilityContext) => boolean;
  attackBlocked?: (context: AbilityContext) => boolean;
  blocksRefresh?: (context: AbilityContext) => boolean;
  handPlayDiscount?: (context: AbilityContext) => number;
  effectPlayFromHandBarred?: (context: AbilityContext) => boolean;
  restImmune?: (context: AbilityContext) => boolean;
}

export const opponentOf = (playerId: PlayerId): PlayerId =>
  playerId === "p1" ? "p2" : "p1";

// Lives here (not queries.ts) to avoid an import cycle; cost layers must never query card costs or staticCostDelta will recurse.
export function costOf(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): number {
  const printed = db.require(card.cardNumber).cost ?? 0;
  const temporary = ((card as BoardCard).costModifiers ?? [])
    .filter((modifier) => modifier.expiresAtTurn >= state.turn)
    .reduce((total, modifier) => total + modifier.amount, 0);
  // Bandai Basic Rules Q&A: a cost below 0 is treated as 0, so a "cost of 0" filter matches a card pushed negative.
  return Math.max(
    0,
    printed + temporary + staticCostDelta(state, playerId, card, db),
  );
}

export const trashEventCount = (
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): number =>
  state.players[playerId].trash.filter(
    (card) => db.require(card.cardNumber).category === "event",
  ).length;

export function effectsNegated(state: GameState, instanceId: string): boolean {
  if (
    (state.negatedEffects ?? []).some(
      (entry) =>
        entry.instanceId === instanceId && entry.expiresAtTurn >= state.turn,
    )
  ) {
    return true;
  }
  return continuouslyNegated(state, instanceId);
}

function continuouslyNegated(state: GameState, instanceId: string): boolean {
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    const roger = player.board.some((card) => card.cardNumber === "OP13-064");
    if (!roger) continue;
    // OP13-064's {Roger Pirates} exclusion qualifies Characters only; the Leader is negated regardless of its type.
    if (instanceId === `${playerId}-leader`) return true;
    const own = player.board.find((card) => card.instanceId === instanceId);
    if (own) {
      return !hasCardTypeIncluding(own.cardNumber, "Roger Pirates");
    }
  }
  return false;
}

export function leaderEffectsNegated(
  state: GameState,
  playerId: PlayerId,
): boolean {
  return effectsNegated(state, `${playerId}-leader`);
}

export function negateEffects(
  state: GameState,
  instanceId: string,
  expiresAtTurn: number,
): void {
  if (effectsNegated(state, instanceId)) return;
  state.negatedEffects = [
    ...(state.negatedEffects ?? []),
    { instanceId, expiresAtTurn },
  ];
}

// Delete negatedEffects when empty (rather than keeping []) so state hashing matches a game where negation never occurred.
export function clearExpiredNegations(state: GameState): void {
  if (!state.negatedEffects) return;
  const live = state.negatedEffects.filter(
    (entry) => entry.expiresAtTurn > state.turn,
  );
  if (live.length === 0) delete state.negatedEffects;
  else state.negatedEffects = live;
}

export interface RemovalImmunity {
  cardNumber: string;
  from: "opponent" | "any";
  koOnly?: true;
  protects?: (definition: CardDefinition) => boolean;
  when?: (state: GameState, ownerId: PlayerId, card: CardInstance) => boolean;
  readsDon?: readonly DonCountRead[];
  bySource?: (source: CardDefinition) => boolean;
}

type DonCountRead = "own-ceiling" | "opponent";

let REMOVAL_IMMUNITIES: readonly RemovalImmunity[] = [];

export let STATIC_OWN_DON_CEILING_CARDS: ReadonlySet<string> = new Set();

export let STATIC_OPPONENT_DON_READERS: ReadonlySet<string> = new Set();

function collectDonReaders(): void {
  const own = new Set<string>();
  const opponent = new Set<string>();
  for (const row of [...STATIC_ABILITIES, ...REMOVAL_IMMUNITIES]) {
    for (const read of row.readsDon ?? []) {
      (read === "own-ceiling" ? own : opponent).add(row.cardNumber);
    }
  }
  STATIC_OWN_DON_CEILING_CARDS = own;
  STATIC_OPPONENT_DON_READERS = opponent;
}

export function registerRemovalImmunities(
  immunities: readonly RemovalImmunity[],
): void {
  REMOVAL_IMMUNITIES = immunities;
  collectDonReaders();
}

function immunityHolds(
  immunity: RemovalImmunity,
  state: GameState,
  ownerId: PlayerId,
  card: CardInstance,
  removalKind: "ko" | "off-field",
  source: CardDefinition | undefined,
): boolean {
  return (
    (immunity.koOnly !== true || removalKind === "ko") &&
    (immunity.bySource === undefined ||
      (source !== undefined && immunity.bySource(source))) &&
    (immunity.when?.(state, ownerId, card) ?? true)
  );
}

export function isRestImmune(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): boolean {
  const own = bySelf.get(card.cardNumber);
  if (!own || effectsNegated(state, card.instanceId)) return false;
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return own.some((ability) => ability.restImmune?.(context) === true);
}

export function characterEffectsSwitchedOff(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
): boolean {
  if (effectsNegated(state, card.instanceId)) return true;
  return (
    card.cardNumber === "OP14-056" &&
    state.handTrashedByEffectOnTurn?.[playerId] === state.turn
  );
}

export function isRemovalImmune(
  state: GameState,
  ownerId: PlayerId,
  card: CardInstance,
  sourcePlayerId: PlayerId,
  sourceCardNumber?: string,
  db: CardDatabase = cards,
  removalKind: "ko" | "off-field" = "ko",
  sourceInstanceId?: string,
): boolean {
  const source =
    sourceCardNumber === undefined ? undefined : db.get(sourceCardNumber);
  if (
    sourcePlayerId !== ownerId &&
    state.players[sourcePlayerId].leaderCardNumber === "OP14-079" &&
    !leaderEffectsNegated(state, sourcePlayerId)
  ) {
    return true;
  }
  // Checked before the own-source guard because "any" immunities (e.g. Denjiro) block the controller's own effects too.
  if (
    !effectsNegated(state, card.instanceId) &&
    REMOVAL_IMMUNITIES.some(
      (immunity) =>
        immunity.from === "any" &&
        immunity.protects === undefined &&
        immunity.cardNumber === card.cardNumber &&
        immunityHolds(immunity, state, ownerId, card, removalKind, source),
    )
  ) {
    return true;
  }
  // Checked before own-source and effectsNegated guards: Sabo's protection blocks own effects and isn't the target's own text.
  if (
    removalKind === "ko" &&
    "koImmuneToEffectsUntilTurn" in card &&
    ((card as BoardCard).koImmuneToEffectsUntilTurn ?? -1) >= state.turn
  ) {
    return true;
  }
  if (sourcePlayerId === ownerId) return false;
  // Checked before effectsNegated: Trebol's protection isn't the target's own text, so negating the target doesn't strip it.
  if (
    removalKind === "ko" &&
    "koImmuneToOpponentEffectsUntilTurn" in card &&
    ((card as BoardCard).koImmuneToOpponentEffectsUntilTurn ?? -1) >= state.turn
  ) {
    return true;
  }
  // Checked before effectsNegated: a teammate's aura isn't the target's own text, so negating the target doesn't strip it.
  if (
    REMOVAL_IMMUNITIES.some(
      (aura) =>
        aura.protects?.(db.require(card.cardNumber)) === true &&
        state.players[ownerId].board.some(
          (candidate) =>
            candidate.cardNumber === aura.cardNumber &&
            !effectsNegated(state, candidate.instanceId) &&
            immunityHolds(aura, state, ownerId, candidate, removalKind, source),
        ),
    )
  ) {
    return true;
  }
  if (effectsNegated(state, card.instanceId)) return false;
  if (card.cardNumber === "OP14-003" && sourceCardNumber !== undefined) {
    const source = db.get(sourceCardNumber);
    const sourceOnBoard =
      sourceInstanceId === undefined
        ? undefined
        : state.players[sourcePlayerId].board.find(
            (candidate) => candidate.instanceId === sourceInstanceId,
          );
    const sourceBasePower = sourceOnBoard
      ? cardBasePower(state, sourcePlayerId, sourceOnBoard, db)
      : source?.power;
    if (
      source?.category === "character" &&
      (sourceBasePower ?? Number.POSITIVE_INFINITY) <= 5000
    ) {
      return true;
    }
  }
  return REMOVAL_IMMUNITIES.some(
    (immunity) =>
      immunity.from === "opponent" &&
      immunity.protects === undefined &&
      immunity.cardNumber === card.cardNumber &&
      immunityHolds(immunity, state, ownerId, card, removalKind, source),
  );
}

export let STATIC_ABILITIES: readonly StaticAbility[] = [];

const bySelf = new Map<string, StaticAbility[]>();
const aurasBySource = new Map<
  string,
  { ability: StaticAbility; position: number }[]
>();
const selfKeywordConditionals = new Set<string>();

export function registerStaticAbilities(
  abilities: readonly StaticAbility[],
): void {
  STATIC_ABILITIES = abilities;
  collectDonReaders();
  bySelf.clear();
  aurasBySource.clear();
  selfKeywordConditionals.clear();
  for (const [position, ability] of abilities.entries()) {
    if (ability.scope !== "self") {
      const list = aurasBySource.get(ability.cardNumber) ?? [];
      list.push({ ability, position });
      aurasBySource.set(ability.cardNumber, list);
    } else {
      const list = bySelf.get(ability.cardNumber) ?? [];
      list.push(ability);
      bySelf.set(ability.cardNumber, list);
      if (ability.keyword) {
        selfKeywordConditionals.add(
          `${ability.cardNumber}\u0000${ability.keyword.keyword}`,
        );
      }
    }
  }
}

export function conditionalSelfKeywords(
  cardNumber: string,
): readonly Keyword[] {
  return (bySelf.get(cardNumber) ?? [])
    .map((ability) => ability.keyword?.keyword)
    .filter((keyword): keyword is Keyword => keyword !== undefined);
}

function auraReaches(aura: StaticAbility, context: AbilityContext): boolean {
  const { state, playerId } = context;
  switch (aura.scope) {
    // Leader auras still apply to negated Characters; only negating the Leader stops them.
    case "controller-aura":
      return (
        state.players[playerId].leaderCardNumber === aura.cardNumber &&
        !leaderEffectsNegated(state, playerId)
      );
    case "opponent-aura": {
      const auraPlayerId = opponentOf(playerId);
      return (
        state.players[auraPlayerId].leaderCardNumber === aura.cardNumber &&
        !leaderEffectsNegated(state, auraPlayerId)
      );
    }
    case "stage-aura":
    case "opponent-stage-aura": {
      const stage =
        state.players[
          aura.scope === "opponent-stage-aura" ? opponentOf(playerId) : playerId
        ].stage;
      return (
        stage?.cardNumber === aura.cardNumber &&
        !effectsNegated(state, stage.instanceId)
      );
    }
    case "board-aura":
    case "opponent-board-aura":
      return boardAuraCopies(aura, context) > 0;
    case "self":
      return false;
  }
}

function boardAuraCopies(aura: StaticAbility, context: AbilityContext): number {
  const { state, playerId } = context;
  const board =
    state.players[
      aura.scope === "opponent-board-aura" ? opponentOf(playerId) : playerId
    ].board;
  return board.filter(
    (card) =>
      card.cardNumber === aura.cardNumber &&
      !effectsNegated(state, card.instanceId) &&
      (aura.sourceActive?.(state, card) ?? true),
  ).length;
}

function abilitiesFor(context: AbilityContext): StaticAbility[] {
  const own = bySelf.get(context.card.cardNumber);
  const abilities: StaticAbility[] =
    own && !effectsNegated(context.state, context.card.instanceId)
      ? [...own]
      : [];
  const candidates = presentAuras(context.state);
  if (candidates.length === 0) return abilities;
  const reaching = candidates.filter(({ ability }) =>
    auraReaches(ability, context),
  );
  if (reaching.length > 1)
    reaching.sort((left, right) => left.position - right.position);
  for (const { ability } of reaching) {
    const copies =
      ability.scope === "board-aura" || ability.scope === "opponent-board-aura"
        ? boardAuraCopies(ability, context)
        : 1;
    for (let copy = 0; copy < copies; copy += 1) abilities.push(ability);
  }
  return abilities;
}

function presentAuras(
  state: GameState,
): { ability: StaticAbility; position: number }[] {
  const found: { ability: StaticAbility; position: number }[] = [];
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    collectAuras(found, player.leaderCardNumber);
    if (player.stage) collectAuras(found, player.stage.cardNumber);
    for (const card of player.board) collectAuras(found, card.cardNumber);
  }
  return found;
}

function collectAuras(
  found: { ability: StaticAbility; position: number }[],
  cardNumber: string,
): void {
  const list = aurasBySource.get(cardNumber);
  if (!list) return;
  for (const entry of list) if (!found.includes(entry)) found.push(entry);
}

// Omits temporary costModifiers and auras to prevent infinite recursion when called from an aura predicate.
export function baseEffectiveCost(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): number {
  const printed = db.require(card.cardNumber).cost ?? 0;
  if (effectsNegated(state, card.instanceId)) return printed;
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return (bySelf.get(card.cardNumber) ?? []).reduce(
    (total, ability) =>
      total +
      (selfCostReads(ability, context) ? (ability.cost?.(context) ?? 0) : 0),
    printed,
  );
}

// Bandai P-032 Q&A: cost auras apply only on the field ("board"), never to Character cards in hand or trash.
function selfCostReads(
  ability: StaticAbility,
  context: AbilityContext,
): boolean {
  if (ability.cost === undefined) return true;
  const player = context.state.players[context.playerId];
  const id = context.card.instanceId;
  if (ability.scope === "self" && ability.costZone === "hand")
    return player.hand.some((card) => card.instanceId === id);
  return (
    player.board.some((card) => card.instanceId === id) ||
    player.stage?.instanceId === id
  );
}

function staticCostDelta(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): number {
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return abilitiesFor(context).reduce(
    (total, ability) =>
      total +
      (selfCostReads(ability, context) ? (ability.cost?.(context) ?? 0) : 0),
    0,
  );
}

// Filters admitted abilities to avoid self-recursion when a cost layer's condition queries other cost layers (e.g. OP10-042).
export function staticCostDeltaWhere(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase,
  include: (ability: StaticAbility) => boolean,
): number {
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return abilitiesFor(context).reduce(
    (total, ability) =>
      total +
      (include(ability) && selfCostReads(ability, context)
        ? (ability.cost?.(context) ?? 0)
        : 0),
    0,
  );
}

interface StaticPowerContribution {
  cardNumber: string;
  amount: number;
}

// Rule 4-9-2-1: when baseIsSet is true (stored setter), set-base only raises power (highest wins); otherwise it replaces printed power.
export function staticPowerContributions(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  isLeader: boolean,
  printed: number,
  db: CardDatabase = cards,
  baseIsSet = false,
): StaticPowerContribution[] {
  const context: AbilityContext = { state, playerId, card, isLeader, db };
  const abilities = abilitiesFor(context);
  const contributions: StaticPowerContribution[] = [];
  const setBase = highestStaticSetBase(abilities, context);
  if (setBase && (!baseIsSet || setBase.value > printed)) {
    if (setBase.value !== printed) {
      contributions.push({
        cardNumber: setBase.cardNumber,
        amount: setBase.value - printed,
      });
    }
  }
  for (const ability of abilities) {
    if (ability.power?.kind !== "add") continue;
    const amount = ability.power.value(context);
    if (amount !== 0)
      contributions.push({ cardNumber: ability.cardNumber, amount });
  }
  return contributions;
}

function highestStaticSetBase(
  abilities: readonly StaticAbility[],
  context: AbilityContext,
): { cardNumber: string; value: number } | undefined {
  let highest: { cardNumber: string; value: number } | undefined;
  for (const ability of abilities) {
    if (ability.power?.kind !== "set-base") continue;
    const value = ability.power.value(context);
    if (value === undefined) continue;
    if (!highest || value > highest.value)
      highest = { cardNumber: ability.cardNumber, value };
  }
  return highest;
}

export function boardCardPower(
  state: GameState,
  playerId: PlayerId,
  card: BoardCard,
  includeAttachedDon = true,
  db: CardDatabase = cards,
): number {
  const override = storedBasePower(card.basePowerOverrides, state.turn);
  const printed = override ?? db.require(card.cardNumber).power ?? 0;
  const modifiers = (card.powerModifiers ?? [])
    .filter((modifier) => modifier.expiresAtTurn >= state.turn)
    .reduce((total, modifier) => total + modifier.amount, 0);
  return (
    staticPower(
      state,
      playerId,
      card,
      false,
      printed,
      db,
      override !== undefined,
    ) +
    modifiers +
    (includeAttachedDon ? (card.attachedDon?.length ?? 0) * 1000 : 0)
  );
}

export function cardBasePower(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): number | undefined {
  const player = state.players[playerId];
  if (card.instanceId === `${playerId}-leader`) {
    const override = storedBasePower(player.leaderBasePowers, state.turn);
    const printed = override ?? db.require(player.leaderCardNumber).power ?? 0;
    return staticBasePower(
      state,
      playerId,
      card,
      true,
      printed,
      db,
      override !== undefined,
    );
  }
  const printed = db.require(card.cardNumber).power ?? undefined;
  const onBoard = player.board.find(
    (candidate) => candidate.instanceId === card.instanceId,
  );
  if (!onBoard) return printed;
  const override = storedBasePower(onBoard.basePowerOverrides, state.turn);
  const base = override ?? printed;
  if (base === undefined) return undefined;
  return staticBasePower(
    state,
    playerId,
    onBoard,
    false,
    base,
    db,
    override !== undefined,
  );
}

// Bandai OP14-053 Q&A: K.O. triggers check the base power the Character had on the field, not its printed power in trash.
export function departedCardBasePower(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): number | undefined {
  const printed = db.require(card.cardNumber).power ?? undefined;
  const override =
    "basePowerOverrides" in card
      ? storedBasePower((card as BoardCard).basePowerOverrides, state.turn)
      : undefined;
  const base = override ?? printed;
  if (base === undefined) return undefined;
  return staticBasePower(
    state,
    playerId,
    card,
    false,
    base,
    db,
    override !== undefined,
  );
}

function staticBasePower(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  isLeader: boolean,
  printed: number,
  db: CardDatabase,
  baseIsSet: boolean,
): number {
  const context: AbilityContext = { state, playerId, card, isLeader, db };
  const setBase = highestStaticSetBase(abilitiesFor(context), context);
  if (!setBase) return printed;
  return baseIsSet ? Math.max(printed, setBase.value) : setBase.value;
}

export function staticPower(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  isLeader: boolean,
  printed: number,
  db: CardDatabase = cards,
  baseIsSet = false,
): number {
  return staticPowerContributions(
    state,
    playerId,
    card,
    isLeader,
    printed,
    db,
    baseIsSet,
  ).reduce((total, contribution) => total + contribution.amount, printed);
}

// OP-17 Q&A: OP16-118 is a replacement (not +3000 with OP17-063), and OP17-118 "only have" requires >=1 matching Character on board.
export function handCounterPower(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = cards,
): number {
  const definition = db.require(cardNumber);
  const aura = leaderHandCounterBonus(state, playerId, definition.category);
  if (definition.category !== "character") return aura;
  return aura + characterHandCounterPower(state, playerId, cardNumber, db);
}

function leaderHandCounterBonus(
  state: GameState,
  playerId: PlayerId,
  category: string,
): number {
  const leader = state.players[playerId].leaderCardNumber;
  let bonus = 0;
  for (const { ability } of aurasBySource.get(leader) ?? []) {
    if (
      ability.scope === "controller-aura" &&
      ability.handCounter?.category === category &&
      !leaderEffectsNegated(state, playerId)
    ) {
      bonus += ability.handCounter.amount;
    }
  }
  return bonus;
}

function characterHandCounterPower(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase,
): number {
  const definition = db.require(cardNumber);
  const board = state.players[playerId].board;
  if (
    (definition.power ?? 0) >= 8000 &&
    board.some(
      (card) =>
        card.cardNumber === "OP16-118" &&
        !effectsNegated(state, card.instanceId),
    )
  ) {
    return 2000 - (definition.counter ?? 0);
  }
  if ((definition.counter ?? 0) > 0) return 0;
  let bonus = 0;
  if (
    board.some(
      (card) =>
        card.cardNumber === "OP17-063" &&
        !effectsNegated(state, card.instanceId),
    )
  ) {
    bonus += 1000;
  }
  if (cardNumber === "OP17-118") {
    const characters = board.filter(
      (card) => db.require(card.cardNumber).category === "character",
    );
    if (
      characters.length > 0 &&
      characters.every(
        (card) => (db.require(card.cardNumber).counter ?? 0) === 0,
      )
    ) {
      bonus += 2000;
    }
  }
  return bonus;
}

export function attacksActiveCharacters(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): boolean {
  if (effectsNegated(state, card.instanceId)) return false;
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return abilitiesFor(context).some((ability) =>
    ability.attacksActive?.(context),
  );
}

export function attackBannedByOwnText(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): boolean {
  if (effectsNegated(state, card.instanceId)) return false;
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return abilitiesFor(context).some((ability) =>
    ability.attackBlocked?.(context),
  );
}

function leaderContext(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): AbilityContext {
  return {
    state,
    playerId,
    card: {
      instanceId: `${playerId}-leader`,
      cardNumber: state.players[playerId].leaderCardNumber,
    },
    isLeader: true,
    db,
  };
}

interface BattleKoAttacker {
  isLeader: boolean;
  cardNumber: string;
  attributes: readonly string[];
}

export function survivesBattleKo(
  state: GameState,
  ownerId: PlayerId,
  card: CardInstance,
  attacker: BattleKoAttacker,
  db: CardDatabase = cards,
): boolean {
  if (
    "battleKoImmuneUntilTurn" in card &&
    ((card as BoardCard).battleKoImmuneUntilTurn ?? -1) >= state.turn
  ) {
    return true;
  }
  const context: AbilityContext = {
    state,
    playerId: ownerId,
    card,
    isLeader: false,
    db,
  };
  return abilitiesFor(context).some((ability) =>
    ability.battleKoImmune?.(context, attacker),
  );
}

export function winsOnOpponentBlock(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = cards,
): boolean {
  return state.players[playerId].board.some((card) => {
    const context: AbilityContext = {
      state,
      playerId,
      card,
      isLeader: false,
      db,
    };
    return abilitiesFor(context).some((ability) =>
      ability.winsOnOpponentBlock?.(context),
    );
  });
}

export function trashPlayGrantsRush(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = cards,
): boolean {
  const context = leaderContext(state, playerId, db);
  return abilitiesFor(context).some((ability) =>
    ability.trashPlayRush?.(context, cardNumber),
  );
}

export function refreshBlocked(
  state: GameState,
  playerId: PlayerId,
  card: BoardCard,
  db: CardDatabase = cards,
): boolean {
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader: false,
    db,
  };
  return abilitiesFor(context).some((ability) =>
    ability.blocksRefresh?.(context),
  );
}

export function staticHandPlayDiscount(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = cards,
): number {
  const context: AbilityContext = {
    state,
    playerId,
    card: { instanceId: `${playerId}-hand-price`, cardNumber },
    isLeader: false,
    db,
  };
  return abilitiesFor(context).reduce(
    (total, ability) => total + (ability.handPlayDiscount?.(context) ?? 0),
    0,
  );
}

export function staticHandCostDelta(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = cards,
): number {
  const context: AbilityContext = {
    state,
    playerId,
    card: { instanceId: `${playerId}-hand-price`, cardNumber },
    isLeader: false,
    db,
  };
  return (bySelf.get(cardNumber) ?? []).reduce(
    (total, ability) =>
      ability.costZone === "hand"
        ? total + (ability.cost?.(context) ?? 0)
        : total,
    0,
  );
}

export function effectPlayBarred(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = cards,
): boolean {
  const context: AbilityContext = {
    state,
    playerId,
    card: { instanceId: `${playerId}-hand-play`, cardNumber },
    isLeader: false,
    db,
  };
  return abilitiesFor(context).some((ability) =>
    ability.effectPlayFromHandBarred?.(context),
  );
}

export function charactersArriveRested(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = cards,
): boolean {
  const context = leaderContext(state, playerId, db);
  return abilitiesFor(context).some((ability) =>
    ability.charactersPlayRested?.(context),
  );
}

export function faceUpLifeBanksToDeck(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = cards,
): boolean {
  const context = leaderContext(state, playerId, db);
  return abilitiesFor(context).some((ability) =>
    ability.faceUpLifeGoesToDeckBottom?.(context),
  );
}

export function donPhaseGivesLeaderDon(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = cards,
): boolean {
  const context = leaderContext(state, playerId, db);
  return abilitiesFor(context).some((ability) =>
    ability.donPhaseDonToLeader?.(context),
  );
}

export function onPlayEffectsNegated(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = cards,
): boolean {
  if ((state.players[playerId].onPlayNegatedUntilTurn ?? -1) >= state.turn) {
    return true;
  }
  const context = leaderContext(state, playerId, db);
  return abilitiesFor(context).some((ability) =>
    ability.onPlayNegated?.(context),
  );
}

export function hasStaticKeyword(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  keyword: Keyword,
  db: CardDatabase = cards,
  isLeader = false,
): boolean {
  // Negation strips the card's printed keywords, not keywords granted by another card's aura or turn-scoped flags.
  const negated = effectsNegated(state, card.instanceId);
  const context: AbilityContext = {
    state,
    playerId,
    card,
    isLeader,
    db,
  };
  // Self conditionals override printed keywords; auras from other cards only add so an out-of-range aura cannot strip a printed keyword.
  const ownConditional = selfKeywordConditionals.has(
    `${card.cardNumber}\u0000${keyword}`,
  );
  const abilities = abilitiesFor(context);
  const own = negated
    ? false
    : ownConditional
      ? abilities.some(
          (ability) =>
            ability.scope === "self" &&
            ability.keyword?.keyword === keyword &&
            ability.keyword.when(context),
        )
      : context.db.facts(card.cardNumber).keywords.includes(keyword);
  if (own) return true;
  return abilities.some(
    (ability) =>
      ability.scope !== "self" &&
      ability.keyword?.keyword === keyword &&
      ability.keyword.when(context),
  );
}
