import {
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import {
  PROTOCOL_VERSION,
  type GameObservation,
  type CardKeyword,
  type DormantAbilityObservation,
  type GrantableKeyword,
  type GrantedKeywordObservation,
  type LegalAction,
  type LifeCardObservation,
  type PlayerId,
  type PublicEvent,
  type ResolvedDeck,
  type RecordedShuffles,
  type TimeLimit,
} from "@one-piece-sim/protocol";
import {
  applyMechanicReactions,
  getMechanicSignalInvocations,
  leaderReactionSpent,
} from "./card-mechanics.js";
import { ACTION_HANDLERS, type ActionHandler } from "./actions/index.js";
import {
  blockActions,
  counterActions,
  mainActions,
  mulliganActions,
  pendingEffectActions,
  triggerActions,
} from "./legal-actions/index.js";
import { storedBasePower } from "./base-power.js";
import { hashState } from "./canonical.js";
import { findOfferedAction } from "./offered-action.js";
import { cloneGameData } from "./clone.js";
import { RULES_VERSION } from "./provenance.js";
import {
  conditionalSelfKeywords,
  effectsNegated,
  handCounterPower,
  onPlayEffectsNegated,
  staticPowerContributions,
} from "./static-abilities.js";
import { playCostFromHand } from "./hand-price.js";
import { dormantActivation } from "./ability-availability.js";
import { assertTransitionInvariants } from "./invariants.js";
import {
  battleAttackPower,
  currentPower,
  effectiveCost,
  resolveDeckTopKnowledge,
} from "./queries.js";
import {
  drainPendingContinuations,
  mechanicPendingEffect,
  queuePendingContinuations,
  releaseDamageReactions,
} from "./effects.js";
import type {
  BoardCard,
  GameAction,
  GameState,
  PlayerState,
  TransitionResult,
} from "./model.js";
import { nextInt, seedRng } from "@one-piece-sim/protocol";
import {
  initialRecordedShuffles,
  shuffleRecorded,
} from "./recorded-shuffle.js";
import { endBattleIfTargetLeftField } from "./battle.js";
import {
  opponentOf,
  leaderInstanceId,
  hasRush,
  hasRushCharacter,
  counterShortfall,
  recordEventActivation,
  canBlock,
  couldAttackThisTurn,
  hasKeyword,
  survivesEmptyDeck,
  winsOnEmptyDeck,
} from "./board.js";
import { EngineError } from "./errors.js";
import {
  settleDoubleAttackDamage,
  settleEffectDamage,
  clearBattleScopedPower,
  settleStandAfterBattle,
  handOverPendingEffect,
} from "./pending.js";
import { offerDonReturnChoice, resumeStartOfTurn } from "./turn.js";
import {
  callTimeIfDue,
  initialTimeLimit,
  noteLifeDrawn,
  observeTimeLimit,
} from "./time-limit.js";

export interface Callback<T> {
  handle(event: T): void;
  readonly readOnly?: boolean;
}

export interface GameTransitionEvent {
  previousState: GameState;
  action: GameAction;
  legalAction: LegalAction;
  result: TransitionResult;
}

export function notifyCallbacks<T>(
  callbacks: readonly Callback<T>[],
  event: T,
  clone: (event: T) => T = structuredClone,
): unknown[] {
  const errors: unknown[] = [];
  for (const callback of callbacks) {
    try {
      callback.handle(callback.readOnly ? event : clone(event));
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

export function cloneTransitionEvent(
  event: GameTransitionEvent,
): GameTransitionEvent {
  return {
    previousState: cloneStateSharingLog(event.previousState),
    action: cloneGameData(event.action),
    legalAction: cloneGameData(event.legalAction),
    result: {
      state: cloneStateSharingLog(event.result.state),
      events: cloneGameData(event.result.events),
    },
  };
}

function cloneStateSharingLog(state: GameState): GameState {
  const { events, ...position } = state;
  return { ...cloneGameData(position), events: [...events] };
}

function makePlayer(
  deck: ResolvedDeck,
  playerId: PlayerId,
  seed: string,
  seedSlot: PlayerId,
  db: CardDatabase,
  recorded: readonly string[] | undefined,
): {
  player: PlayerState;
  rngValue: number;
  opening: { instanceId: string }[];
} {
  const instances = deck.cards.map((cardNumber, index) => ({
    instanceId: `${playerId}-card-${index + 1}`,
    cardNumber,
  }));
  const openingStage = openingStageOf(deck.leader, instances, db);
  const shuffled = shuffleRecorded(
    instances.filter((card) => card !== openingStage),
    seedRng(`${seed}:${seedSlot}`),
    recorded,
  );
  return {
    opening: shuffled.items,
    player: {
      leaderCardNumber: deck.leader,
      deck: shuffled.items.slice(5),
      hand: shuffled.items.slice(0, 5),
      life: [],
      board: [],
      stage: openingStage ? { ...openingStage, rested: false } : null,
      trash: [],
      donDeck: Array.from(
        {
          length: Math.max(0, db.facts(deck.leader).donDeckSize - 1),
        },
        (_, index) => `${playerId}-don-${index + 2}`,
      ),
      activeDon: [`${playerId}-don-1`],
      restedDon: [],
      leaderAttachedDon: [],
      leaderPowerModifiers: [],
      leaderRested: false,
      activateDonAtEndOfTurn: 0,
      mulliganDecision: "pending",
    },
    rngValue: shuffled.state.value,
  };
}

function openingStageOf<T extends { instanceId: string; cardNumber: string }>(
  leader: string,
  instances: readonly T[],
  db: CardDatabase,
): T | undefined {
  const type = db.facts(leader).rules.openingStageType;
  if (!type) return undefined;
  let best: T | undefined;
  for (const card of instances) {
    const facts = db.facts(card.cardNumber);
    if (facts.category !== "stage" || !facts.types.includes(type)) continue;
    if (!best || facts.cost > db.facts(best.cardNumber).cost) best = card;
  }
  return best;
}

function seedKeyOf(deck: ResolvedDeck): string {
  return deck.seedKey ?? `${deck.leader}:${deck.cards.join(",")}`;
}

export function createGame(input: {
  gameId: string;
  p1: ResolvedDeck;
  p2: ResolvedDeck;
  seed: string;
  seedMode?: "seat" | "matchup";
  startingPlayer?: PlayerId | "random";
  cards?: CardDatabase;
  timeLimit?: TimeLimit;
  recordedShuffles?: RecordedShuffles;
}): GameState {
  const db = input.cards ?? defaultCardDatabase;
  const timeLimit = initialTimeLimit(input.timeLimit);
  const swapSeedSlots =
    input.seedMode === "matchup" && seedKeyOf(input.p1) > seedKeyOf(input.p2);
  const p1SeedSlot: PlayerId = swapSeedSlots ? "p2" : "p1";
  const p2SeedSlot: PlayerId = swapSeedSlots ? "p1" : "p2";
  const p1 = makePlayer(
    input.p1,
    "p1",
    input.seed,
    p1SeedSlot,
    db,
    input.recordedShuffles?.p1[0],
  );
  const p2 = makePlayer(
    input.p2,
    "p2",
    input.seed,
    p2SeedSlot,
    db,
    input.recordedShuffles?.p2[0],
  );
  const recordedShuffles = initialRecordedShuffles(input.recordedShuffles, {
    p1: p1.opening,
    p2: p2.opening,
  });
  const randomStartingSlot =
    nextInt(seedRng(`${input.seed}:starting-player`), 2).value === 0
      ? "p1"
      : "p2";
  const startingPlayer =
    input.startingPlayer === "random"
      ? input.seedMode === "matchup"
        ? p1SeedSlot === randomStartingSlot
          ? "p1"
          : "p2"
        : randomStartingSlot
      : (input.startingPlayer ?? "p1");
  // Bandai OP13-079 ruling 2: the starting player places their opening Stage first.
  const seats = { p1: p1.player, p2: p2.player };
  const secondPlayer = startingPlayer === "p1" ? "p2" : "p1";
  // CR 6-4-1: DON!! arrives in a player's own DON!! Phase, so on turn 1 only the starting player has any and "equal to or less than your opponent's DON!!" reads 0.
  const waiting = seats[secondPlayer];
  waiting.donDeck.unshift(...waiting.activeDon.splice(0));
  const events: PublicEvent[] = [
    { type: "game-created", activePlayer: startingPlayer },
    ...openingStageEvents(seats[startingPlayer], startingPlayer),
    ...openingStageEvents(seats[secondPlayer], secondPlayer),
  ];
  const state: GameState = {
    protocolVersion: PROTOCOL_VERSION,
    rulesVersion: RULES_VERSION,
    gameId: input.gameId,
    revision: 0,
    seed: input.seed,
    rngState: { value: p1.rngValue ^ p2.rngValue },
    turn: 1,
    activePlayer: startingPlayer,
    turnPlayerId: startingPlayer,
    phase: "mulligan",
    players: { p1: p1.player, p2: p2.player },
    winner: null,
    resultReason: null,
    ...(timeLimit ? { timeLimit } : {}),
    ...(recordedShuffles ? { recordedShuffles } : {}),
    pendingEffect: null,
    pendingEffectResume: null,
    donReturn: null,
    activeAttack: null,
    pendingTrigger: null,
    oncePerTurn: [],
    eventSequence: 0,
    events,
  };
  // Turn 1 is already active here (no start-turn runs for it), so a 1-turn time limit must trigger at creation.
  callTimeIfDue(state, events);
  state.eventSequence = events.length;
  return state;
}

function openingStageEvents(
  player: PlayerState,
  playerId: PlayerId,
): PublicEvent[] {
  if (!player.stage) return [];
  return [
    {
      type: "card-played",
      playerId,
      cardInstanceId: player.stage.instanceId,
      cardNumber: player.stage.cardNumber,
    },
  ];
}

export function getLegalActions(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): LegalAction[] {
  if (state.phase === "finished" || playerId !== state.activePlayer) return [];
  if (state.phase === "mulligan") return mulliganActions(state);
  if (state.pendingEffect) return pendingEffectActions(state, playerId, db);
  if (state.phase === "block") return blockActions(state, playerId, db);
  if (state.phase === "counter") return counterActions(state, playerId, db);
  if (state.phase === "trigger") return triggerActions(state);
  return mainActions(state, playerId, db);
}

export function canActivate(
  state: GameState,
  playerId: PlayerId,
  sourceInstanceId: string,
): boolean {
  return getLegalActions(state, playerId).some(
    (action) =>
      action.type === "activate-main" &&
      action.optionId.split(":").includes(sourceInstanceId),
  );
}

export function applyAction(
  current: GameState,
  action: GameAction,
  db: CardDatabase = defaultCardDatabase,
): TransitionResult {
  assertActionable(current, action);
  const offered = findOfferedAction(
    getLegalActions(current, current.activePlayer, db),
    action.actionId,
  );
  return applyOfferedAction(current, action, offered, db);
}

function assertActionable(current: GameState, action: GameAction): void {
  if (current.phase === "finished")
    throw new EngineError("GAME_FINISHED", "The game has already ended.");
  if (action.revision !== current.revision)
    throw new EngineError(
      "STALE_ACTION",
      "The action was generated for an older revision.",
    );
}

// Skips getLegalActions; caller must pass an offered action obtained from getLegalActions(current) on this exact state.
export function applyOfferedAction(
  current: GameState,
  action: GameAction,
  offered: LegalAction | undefined,
  db: CardDatabase = defaultCardDatabase,
): TransitionResult {
  assertActionable(current, action);
  if (!offered || offered.type !== action.type)
    throw new EngineError(
      "ILLEGAL_ACTION",
      "The action is not currently legal.",
    );

  // state.events aliases current.events to avoid O(n) cloning; handlers must append to local events and never mutate state.events.
  const { events: history, ...position } = current;
  const state: GameState = { ...cloneGameData(position), events: history };
  const events: PublicEvent[] = [];
  const activePlayer = state.activePlayer;
  const handler = ACTION_HANDLERS[action.type] as ActionHandler<
    GameAction["type"]
  >;
  // Bandai OP10-003 ruling 2: [Trigger] Events from Life are not Event activations; capture pendingTrigger before handler clears it.
  const triggeredEvent =
    action.type === "resolve-trigger"
      ? state.pendingTrigger?.card.cardNumber
      : undefined;
  handler({ state, events, activePlayer, action, offered, db });
  // Bandai OP15-022 Q1: loss triggers if deck hit 0 anytime this turn, even if cards return to deck before end of turn.
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    if (player.deck.length === 0 && survivesEmptyDeck(state, playerId, db)) {
      player.deckEmptiedOnTurn = state.turn;
    }
  }
  const activations: { playerId: PlayerId }[] = [];
  for (const event of events) {
    if (event.type !== "event-activated") continue;
    // Bandai EB03-031 ruling 1: using only an Event's [Main] via another card's effect does not count as activating an Event.
    if (event.mainOnly === true) continue;
    if (event.cardNumber === triggeredEvent) continue;
    recordEventActivation(
      state,
      event.playerId,
      db.require(event.cardNumber).cost ?? 0,
    );
    activations.push({ playerId: event.playerId });
  }
  const activationSignals = activations.map((activation) => ({
    kind: "event-activated" as const,
    playerId: activation.playerId,
  }));
  if (activations.length > 0 && state.pendingEffect) {
    queuePendingContinuations(
      state,
      getMechanicSignalInvocations(state, activationSignals),
    );
  } else if (activations.length > 0) {
    const reacted = applyMechanicReactions(state, activationSignals, db);
    events.push(...reacted.events);
    if (reacted.pending) {
      state.pendingEffect = mechanicPendingEffect(
        {
          context: reacted.pending.execution.context,
          program: { effect: { kind: "sequence", effects: [] } },
        },
        reacted.pending,
        [],
      );
      handOverPendingEffect(state);
    }
  }
  // Run before settleEffectDamage so Double Attack's second damage gets its own Trigger window in the same transition.
  settleDoubleAttackDamage(state, events);
  settleEffectDamage(state, events);
  endBattleIfTargetLeftField(state);
  clearBattleScopedPower(state);
  settleStandAfterBattle(state);
  releaseDamageReactions(state);
  const pendingBeforeDrain = state.pendingEffect;
  events.push(...drainPendingContinuations(state, db));
  // Only hand over a pending effect raised by the drain itself; re-handing over an existing one overwrites pendingEffectResume.
  if (state.pendingEffect && state.pendingEffect !== pendingBeforeDrain) {
    handOverPendingEffect(state);
  }
  returnMainPhaseToTurnPlayer(state);
  offerDonReturnChoice(state);
  resumeStartOfTurn(state, events);
  noteLifeDrawn(state, events);
  settleEmptyDeckDefeat(state, events, db);
  state.revision += 1;
  state.eventSequence += events.length;
  state.events = [...history, ...events];
  assertTransitionInvariants(current, state);
  return { state, events };
}

// CR 6-5-2: Main Phase actions are the turn player's. The opponent answers prompts inside that phase (a removal replacement, a discard), and once nothing is left to answer the decision goes back.
function returnMainPhaseToTurnPlayer(state: GameState): void {
  if (
    state.phase === "main" &&
    !state.pendingEffect &&
    !state.pendingTrigger &&
    !state.activeAttack
  ) {
    state.activePlayer = state.turnPlayerId;
  }
}

function grantedKeywords(
  state: GameState,
  card: BoardCard,
): GrantedKeywordObservation[] {
  const grants: Array<[GrantableKeyword, number | undefined]> = [
    ["Rush", card.rushUntilTurn],
    ["Rush: Character", card.rushCharacterUntilTurn],
    ["Blocker", card.blockerUntilTurn],
    ["Unblockable", card.unblockableUntilTurn],
    ["Double Attack", card.doubleAttackUntilTurn],
    ["Banish", card.banishUntilTurn],
  ];
  return grants
    .filter(([, until]) => (until ?? -1) >= state.turn)
    .map(([keyword, until]) => ({ keyword, expiresAtTurn: until! }));
}

const ALL_KEYWORDS = Object.keys({
  Blocker: null,
  Rush: null,
  "Rush: Character": null,
  Unblockable: null,
  "Double Attack": null,
  Banish: null,
} satisfies Record<CardKeyword, null>) as readonly CardKeyword[];

function effectiveKeywords(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  db: CardDatabase,
): CardKeyword[] {
  return ALL_KEYWORDS.filter((keyword) =>
    hasKeyword(state, playerId, instanceId, keyword, db),
  );
}

function visibleBoard(
  state: GameState,
  playerId: PlayerId,
  includeAttachedDon: boolean,
  db: CardDatabase,
  // Pass true for own side only: dormant ability reasons can name cards in hand (hidden information).
  reportDormant: boolean,
) {
  return state.players[playerId].board.map((instance) => {
    const definition = db.require(instance.cardNumber);
    const summoningSick =
      (instance.playedTurn ?? 0) >= state.turn &&
      !hasRush(state, playerId, instance, db) &&
      !hasRushCharacter(state, playerId, instance, db);
    const grants = grantedKeywords(state, instance);
    const storedBase = storedBasePower(instance.basePowerOverrides, state.turn);
    const basePower = storedBase ?? definition.power ?? 0;
    return {
      instanceId: instance.instanceId,
      cardNumber: instance.cardNumber,
      name: definition.name,
      cost: definition.cost ?? 0,
      currentCost: effectiveCost(state, playerId, instance, db),
      power: definition.power ?? 0,
      rested: instance.rested,
      blocker: canBlock(state, playerId, instance, db),
      couldAttack: couldAttackThisTurn(
        state,
        playerId,
        instance.instanceId,
        db,
      ),
      playedTurn: instance.playedTurn ?? 0,
      ...(summoningSick ? { summoningSick: true } : {}),
      ...(instance.cannotAttackUntilTurn === undefined
        ? {}
        : { cannotAttackUntilTurn: instance.cannotAttackUntilTurn }),
      ...(instance.cannotAttackSourceCardNumber === undefined
        ? {}
        : {
            cannotAttackSourceCardNumber: instance.cannotAttackSourceCardNumber,
          }),
      ...(instance.cannotRestUntilTurn === undefined
        ? {}
        : { cannotRestUntilTurn: instance.cannotRestUntilTurn }),
      ...(instance.cannotRestSourceCardNumber === undefined
        ? {}
        : {
            cannotRestSourceCardNumber: instance.cannotRestSourceCardNumber,
          }),
      ...(instance.cannotRefreshUntilTurn === undefined
        ? {}
        : { cannotRefreshUntilTurn: instance.cannotRefreshUntilTurn }),
      ...(effectsNegated(state, instance.instanceId) ? { negated: true } : {}),
      ...(grants.length ? { grantedKeywords: grants } : {}),
      ...((instance.attacksActiveUntilTurn ?? -1) >= state.turn
        ? { attacksActiveUntilTurn: instance.attacksActiveUntilTurn }
        : {}),
      effectiveKeywords: effectiveKeywords(
        state,
        playerId,
        instance.instanceId,
        db,
      ),
      ...(conditionalSelfKeywords(instance.cardNumber).length
        ? { conditionalKeywords: conditionalSelfKeywords(instance.cardNumber) }
        : {}),
      ...(reportDormant
        ? ((): { dormantAbility?: DormantAbilityObservation } => {
            const dormant = dormantActivation(state, playerId, instance, db);
            return dormant ? { dormantAbility: dormant } : {};
          })()
        : {}),
      attachedDon: instance.attachedDon?.length ?? 0,
      currentPower: currentPower(
        state,
        playerId,
        instance.instanceId,
        includeAttachedDon,
        db,
      ),
      ...(basePower === (definition.power ?? 0) ? {} : { basePower }),
      powerModifiers: (instance.powerModifiers ?? [])
        .filter((modifier) => modifier.expiresAtTurn >= state.turn)
        .map((modifier) => ({ ...modifier })),
      staticPowerModifiers: staticPowerContributions(
        state,
        playerId,
        instance,
        false,
        basePower,
        db,
        storedBase !== undefined,
      ).map(({ cardNumber, amount }) => ({
        sourceCardNumber: cardNumber,
        amount,
      })),
    };
  });
}

function visibleStage(
  state: GameState,
  playerId: PlayerId,
  stage: PlayerState["stage"],
  db: CardDatabase,
  reportDormant: boolean,
) {
  if (!stage) return null;
  const definition = db.require(stage.cardNumber);
  const dormant = reportDormant
    ? dormantActivation(state, playerId, stage, db)
    : undefined;
  return {
    instanceId: stage.instanceId,
    cardNumber: stage.cardNumber,
    name: definition.name,
    cost: definition.cost ?? 0,
    rested: stage.rested,
    ...(dormant ? { dormantAbility: dormant } : {}),
  };
}

function installedReplacementsView(
  state: GameState,
  player: GameState["players"][PlayerId],
): { installedReplacements?: readonly string[] } {
  const live = (player.installedReplacements ?? [])
    .filter((entry) => entry.expiresAtTurn >= state.turn)
    .map((entry) => entry.cardNumber);
  return live.length > 0 ? { installedReplacements: live } : {};
}

function visibleLeader(
  state: GameState,
  playerId: PlayerId,
  includeAttachedDon: boolean,
  db: CardDatabase,
  reportDormant: boolean,
) {
  const player = state.players[playerId];
  const definition = db.require(player.leaderCardNumber);
  const storedBase = storedBasePower(player.leaderBasePowers, state.turn);
  const printed = storedBase ?? definition.power ?? 0;
  const leaderGrants: GrantedKeywordObservation[] = (
    [
      ["Unblockable", player.leaderUnblockableUntilTurn],
      ["Double Attack", player.leaderDoubleAttackUntilTurn],
      ["Blocker", player.leaderBlockerUntilTurn],
    ] as Array<[GrantableKeyword, number | undefined]>
  )
    .filter(([, until]) => (until ?? -1) >= state.turn)
    .map(([keyword, until]) => ({ keyword, expiresAtTurn: until! }));
  return {
    cardNumber: player.leaderCardNumber,
    name: definition.name,
    power: definition.power ?? 0,
    rested: player.leaderRested,
    couldAttack: couldAttackThisTurn(
      state,
      playerId,
      leaderInstanceId(playerId),
      db,
    ),
    ...((player.leaderCannotRefreshUntilTurn ?? -1) >= state.turn
      ? { cannotRefreshUntilTurn: player.leaderCannotRefreshUntilTurn }
      : {}),
    attachedDon: player.leaderAttachedDon.length,
    currentPower: currentPower(
      state,
      playerId,
      leaderInstanceId(playerId),
      includeAttachedDon,
      db,
    ),
    ...(printed === (definition.power ?? 0) ? {} : { basePower: printed }),
    leaderReactionSpent: leaderReactionSpent(state, playerId),
    powerModifiers: structuredClone(
      player.leaderPowerModifiers.filter(
        (modifier) => modifier.expiresAtTurn >= state.turn,
      ),
    ),
    staticPowerModifiers: staticPowerContributions(
      state,
      playerId,
      {
        instanceId: leaderInstanceId(playerId),
        cardNumber: player.leaderCardNumber,
      },
      true,
      printed,
      db,
      storedBase !== undefined,
    ).map(({ cardNumber, amount }) => ({
      sourceCardNumber: cardNumber,
      amount,
    })),
    ...(leaderGrants.length ? { grantedKeywords: leaderGrants } : {}),
    ...((player.leaderAttacksActiveUntilTurn ?? -1) >= state.turn
      ? { attacksActiveUntilTurn: player.leaderAttacksActiveUntilTurn }
      : {}),
    effectiveKeywords: effectiveKeywords(
      state,
      playerId,
      leaderInstanceId(playerId),
      db,
    ),
    ...(conditionalSelfKeywords(player.leaderCardNumber).length
      ? {
          conditionalKeywords: conditionalSelfKeywords(player.leaderCardNumber),
        }
      : {}),
    ...(reportDormant
      ? ((): { dormantAbility?: DormantAbilityObservation } => {
          const dormant = dormantActivation(
            state,
            playerId,
            {
              instanceId: leaderInstanceId(playerId),
              cardNumber: player.leaderCardNumber,
            },
            db,
          );
          return dormant ? { dormantAbility: dormant } : {};
        })()
      : {}),
  };
}

function visibleCardNumbers(
  state: GameState,
  viewer: PlayerId,
  actions: readonly LegalAction[],
): Set<string> {
  const numbers = new Set<string>();
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    numbers.add(player.leaderCardNumber);
    for (const card of player.board) numbers.add(card.cardNumber);
    for (const card of player.trash) numbers.add(card.cardNumber);
    if (player.stage) numbers.add(player.stage.cardNumber);
    for (const card of player.life)
      if (card.faceUp) numbers.add(card.cardNumber);
    if (playerId === viewer)
      for (const card of player.hand) numbers.add(card.cardNumber);
  }
  const knowledge = [
    state.players[viewer].knownOwnDeckTop,
    state.players[viewer].knownOpponentDeckTop,
  ];
  for (const known of knowledge) if (known) numbers.add(known.cardNumber);
  if (
    state.pendingTrigger &&
    (state.pendingTrigger.playerId === viewer ||
      state.pendingTrigger.card.faceUp === true)
  ) {
    numbers.add(state.pendingTrigger.card.cardNumber);
  }
  for (const action of actions) {
    if (action.type === "resolve-effect") {
      numbers.add(action.sourceCardNumber);
      if (action.optionCardNumber) numbers.add(action.optionCardNumber);
      if (action.option.kind === "card") {
        numbers.add(action.option.card.cardNumber);
        if (action.option.via) numbers.add(action.option.via.cardNumber);
      }
    }
  }
  return numbers;
}

export function observe(
  state: GameState,
  viewer: PlayerId,
  db: CardDatabase = defaultCardDatabase,
  legalActions: LegalAction[] = getLegalActions(state, viewer, db),
): GameObservation {
  const self = state.players[viewer];
  const opponent = state.players[opponentOf(viewer)];
  const turnPlayer = state.turnPlayerId;
  let stateHash: string | undefined;
  // Face-down Life cards are hidden from their owner too; never reveal them by viewer.
  const visibleLife = (player: PlayerState): LifeCardObservation[] =>
    player.life.map((instance) =>
      instance.faceUp
        ? {
            instanceId: instance.instanceId,
            faceUp: true,
            cardNumber: instance.cardNumber,
            name: db.require(instance.cardNumber).name,
          }
        : { faceUp: false },
    );
  return {
    gameId: state.gameId,
    revision: state.revision,
    viewer,
    turn: state.turn,
    activePlayer: state.activePlayer,
    turnPlayer,
    phase: state.phase,
    winner: state.winner,
    resultReason: state.resultReason,
    ...(state.timeLimit
      ? { timeLimit: observeTimeLimit(state, state.timeLimit) }
      : {}),
    self: {
      hand: self.hand.map((instance) => {
        const card = db.require(instance.cardNumber);
        const printedCost = card.cost ?? 0;
        return {
          instanceId: instance.instanceId,
          cardNumber: instance.cardNumber,
          name: card.name,
          cost: printedCost,
          currentCost: playCostFromHand(
            state,
            viewer,
            instance.cardNumber,
            printedCost,
            { spend: false },
            db,
          ),
          counter: card.counter ?? 0,
          currentCounter:
            (card.counter ?? 0) +
            handCounterPower(state, viewer, instance.cardNumber, db),
        };
      }),
      onPlayNegated: onPlayEffectsNegated(state, viewer, db),
      deckCount: self.deck.length,
      lifeCount: self.life.length,
      life: visibleLife(self),
      activeDon: self.activeDon.length,
      restedDon: self.restedDon.length,
      donDeckCount: self.donDeck.length,
      ...(self.donHeldFromRefresh
        ? { donHeldFromRefresh: self.donHeldFromRefresh }
        : {}),
      ...(self.donRestedAtNextMain
        ? { donRestedAtNextMain: self.donRestedAtNextMain }
        : {}),
      ...(self.extraTurns ? { extraTurns: self.extraTurns } : {}),
      ...installedReplacementsView(state, self),
      trash: self.trash.map((instance) => ({
        cardNumber: instance.cardNumber,
        name: db.require(instance.cardNumber).name,
      })),
      leader: visibleLeader(state, viewer, viewer === turnPlayer, db, true),
      board: visibleBoard(state, viewer, viewer === turnPlayer, db, true),
      stage: visibleStage(state, viewer, self.stage, db, true),
      knowledge: {
        ownDeckTop: resolveDeckTopKnowledge(
          state,
          viewer,
          self.knownOwnDeckTop,
        ),
        opponentDeckTop: resolveDeckTopKnowledge(
          state,
          opponentOf(viewer),
          self.knownOpponentDeckTop,
        ),
      },
    },
    opponent: {
      handCount: opponent.hand.length,
      onPlayNegated: onPlayEffectsNegated(state, opponentOf(viewer), db),
      deckCount: opponent.deck.length,
      lifeCount: opponent.life.length,
      life: visibleLife(opponent),
      activeDon: opponent.activeDon.length,
      restedDon: opponent.restedDon.length,
      donDeckCount: opponent.donDeck.length,
      ...(opponent.donHeldFromRefresh
        ? { donHeldFromRefresh: opponent.donHeldFromRefresh }
        : {}),
      ...(opponent.donRestedAtNextMain
        ? { donRestedAtNextMain: opponent.donRestedAtNextMain }
        : {}),
      ...(opponent.extraTurns ? { extraTurns: opponent.extraTurns } : {}),
      ...installedReplacementsView(state, opponent),
      trash: opponent.trash.map((instance) => ({
        cardNumber: instance.cardNumber,
        name: db.require(instance.cardNumber).name,
      })),
      leader: visibleLeader(
        state,
        opponentOf(viewer),
        opponentOf(viewer) === turnPlayer,
        db,
        false,
      ),
      board: visibleBoard(
        state,
        opponentOf(viewer),
        opponentOf(viewer) === turnPlayer,
        db,
        false,
      ),
      stage: visibleStage(state, opponentOf(viewer), opponent.stage, db, false),
    },
    activeBattle: state.activeAttack
      ? ((): GameObservation["activeBattle"] => {
          const attack = state.activeAttack;
          // activeAttack can outlive a removed target while a mid-battle pending effect holds cleanup; guard to avoid MISSING_CARD.
          const targetIsLeader =
            attack.targetInstanceId ===
            leaderInstanceId(attack.defenderPlayerId);
          const targetStillOnField =
            targetIsLeader ||
            state.players[attack.defenderPlayerId].board.some(
              (card) => card.instanceId === attack.targetInstanceId,
            );
          const targetPower = targetStillOnField
            ? currentPower(
                state,
                attack.defenderPlayerId,
                attack.targetInstanceId,
                false,
                db,
              )
            : 0;
          const offense = battleAttackPower(state, db);
          return {
            attackerInstanceId: attack.attackerInstanceId,
            targetInstanceId: attack.targetInstanceId,
            attackPower: offense,
            targetPower,
            counterPower: attack.counterPower,
            counterShortfall: counterShortfall(
              offense,
              targetPower + attack.counterPower,
            ),
            lifeCost: targetIsLeader
              ? Math.min(
                  hasKeyword(
                    state,
                    attack.attackerPlayerId,
                    attack.attackerInstanceId,
                    "Double Attack",
                    db,
                  )
                    ? 2
                    : 1,
                  state.players[attack.defenderPlayerId].life.length,
                )
              : 0,
          };
        })()
      : null,
    pendingTriggerCardNumber:
      state.pendingTrigger &&
      (state.pendingTrigger.playerId === viewer ||
        state.pendingTrigger.card.faceUp === true)
        ? state.pendingTrigger.card.cardNumber
        : null,
    cardFacts: Object.fromEntries(
      [...visibleCardNumbers(state, viewer, legalActions)]
        .sort()
        .map((cardNumber) => [cardNumber, db.facts(cardNumber)]),
    ),
    legalActions,
    publicEvents: state.events
      .filter(
        (event) =>
          event.type !== "card-revealed" ||
          event.visibleTo === undefined ||
          event.visibleTo === viewer,
      )
      .map((event) =>
        event.type === "card-moved" &&
        event.identityVisibleTo !== undefined &&
        event.identityVisibleTo !== viewer
          ? { ...event, cardInstanceId: null, cardNumber: null }
          : event,
      ),
    get stateHash(): string {
      return (stateHash ??= hashState(hashedPosition(state)));
    },
  };
}

function hashedPosition(state: GameState): Partial<GameState> {
  const position: Partial<GameState> = { ...state };
  delete position.events;
  return position;
}

/**
 * CR 1-2-2-2 and 9-2-1-2: a player with 0 cards in their deck has met a
 * defeat condition and loses at the next rule processing, which CR 9-1-2
 * resolves immediately -- not at their next Draw Phase. Leaders that survive
 * an empty deck (OP15-021) keep their end-of-turn check in turn.ts.
 */
function settleEmptyDeckDefeat(
  state: GameState,
  events: PublicEvent[],
  db: CardDatabase,
): void {
  if (state.winner !== null || state.phase === "finished") return;
  if (state.deckOutCheckSuspended) return;
  const decked = (["p1", "p2"] as const).filter(
    (playerId) =>
      state.players[playerId].deck.length === 0 &&
      !survivesEmptyDeck(state, playerId, db),
  );
  if (decked.length === 0) return;
  // Both at 0 is a CR draw; the protocol has no draw, so as in turn.ts the turn player loses.
  const loser = decked.includes(state.turnPlayerId)
    ? state.turnPlayerId
    : decked[0]!;
  const winner = winsOnEmptyDeck(state, loser, db) ? loser : opponentOf(loser);
  state.phase = "finished";
  state.winner = winner;
  state.resultReason = "deck-exhaustion";
  events.push({ type: "game-ended", winner, reason: "deck-exhaustion" });
}
