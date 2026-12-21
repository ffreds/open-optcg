import {
  cardAttributes,
  type CardDatabase,
  cardNames,
  cards as defaultCardDatabase,
  hasCardName,
  hasCardType,
  hasCardTypeIncluding,
} from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import type {
  BasePowerSetter,
  BoardCard,
  CardInstance,
  GameState,
} from "./model.js";
import { storedBasePower, withBasePowerSetter } from "./base-power.js";
import {
  canBeTargeted,
  currentPower,
  donPowerApplies,
  effectiveCost,
  isRested,
} from "./queries.js";
import {
  boardCardPower,
  cardBasePower,
  hasStaticKeyword,
  isRestImmune,
  type Keyword,
} from "./static-abilities.js";
import { DON_CARD_NUMBER, fieldDonCount } from "./don.js";
import {
  battleParticipant,
  battleTargetMatches,
  type CardSelector,
  type CardZone,
  leaderBattledCharacterKey,
  type MechanicCondition,
  type MechanicContext,
  type MechanicEffect,
  type MechanicExecution,
  type MechanicProgram,
  type PlayerRef,
} from "./mechanic-dsl.js";
import { effectSelectsNothing, whenRestedCards } from "./program-analysis.js";
import {
  findCardZone,
  findInstanceCardNumber,
  REMOVABLE_ZONES,
  resolvePlayer,
  SOURCE_BINDING,
  zoneCards,
} from "./mechanics.js";
import { opponentOf } from "./board.js";

export function boardCardAttributes(
  state: GameState,
  card: BoardCard,
  db: CardDatabase = defaultCardDatabase,
): readonly string[] {
  const granted =
    (card.grantedAttributes?.expiresAtTurn ?? -1) >= state.turn
      ? (card.grantedAttributes?.attributes ?? [])
      : [];
  return [...cardAttributes(db.require(card.cardNumber)), ...granted];
}

function rememberedTargetOf(
  state: GameState,
  context: MechanicContext,
): string | undefined {
  const source = state.players[context.sourcePlayerId].board.find(
    (card) => card.instanceId === context.source.instanceId,
  );
  const noted = source?.rememberedTarget;
  return noted && noted.turn === state.turn ? noted.instanceId : undefined;
}

export function givenDonOfBinding(
  state: GameState,
  execution: MechanicExecution,
  binding: string,
): number {
  const instanceId = (execution.bindings[binding] ?? [])[0];
  if (instanceId === undefined) return 0;
  for (const playerId of ["p1", "p2"] as const) {
    const card = state.players[playerId].board.find(
      (candidate) => candidate.instanceId === instanceId,
    );
    if (card) return card.attachedDon?.length ?? 0;
  }
  return 0;
}

export function printedCostOfBinding(
  state: GameState,
  execution: MechanicExecution,
  binding: string,
  db: CardDatabase,
): number {
  const instanceId = (execution.bindings[binding] ?? [])[0];
  if (instanceId === undefined) return 0;
  const cardNumber = findInstanceCardNumber(state, instanceId);
  if (cardNumber === undefined) return 0;
  return db.require(cardNumber).cost ?? 0;
}

export function stagePlay(
  state: GameState,
  instanceId: string,
  context: MechanicContext,
  db: CardDatabase,
): boolean {
  const located = findCardZone(state, instanceId);
  if (!located) {
    // Resolving Trigger cards sit outside all zones during execution, so check context.source directly.
    return (
      instanceId === context.source.instanceId &&
      db.get(context.source.cardNumber)?.category === "stage"
    );
  }
  const card = zoneCards(state, located.playerId, located.zone).find(
    (candidate) => candidate.instanceId === instanceId,
  );
  return card !== undefined && db.require(card.cardNumber).category === "stage";
}

export function eventPlay(
  state: GameState,
  instanceId: string,
  db: CardDatabase,
): boolean {
  const located = findCardZone(state, instanceId);
  if (!located) return false;
  const card = zoneCards(state, located.playerId, located.zone).find(
    (candidate) => candidate.instanceId === instanceId,
  );
  return card !== undefined && db.require(card.cardNumber).category === "event";
}

// Must stay in sync with hasKeyword in engine.ts (duplicated to avoid circular import); Leaders are not handled.
function cardHasKeyword(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  keyword: Keyword,
  db: CardDatabase,
): boolean {
  if (!("rested" in card)) return false;
  const board = card as BoardCard;
  if (
    keyword === "Blocker" &&
    (board.blockerDisabledUntilTurn ?? -1) >= state.turn
  ) {
    return false;
  }
  const granted =
    keyword === "Blocker"
      ? (board.blockerUntilTurn ?? -1) >= state.turn
      : keyword === "Rush"
        ? (board.rushUntilTurn ?? -1) >= state.turn
        : keyword === "Rush: Character"
          ? (board.rushCharacterUntilTurn ?? -1) >= state.turn
          : keyword === "Unblockable"
            ? (board.unblockableUntilTurn ?? -1) >= state.turn
            : (board.doubleAttackUntilTurn ?? -1) >= state.turn;
  return granted || hasStaticKeyword(state, playerId, board, keyword, db);
}

function boundCardNumber(
  state: GameState,
  instanceId: string,
): string | undefined {
  for (const playerId of ["p1", "p2"] as const) {
    for (const zone of REMOVABLE_ZONES) {
      const found = zoneCards(state, playerId, zone).find(
        (card) => card.instanceId === instanceId,
      );
      if (found) return found.cardNumber;
    }
  }
  return undefined;
}

export function selectCards(
  state: GameState,
  context: MechanicContext,
  selector: CardSelector,
  bindings: Record<string, string[]>,
  db: CardDatabase = defaultCardDatabase,
): CardInstance[] {
  if (selector.player === "either") {
    const unlimited = { ...selector };
    delete unlimited.limit;
    const both = [
      ...selectCards(
        state,
        context,
        { ...unlimited, player: "self" },
        bindings,
        db,
      ),
      ...selectCards(
        state,
        context,
        { ...unlimited, player: "opponent" },
        bindings,
        db,
      ),
    ];
    return selector.limit === undefined ? both : both.slice(0, selector.limit);
  }
  const playerId = resolvePlayer(context, selector.player);
  const zones: readonly CardZone[] =
    typeof selector.zone === "string" ? [selector.zone] : selector.zone;
  const zoneOf = new Map<string, CardZone>();
  let cards = zones.flatMap((zone) =>
    zoneCards(state, playerId, zone).map((card) => {
      zoneOf.set(card.instanceId, zone);
      return card;
    }),
  );
  // Resolving [Trigger] cards are parked in trash early; exclude source until resolution finishes (Bandai OP15-079 Q&A 2).
  if (context.viaTrigger && zones.includes("trash")) {
    cards = cards.filter(
      (card) => card.instanceId !== context.source.instanceId,
    );
  }
  if (selector.includeLeader) {
    cards = [
      {
        instanceId: `${playerId}-leader`,
        cardNumber: state.players[playerId].leaderCardNumber,
      },
      ...cards,
    ];
  }
  if (selector.binding !== undefined) {
    // Must run before position filter so "top/bottom of bound cards" indexes the bound subset, not the whole zone.
    const bound = new Set(bindings[selector.binding] ?? []);
    cards = cards.filter((card) => bound.has(card.instanceId));
  }
  if (selector.excludeBinding !== undefined) {
    const chosen = new Set(bindings[selector.excludeBinding] ?? []);
    cards = cards.filter((card) => !chosen.has(card.instanceId));
  }
  if (selector.position === "top")
    cards = cards.slice(0, selector.positionCount ?? 1);
  if (selector.position === "bottom")
    cards = cards.slice(-(selector.positionCount ?? 1));
  if (selector.position === "edge" && cards.length > 1) {
    cards = [cards[0]!, cards.at(-1)!];
  }
  const matches = cards.filter((card) => {
    const definition = db.require(card.cardNumber);
    const attributes =
      "rested" in card
        ? boardCardAttributes(state, card as BoardCard, db)
        : cardAttributes(definition);
    return (
      canBeTargeted(
        state,
        playerId,
        card,
        {
          ...(selector.category === undefined
            ? {}
            : { category: selector.category }),
          ...(selector.type === undefined ? {} : { type: selector.type }),
          ...(selector.maxCost === undefined
            ? {}
            : { maxCost: selector.maxCost }),
          ...(selector.minCost === undefined
            ? {}
            : { minCost: selector.minCost }),
          ...(selector.maxPower === undefined
            ? {}
            : { maxPower: selector.maxPower }),
          ...(selector.minPower === undefined
            ? {}
            : { minPower: selector.minPower }),
          ...(selector.maxCurrentPower === undefined
            ? {}
            : { maxCurrentPower: selector.maxCurrentPower }),
          ...(selector.minCurrentPower === undefined
            ? {}
            : { minCurrentPower: selector.minCurrentPower }),
          ...(selector.rested === undefined ? {} : { rested: selector.rested }),
          ...(selector.faceUp === undefined ? {} : { faceUp: selector.faceUp }),
          ...(selector.excludeSource
            ? { excludeInstanceId: context.source.instanceId }
            : {}),
        },
        db,
      ) &&
      (selector.typeIncluding === undefined ||
        hasCardTypeIncluding(card.cardNumber, selector.typeIncluding)) &&
      (selector.minBaseCost === undefined ||
        (definition.cost ?? 0) >= selector.minBaseCost) &&
      (selector.maxBaseCost === undefined ||
        (definition.cost ?? 0) <= selector.maxBaseCost) &&
      (selector.hasTrigger === undefined ||
        definition.rules.hasTrigger === selector.hasTrigger) &&
      (selector.noBaseEffect === undefined ||
        !(definition.rules.hasPrintedEffect || definition.rules.hasTrigger) ===
          selector.noBaseEffect) &&
      (selector.lacksClause === undefined ||
        !definition.rules.clauses.includes(selector.lacksClause)) &&
      (selector.hasClause === undefined ||
        definition.rules.clauses.includes(selector.hasClause)) &&
      (selector.excludeName === undefined ||
        definition.name !== selector.excludeName) &&
      (selector.differentColorFromBinding === undefined ||
        (bindings[selector.differentColorFromBinding] ?? []).every(
          (instanceId) => {
            const named = boundCardNumber(state, instanceId);
            if (named === undefined) return true;
            const theirs = new Set(db.require(named).colors ?? []);
            return !(definition.colors ?? []).some((color) =>
              theirs.has(color),
            );
          },
        )) &&
      (selector.sameNameAsBinding === undefined ||
        (bindings[selector.sameNameAsBinding] ?? []).some((instanceId) => {
          const named = boundCardNumber(state, instanceId);
          return (
            named !== undefined &&
            cardNames(named).some((name) => hasCardName(card.cardNumber, name))
          );
        })) &&
      (selector.name === undefined ||
        hasCardName(card.cardNumber, selector.name)) &&
      (selector.anyOf === undefined ||
        selector.anyOf.some(
          (clause) =>
            (clause.zone === undefined ||
              zoneOf.get(card.instanceId) === clause.zone) &&
            (clause.name === undefined ||
              hasCardName(card.cardNumber, clause.name)) &&
            (clause.type === undefined ||
              hasCardType(card.cardNumber, clause.type)) &&
            (clause.typeIncluding === undefined ||
              hasCardTypeIncluding(card.cardNumber, clause.typeIncluding)) &&
            (clause.category === undefined ||
              definition.category === clause.category) &&
            (clause.color === undefined ||
              definition.colors?.includes(clause.color) === true) &&
            (clause.attribute === undefined ||
              attributes.includes(clause.attribute)) &&
            (clause.hasTrigger === undefined ||
              definition.rules.hasTrigger === clause.hasTrigger) &&
            (clause.maxPower === undefined ||
              (cardBasePower(state, playerId, card, db) ?? 0) <=
                clause.maxPower) &&
            (clause.minCost === undefined ||
              effectiveCost(state, playerId, card, db) >= clause.minCost),
        )) &&
      (selector.canRest !== true ||
        (("cannotRestUntilTurn" in card
          ? ((card as BoardCard).cannotRestUntilTurn ?? -1)
          : -1) < state.turn &&
          !isRested(state, card) &&
          !(
            selector.player === "opponent" &&
            isRestImmune(state, playerId, card, db)
          ))) &&
      (selector.keyword === undefined ||
        cardHasKeyword(state, playerId, card, selector.keyword, db)) &&
      (selector.excludeAttackTarget !== true ||
        card.instanceId !== state.activeAttack?.targetInstanceId) &&
      (selector.color === undefined ||
        definition.colors?.includes(selector.color) === true) &&
      (selector.attribute === undefined ||
        attributes.includes(selector.attribute)) &&
      (selector.minGivenDon === undefined ||
        (card.instanceId === `${playerId}-leader`
          ? state.players[playerId].leaderAttachedDon.length
          : "attachedDon" in card
            ? ((card as BoardCard).attachedDon?.length ?? 0)
            : 0) >= selector.minGivenDon) &&
      (selector.maxCostFromZoneCount === undefined ||
        effectiveCost(state, playerId, card, db) <=
          (
            (selector.maxCostFromZoneCount.player === "either"
              ? ["self", "opponent"]
              : [selector.maxCostFromZoneCount.player]) as readonly PlayerRef[]
          ).reduce(
            (total, side) =>
              total +
              zoneCards(
                state,
                resolvePlayer(context, side),
                selector.maxCostFromZoneCount!.zone,
              ).length,
            0,
          )) &&
      (selector.maxCostFromFieldDon === undefined ||
        effectiveCost(state, playerId, card, db) <=
          fieldDonCount(
            state,
            resolvePlayer(context, selector.maxCostFromFieldDon),
          )) &&
      (selector.remembered !== true ||
        card.instanceId === rememberedTargetOf(state, context)) &&
      (selector.costEqualsGivenDon !== true ||
        effectiveCost(state, playerId, card, db) ===
          ("attachedDon" in card
            ? ((card as BoardCard).attachedDon?.length ?? 0)
            : 0))
    );
  });
  if (selector.includeActiveDon === true) {
    const excluded = new Set(
      selector.excludeBinding === undefined
        ? []
        : (bindings[selector.excludeBinding] ?? []),
    );
    matches.push(
      ...state.players[playerId].activeDon
        .filter((instanceId) => !excluded.has(instanceId))
        .map((instanceId) => ({ instanceId, cardNumber: DON_CARD_NUMBER })),
    );
  }
  return selector.limit === undefined
    ? matches
    : matches.slice(0, selector.limit);
}

export function baseCardPower(
  state: GameState,
  instanceId: string,
  db: CardDatabase,
): number | undefined {
  const leaderPlayerId = (["p1", "p2"] as const).find(
    (playerId) => instanceId === `${playerId}-leader`,
  );
  if (leaderPlayerId) {
    const player = state.players[leaderPlayerId];
    return (
      storedBasePower(player.leaderBasePowers, state.turn) ??
      db.require(player.leaderCardNumber).power ??
      0
    );
  }
  for (const playerId of ["p1", "p2"] as const) {
    const card = state.players[playerId].board.find(
      (candidate) => candidate.instanceId === instanceId,
    );
    if (!card) continue;
    return (
      storedBasePower(card.basePowerOverrides, state.turn) ??
      db.require(card.cardNumber).power ??
      0
    );
  }
  return undefined;
}

export function addBasePowerSetter(
  state: GameState,
  instanceId: string,
  setter: BasePowerSetter,
  db: CardDatabase,
): { owner: PlayerId; outrankedBy?: number } | undefined {
  const leaderPlayerId = (["p1", "p2"] as const).find(
    (playerId) => instanceId === `${playerId}-leader`,
  );
  let owner: PlayerId | undefined;
  let written: CardInstance | undefined;
  if (leaderPlayerId) {
    const player = state.players[leaderPlayerId];
    player.leaderBasePowers = withBasePowerSetter(
      player.leaderBasePowers,
      setter,
      state.turn,
    );
    owner = leaderPlayerId;
    written = { instanceId, cardNumber: player.leaderCardNumber };
  } else {
    for (const playerId of ["p1", "p2"] as const) {
      const card = state.players[playerId].board.find(
        (candidate) => candidate.instanceId === instanceId,
      );
      if (!card) continue;
      card.basePowerOverrides = withBasePowerSetter(
        card.basePowerOverrides,
        setter,
        state.turn,
      );
      owner = playerId;
      written = card;
      break;
    }
  }
  if (!owner || !written) return undefined;
  const applied = cardBasePower(state, owner, written, db);
  return applied !== undefined && applied > setter.value
    ? { owner, outrankedBy: applied }
    : { owner };
}

export function setBaseCardPower(
  state: GameState,
  instanceId: string,
  value: number,
  scope: "turn" | "battle",
  db: CardDatabase,
): ReturnType<typeof addBasePowerSetter> {
  return addBasePowerSetter(
    state,
    instanceId,
    {
      value,
      expiresAtTurn: state.turn,
      ...(scope === "battle" ? { battleScoped: true as const } : {}),
    },
    db,
  );
}

export function currentPowerOfBoardCard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  db: CardDatabase,
): number {
  const card = state.players[playerId].board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  return card ? boardCardPower(state, playerId, card, true, db) : 0;
}

export function conditionMatches(
  state: GameState,
  context: MechanicContext,
  condition: MechanicCondition,
  bindings: Record<string, string[]>,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  if (condition.kind === "combined-life") {
    const total = state.players.p1.life.length + state.players.p2.life.length;
    return condition.operator === "lte"
      ? total <= condition.value
      : total >= condition.value;
  }
  if (condition.kind === "life-versus") {
    const playerId = resolvePlayer(context, condition.player);
    const mine = state.players[playerId].life.length;
    const theirs = state.players[playerId === "p1" ? "p2" : "p1"].life.length;
    return condition.operator === "lt"
      ? mine < theirs
      : condition.operator === "gt"
        ? mine > theirs
        : condition.operator === "lte"
          ? mine <= theirs
          : mine >= theirs;
  }
  if (condition.kind === "all-of") {
    return condition.conditions.every((inner) =>
      conditionMatches(state, context, inner, bindings, db),
    );
  }
  if (condition.kind === "hand-count-versus") {
    const playerId = resolvePlayer(context, condition.player);
    const mine = state.players[playerId].hand.length;
    const theirs = state.players[playerId === "p1" ? "p2" : "p1"].hand.length;
    const by = condition.by ?? 1;
    return condition.operator === "lt"
      ? mine + by <= theirs
      : mine >= theirs + by;
  }
  if (condition.kind === "character-count-versus") {
    const playerId = resolvePlayer(context, condition.player);
    const characters = (candidate: PlayerId): number =>
      state.players[candidate].board.filter(
        (card) => db.require(card.cardNumber).category === "character",
      ).length;
    const mine = characters(playerId);
    const theirs = characters(playerId === "p1" ? "p2" : "p1");
    const by = condition.by ?? 1;
    return condition.operator === "lt"
      ? mine + by <= theirs
      : mine >= theirs + by;
  }
  if (condition.kind === "turn-player") {
    return state.turnPlayerId === resolvePlayer(context, condition.player);
  }
  if (condition.kind === "leader-battled-character") {
    const playerId = resolvePlayer(context, condition.player);
    return state.oncePerTurn.includes(
      leaderBattledCharacterKey(state.turn, playerId),
    );
  }
  if (condition.kind === "source-played-this-turn") {
    const playerId = context.sourcePlayerId;
    const card = state.players[playerId].board.find(
      (candidate) => candidate.instanceId === context.source.instanceId,
    );
    return card?.playedTurn === state.turn;
  }
  if (condition.kind === "event-activated-this-turn") {
    const playerId = resolvePlayer(context, condition.player);
    const stamp = state.eventsActivatedOnTurn;
    if (!stamp || stamp.turn !== state.turn) return false;
    return (stamp[playerId] ?? -1) >= condition.minBaseCost;
  }
  if (condition.kind === "character-koed-this-turn") {
    const playerId = resolvePlayer(context, condition.player);
    return state.characterKoedOnTurn?.[playerId] === state.turn;
  }
  if (condition.kind === "source-cost") {
    const playerId = context.sourcePlayerId;
    const card = state.players[playerId].board.find(
      (candidate) => candidate.instanceId === context.source.instanceId,
    );
    if (!card) return false;
    const cost = effectiveCost(state, playerId, card, db);
    return condition.operator === "lte"
      ? cost <= condition.value
      : cost >= condition.value;
  }
  if (condition.kind === "source-attached-don") {
    const playerId = context.sourcePlayerId;
    const card = state.players[playerId].board.find(
      (candidate) => candidate.instanceId === context.source.instanceId,
    );
    // Off-board [On K.O.] sources fall back to their pre-K.O. attachedDon snapshot after DON!! returns to rested.
    const attached =
      context.source.instanceId === `${playerId}-leader`
        ? state.players[playerId].leaderAttachedDon.length
        : (card?.attachedDon?.length ??
          (context.source as BoardCard).attachedDon?.length ??
          0);
    return condition.operator === "lte"
      ? attached <= condition.value
      : attached >= condition.value;
  }
  if (condition.kind === "every-character-matches") {
    const playerId = resolvePlayer(context, condition.player);
    const characters = state.players[playerId].board.filter(
      (card) => db.require(card.cardNumber).category === "character",
    );
    const matching = selectCards(
      state,
      context,
      { ...condition.selector, player: condition.player, zone: "board" },
      bindings,
      db,
    ).map((card) => card.instanceId);
    return (
      characters.length > 0 &&
      characters.every((card) => matching.includes(card.instanceId))
    );
  }
  if (condition.kind === "battle-target") {
    const attack = state.activeAttack;
    if (!attack) return false;
    const target = battleParticipant(state, attack.defenderPlayerId);
    return target !== null && battleTargetMatches(condition.filter, target);
  }
  if (condition.kind === "battle-attacker") {
    const attack = state.activeAttack;
    if (!attack) return false;
    const attacker = battleParticipant(state, attack.attackerPlayerId);
    if (!attacker) return false;
    if (!battleTargetMatches(condition.filter, attacker)) return false;
    if (condition.attribute === undefined) return true;
    const board = state.players[attack.attackerPlayerId].board.find(
      (card) => card.instanceId === attacker.instanceId,
    );
    const attributes = board
      ? boardCardAttributes(state, board, db)
      : cardAttributes(db.require(attacker.cardNumber));
    return attributes.includes(condition.attribute);
  }
  if (condition.kind === "deck-top-cost") {
    const top = state.players[resolvePlayer(context, condition.player)].deck[0];
    if (top === undefined) return false;
    const cost = db.require(top.cardNumber).cost;
    if (cost === null) return false;
    if (condition.operator === "lte") return cost <= condition.value;
    if (condition.operator === "gte") return cost >= condition.value;
    return cost === condition.value;
  }
  if (condition.kind === "selector-cost-total") {
    const sides: readonly PlayerRef[] =
      condition.player === "either" ? ["self", "opponent"] : [condition.player];
    const total = sides.reduce((sum, player) => {
      const playerId = resolvePlayer(context, player);
      return (
        sum +
        selectCards(
          state,
          context,
          { ...condition.selector, player },
          bindings,
          db,
        ).reduce(
          (cost, card) => cost + effectiveCost(state, playerId, card, db),
          0,
        )
      );
    }, 0);
    return condition.operator === "lte"
      ? total <= condition.value
      : total >= condition.value;
  }
  if (condition.kind === "selector-count") {
    const sides: readonly PlayerRef[] =
      condition.player === "either" ? ["self", "opponent"] : [condition.player];
    const matched = sides.flatMap((player) =>
      selectCards(
        state,
        context,
        { ...condition.selector, player },
        bindings,
        db,
      ),
    );
    const total = condition.distinctNames
      ? new Set(matched.map((card) => db.require(card.cardNumber).name)).size
      : matched.length;
    if (condition.operator === "eq") return total === condition.value;
    if (condition.operator === "lte") return total <= condition.value;
    return total >= condition.value;
  }
  if (condition.kind === "any-of") {
    return condition.conditions.some((inner) =>
      conditionMatches(state, context, inner, bindings, db),
    );
  }
  if (condition.kind === "source-current-power") {
    const owner = (["p1", "p2"] as const).find((candidate) =>
      state.players[candidate].board.some(
        (card) => card.instanceId === context.source.instanceId,
      ),
    );
    const power = owner
      ? currentPowerOfBoardCard(state, owner, context.source.instanceId, db)
      : 0;
    return condition.operator === "lte"
      ? power <= condition.value
      : power >= condition.value;
  }
  const playerId = resolvePlayer(context, condition.player);
  if (condition.kind === "leader-type-including") {
    return hasCardTypeIncluding(
      state.players[playerId].leaderCardNumber,
      condition.text,
    );
  }
  if (condition.kind === "rested-cards") {
    const owner = state.players[playerId];
    const rested =
      (owner.leaderRested ? 1 : 0) +
      owner.board.filter((card) => card.rested).length +
      (owner.stage?.rested ? 1 : 0) +
      owner.restedDon.length;
    return condition.operator === "lte"
      ? rested <= condition.value
      : rested >= condition.value;
  }
  if (condition.kind === "active-don") {
    const active = state.players[playerId].activeDon.length;
    return condition.operator === "lte"
      ? active <= condition.value
      : active >= condition.value;
  }
  if (condition.kind === "rested-don") {
    const rested = state.players[playerId].restedDon.length;
    return condition.operator === "lte"
      ? rested <= condition.value
      : rested >= condition.value;
  }
  if (condition.kind === "leader-power") {
    const power = currentPower(
      state,
      playerId,
      `${playerId}-leader`,
      donPowerApplies(state, playerId),
      db,
    );
    return condition.operator === "lte"
      ? power <= condition.value
      : power >= condition.value;
  }
  const leader = db.require(state.players[playerId].leaderCardNumber);
  if (condition.kind === "leader-has-type") {
    return hasCardType(
      state.players[playerId].leaderCardNumber,
      condition.type,
    );
  }
  if (condition.kind === "leader-has-name") {
    return hasCardName(
      state.players[playerId].leaderCardNumber,
      condition.name,
    );
  }
  if (condition.kind === "leader-has-attribute") {
    return cardAttributes(leader).includes(condition.attribute);
  }
  if (condition.kind === "leader-has-color") {
    const playerId = resolvePlayer(context, condition.player);
    return (
      db
        .require(state.players[playerId].leaderCardNumber)
        .colors?.includes(condition.color) === true
    );
  }
  if (condition.kind === "leader-multicolored") {
    return (leader.colors?.length ?? 0) > 1;
  }
  if (condition.kind === "given-don") {
    const owner = state.players[resolvePlayer(context, condition.player)];
    const given =
      owner.leaderAttachedDon.length +
      owner.board.reduce(
        (total, card) => total + (card.attachedDon?.length ?? 0),
        0,
      );
    return condition.operator === "lte"
      ? given <= condition.value
      : given >= condition.value;
  }
  if (condition.kind === "field-don") {
    const don = fieldDonCount(state, playerId);
    return condition.operator === "lte"
      ? don <= condition.value
      : don >= condition.value;
  }
  if (condition.kind === "field-don-versus") {
    const own = fieldDonCount(state, playerId);
    const other = fieldDonCount(state, opponentOf(playerId));
    const by = condition.by ?? 1;
    if (condition.operator === "lte") return own <= other;
    if (condition.operator === "lt") return own + by <= other;
    if (condition.operator === "gt") return own >= other + by;
    return own >= other;
  }
  const count = zoneCards(state, playerId, condition.zone).length;
  if (condition.operator === "eq") return count === condition.value;
  if (condition.operator === "lte") return count <= condition.value;
  return count >= condition.value;
}

// Only gates bare if effects; programs that pay a cost before an if remain legal even when the condition is false.
export function bareGateCondition(
  program: MechanicProgram,
): MechanicCondition | null {
  return program.effect.kind === "if" ? program.effect.condition : null;
}

// Diagnostic flag only, never withhold legality: per CR 8-4-4-1 empty or "up to" selections remain legal to activate.
export function programSelectsNothing(
  state: GameState,
  context: MechanicContext,
  program: MechanicProgram,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  const bindings: Record<string, string[]> = {
    [SOURCE_BINDING]: [context.source.instanceId],
  };
  return effectSelectsNothing(state, context, program.effect, bindings, db);
}

export function stepIsPriceOnly(
  context: MechanicContext,
  effect: MechanicEffect,
): boolean {
  switch (effect.kind) {
    case "return-don":
    case "rest-don":
      return effect.player === "self";
    case "attach-don":
    case "give-rested-don":
      return effect.player === "self" && effect.from === "active";
    case "rest":
      return (
        effect.binding === SOURCE_BINDING &&
        !whenRestedCards.has(context.source.cardNumber)
      );
    case "move":
      return (
        effect.binding === SOURCE_BINDING &&
        (effect.to.player === "self" || effect.to.player === "owner") &&
        (effect.to.zone === "trash" ||
          effect.to.zone === "hand" ||
          effect.to.zone === "deck")
      );
    default:
      return false;
  }
}
