import {
  cards as defaultCardDatabase,
  hasCardAttribute,
  hasCardName,
  hasCardType,
  hasCardTypeIncluding,
  printedClauses,
  type CardDatabase,
  type ClauseMarker,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  conditionMatches,
  executeMechanicProgram,
  getMechanicChoiceOptions,
  orderReactionOptions,
  type MechanicContext,
  type MechanicEffect,
  type MechanicInvocation,
  type MechanicPendingChoice,
  type MechanicProgram,
  type MechanicProgramInvocation,
  type MechanicSignal,
} from "./mechanics.js";
import { donReturnedReactionCards, fieldDonCount } from "./don.js";
import {
  hasOnPlayHandler,
  opponentOf,
  queuePendingContinuations,
} from "./effects.js";
import type { CardInstance, GameState } from "./model.js";
import {
  STATIC_OPPONENT_DON_READERS,
  STATIC_OWN_DON_CEILING_CARDS,
  departedCardBasePower,
  effectsNegated,
  onPlayEffectsNegated,
} from "./static-abilities.js";
import {
  activateMainPrograms,
  counterEventPrograms,
  eventMainPrograms,
  leaderWatcherPrograms,
  onEndOfYourTurnPrograms,
  onStartOfYourTurnPrograms,
  onKoPrograms,
  onOpponentAttackPrograms,
  onBlockPrograms,
  onPlayPrograms,
  replacementPrograms,
  damageReplacementPrograms,
  triggerPrograms,
  whenAttackingPrograms,
  whenRestedPrograms,
} from "./mechanics/index.js";
import { cloneGameData } from "./clone.js";
import { REACTION_RULES, type ReactionRule } from "./reaction-rules.js";
import {
  st02CharacterBattleStands,
  type CharacterBattleStand,
} from "./mechanics/st02.js";
import type {
  ActivateMainProgram,
  CounterEventProgram,
  EventMainProgram,
  LeaderWatcherProgram,
  OnOpponentAttackProgram,
  WhenAttackingEntry,
  WhenAttackingProgram,
  WhenRestedProgram,
} from "./mechanics/types.js";

export type {
  ActivateMainProgram,
  CounterEventProgram,
  EventMainProgram,
  LeaderWatcherProgram,
  OnOpponentAttackProgram,
  WhenAttackingProgram,
  WhenRestedProgram,
} from "./mechanics/types.js";

export function getCounterEventProgram(
  cardNumber: string,
): CounterEventProgram | undefined {
  return counterEventPrograms.get(cardNumber);
}

export function getOnOpponentAttackProgram(
  cardNumber: string,
): OnOpponentAttackProgram | undefined {
  return onOpponentAttackPrograms.get(cardNumber);
}

export function getLeaderWatcherProgram(
  cardNumber: string,
): LeaderWatcherProgram | undefined {
  return leaderWatcherPrograms.get(cardNumber);
}

function normalizeWhenAttacking(
  entry: WhenAttackingEntry,
): WhenAttackingProgram {
  return "program" in entry ? entry : { oncePerTurn: false, program: entry };
}

export function getActivateMainProgram(
  cardNumber: string,
): ActivateMainProgram | undefined {
  return activateMainPrograms.get(cardNumber);
}

export function getWhenAttackingMechanicProgram(
  cardNumber: string,
): WhenAttackingProgram | undefined {
  const entry = whenAttackingPrograms.get(cardNumber);
  return entry === undefined ? undefined : normalizeWhenAttacking(entry);
}

export function getWhenRestedProgram(
  cardNumber: string,
): WhenRestedProgram | undefined {
  return whenRestedPrograms.get(cardNumber);
}

export function selfWhenRestedCards(): ReadonlySet<string> {
  const out = new Set<string>();
  for (const [cardNumber, entry] of whenRestedPrograms) {
    if (entry.source === undefined) out.add(cardNumber);
  }
  return out;
}

export function onOpponentAttackCards(): ReadonlySet<string> {
  return new Set(onOpponentAttackPrograms.keys());
}

export function leaderWatcherCards(): ReadonlySet<string> {
  return new Set(leaderWatcherPrograms.keys());
}

export function whenRestedInvocation(
  state: GameState,
  ownerId: PlayerId,
  card: CardInstance,
  restedBy?: { sourcePlayerId: PlayerId; sourceIsCharacter: boolean },
): MechanicInvocation | null {
  const entry = getWhenRestedProgram(card.cardNumber);
  if (!entry) return null;
  if (effectsNegated(state, card.instanceId)) return null;
  if (entry.yourTurnOnly && state.turnPlayerId !== ownerId) return null;
  if (entry.source !== undefined) {
    if (!restedBy || restedBy.sourcePlayerId === ownerId) return null;
    if (
      entry.source === "opponent-character-effect" &&
      !restedBy.sourceIsCharacter
    ) {
      return null;
    }
  }
  return {
    context: { sourcePlayerId: ownerId, source: card },
    program: entry.program,
  };
}

export function getEventMainProgram(
  cardNumber: string,
): EventMainProgram | undefined {
  return eventMainPrograms.get(cardNumber);
}

export function onBlockInvocation(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
): { invocation: MechanicInvocation; oncePerTurnKey: string } | null {
  const entry = onBlockPrograms.get(card.cardNumber);
  if (!entry) return null;
  if (effectsNegated(state, card.instanceId)) return null;
  const player = state.players[playerId];
  const requires = entry.requires;
  if (requires) {
    if (
      (requires.handCards !== undefined &&
        player.hand.length < requires.handCards) ||
      (requires.activeDon !== undefined &&
        player.activeDon.length < requires.activeDon) ||
      (requires.fieldDon !== undefined &&
        fieldDonCount(state, playerId) < requires.fieldDon)
    ) {
      return null;
    }
  }
  const oncePerTurnKey = `${state.turn}:${playerId}:${card.instanceId}:on-block`;
  if (entry.oncePerTurn && state.oncePerTurn.includes(oncePerTurnKey)) {
    return null;
  }
  return {
    invocation: {
      context: { sourcePlayerId: playerId, source: card },
      program: entry.program,
    },
    oncePerTurnKey,
  };
}

export function getOnEndOfYourTurnMechanicProgram(
  cardNumber: string,
): MechanicProgram | undefined {
  return onEndOfYourTurnPrograms.get(cardNumber);
}

export function getOnStartOfYourTurnMechanicProgram(
  cardNumber: string,
): MechanicProgram | undefined {
  return onStartOfYourTurnPrograms.get(cardNumber);
}

export function mechanicProgramCards(): ReadonlySet<string> {
  return new Set([
    ...onPlayPrograms.keys(),
    ...onKoPrograms.keys(),
    ...onEndOfYourTurnPrograms.keys(),
    ...onStartOfYourTurnPrograms.keys(),
    ...triggerPrograms.keys(),
    ...whenAttackingPrograms.keys(),
    ...whenRestedPrograms.keys(),
    ...activateMainPrograms.keys(),
    ...eventMainPrograms.keys(),
    ...counterEventPrograms.keys(),
    ...onOpponentAttackPrograms.keys(),
    ...onBlockPrograms.keys(),
    ...leaderWatcherPrograms.keys(),
    ...donReturnedReactionCards(),
    ...replacementPrograms.keys(),
    ...damageReplacementPrograms.keys(),
    ...REACTION_RULES.map((rule) => rule.cardNumber),
    ...st02CharacterBattleStands.keys(),
  ]);
}

const DON_COUNT_CONDITIONS = new Set(["field-don", "active-don", "rested-don"]);

const DON_DECK_DRAWS = new Set([
  "add-don",
  "add-don-at-end-of-turn",
  "equalize-don-at-end-of-turn",
]);

export interface DonCountReaders {
  reactions: ReadonlySet<string>;
  ceilings: ReadonlySet<string>;
  ramps: ReadonlyMap<string, number>;
  opponent: ReadonlySet<string>;
}

// Excludes self-funded ramps (cost refills deck first) and own [Trigger]s (fire from Life); continuous abilities use static lists.
export function donCountReaders(): DonCountReaders {
  const reactions = new Set<string>(donReturnedReactionCards());
  const ceilings = new Set<string>(STATIC_OWN_DON_CEILING_CARDS);
  const ramps = new Map<string, number>();
  const opponent = new Set<string>(STATIC_OPPONENT_DON_READERS);
  const classify = (
    cardNumber: string,
    node: unknown,
    own: boolean,
    paid: boolean,
  ): void => {
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) classify(cardNumber, item, own, paid);
      return;
    }
    const record = node as Record<string, unknown>;
    const kind = record.kind;
    if (kind === "field-don-versus") {
      if (own) ceilings.add(cardNumber);
      opponent.add(cardNumber);
    } else if (typeof kind === "string" && DON_COUNT_CONDITIONS.has(kind)) {
      if (record.player === "opponent") opponent.add(cardNumber);
      else if (own && (record.operator === "lte" || record.operator === "lt")) {
        ceilings.add(cardNumber);
      }
    } else if (
      own &&
      !paid &&
      typeof kind === "string" &&
      DON_DECK_DRAWS.has(kind) &&
      record.player !== "opponent"
    ) {
      const count =
        typeof record.count === "number"
          ? record.count
          : Number.POSITIVE_INFINITY;
      ramps.set(cardNumber, Math.max(ramps.get(cardNumber) ?? 0, count));
    } else if (kind === "don-returned") {
      if (record.returnedBy === "opponent") opponent.add(cardNumber);
      else if (own) reactions.add(cardNumber);
    }
    if (kind === "sequence" && Array.isArray(record.effects)) {
      let returned = paid;
      for (const effect of record.effects as unknown[]) {
        classify(cardNumber, effect, own, returned);
        const step = effect as Record<string, unknown> | null;
        if (step?.kind === "return-don" && step.player !== "opponent") {
          returned = true;
        }
      }
      return;
    }
    const paysFor =
      kind === "return-don-choice" && record.player !== "opponent";
    for (const value of Object.values(record)) {
      classify(cardNumber, value, own, paid || paysFor);
    }
  };
  for (const rule of REACTION_RULES) {
    classify(rule.cardNumber, rule, true, rule.signal.kind === "don-returned");
  }
  for (const [cardNumber, entry] of triggerPrograms) {
    classify(cardNumber, entry, false, false);
  }
  for (const registry of [
    onPlayPrograms,
    onKoPrograms,
    onEndOfYourTurnPrograms,
    onStartOfYourTurnPrograms,
    whenAttackingPrograms,
    whenRestedPrograms,
    activateMainPrograms,
    eventMainPrograms,
    counterEventPrograms,
    onOpponentAttackPrograms,
    onBlockPrograms,
    leaderWatcherPrograms,
    replacementPrograms,
  ] as ReadonlyMap<string, unknown>[]) {
    for (const [cardNumber, entry] of registry) {
      classify(cardNumber, entry, true, false);
    }
  }
  return { reactions, ceilings, ramps, opponent };
}

export function mechanicProgramsByClause(): ReadonlyMap<
  string,
  ReadonlySet<string>
> {
  return new Map<string, ReadonlySet<string>>([
    ["[On Play]", new Set(onPlayPrograms.keys())],
    ["[On Block]", new Set(onBlockPrograms.keys())],
    ["[On K.O.]", new Set(onKoPrograms.keys())],
    ["[End of Your Turn]", new Set(onEndOfYourTurnPrograms.keys())],
    ["[Activate: Main]", new Set(activateMainPrograms.keys())],
    ["[When Attacking]", new Set(whenAttackingPrograms.keys())],
    ["[Main]", new Set(eventMainPrograms.keys())],
    ["[Counter]", new Set(counterEventPrograms.keys())],
    ["[Trigger]", new Set(triggerPrograms.keys())],
    // Both spellings are needed: OP17-064 prints the short form while card-support matches clause markers literally.
    ["[On Your Opponent's Attack]", new Set(onOpponentAttackPrograms.keys())],
    ["[On Opponent's Attack]", new Set(onOpponentAttackPrograms.keys())],
  ]);
}

export function getOnPlayMechanicProgram(
  cardNumber: string,
): MechanicProgram | undefined {
  return onPlayPrograms.get(cardNumber);
}

export function getOnKoMechanicProgram(
  cardNumber: string,
  cause: "battle" | "effect" = "effect",
  byOwnEffect = false,
): MechanicProgram | undefined {
  const entry = onKoPrograms.get(cardNumber);
  if (!entry) return undefined;
  if (!("opponentEffectOnly" in entry)) return entry;
  return entry.opponentEffectOnly && (cause === "battle" || byOwnEffect)
    ? undefined
    : entry.program;
}

export function mechanicProgramEffects<K extends MechanicEffect["kind"]>(
  program: MechanicProgram,
  kind: K,
): readonly Extract<MechanicEffect, { kind: K }>[] {
  const found: Extract<MechanicEffect, { kind: K }>[] = [];
  const walk = (node: unknown): void => {
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const record = node as Record<string, unknown>;
    if (record.kind === kind) {
      found.push(node as Extract<MechanicEffect, { kind: K }>);
    }
    for (const value of Object.values(record)) walk(value);
  };
  walk(program);
  return found;
}

export function getTriggerMechanicProgram(
  cardNumber: string,
): MechanicProgram | undefined {
  const program = triggerPrograms.get(cardNumber);
  return program === undefined ? undefined : asActivatedTrigger(program);
}

function asActivatedTrigger(program: MechanicProgram): MechanicProgram {
  const effect = program.effect;
  if (
    effect.kind !== "if" ||
    effect.else !== undefined ||
    effect.condition.kind !== "field-don" ||
    effect.then.kind !== "optional"
  ) {
    return program;
  }
  return { ...program, effect: { ...effect, then: effect.then.effect } };
}

export function triggerProgramCanAct(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  const program = getTriggerMechanicProgram(card.cardNumber);
  if (!program) return false;
  if (program.effect.kind === "choose" && program.effect.min === 0) return true;
  return programCanAct(
    state,
    { sourcePlayerId: playerId, source: card },
    program,
    db,
  );
}

function programCanAct(
  state: GameState,
  context: MechanicContext,
  program: MechanicProgram,
  db: CardDatabase = defaultCardDatabase,
  bindings?: Record<string, string[]>,
): boolean {
  const probe = cloneGameData(state);
  const before = JSON.stringify(probe);
  let result;
  try {
    result = executeMechanicProgram(probe, context, program, db, bindings);
  } catch {
    return false;
  }
  if (result.events.length > 0 || result.signals.length > 0) return true;
  if (result.pending) {
    return getMechanicChoiceOptions(probe, result.pending, db).some(
      (option) => option !== "done",
    );
  }
  // State-only effects (e.g. modify-cost, discount-next-play) emit no events, signals, or pending choices, so compare serialized probe state.
  return JSON.stringify(probe) !== before;
}

export function leaderReactionSpent(
  state: GameState,
  playerId: PlayerId,
): boolean {
  const cardNumber = state.players[playerId].leaderCardNumber;
  const printsOne = REACTION_RULES.some(
    (rule) =>
      rule.cardNumber === cardNumber &&
      rule.controller === "leader" &&
      rule.oncePerTurn,
  );
  if (!printsOne) return false;
  return state.oncePerTurn.includes(
    `${String(state.turn)}:${playerId}:${cardNumber}:reaction`,
  );
}

export function applyMechanicReactions(
  state: GameState,
  signals: readonly MechanicSignal[],
  db: CardDatabase = defaultCardDatabase,
): MechanicDispatchResult {
  return dispatchMechanicInvocations(
    state,
    getMechanicSignalInvocations(state, signals, false),
    db,
  );
}

export function getMechanicSignalInvocations(
  state: GameState,
  signals: readonly MechanicSignal[],
  includeOnKo = true,
  db: CardDatabase = defaultCardDatabase,
  includeOnPlay = true,
): MechanicInvocation[] {
  const invocations: MechanicInvocation[] = [];
  for (const signal of signals) {
    if ("card" in signal && effectsNegated(state, signal.card.instanceId)) {
      continue;
    }
    if (signal.kind === "card-played") {
      const runsOnPlay =
        includeOnPlay && !onPlayEffectsNegated(state, signal.playerId, db);
      const program = runsOnPlay
        ? getOnPlayMechanicProgram(signal.card.cardNumber)
        : undefined;
      if (program) {
        invocations.push({
          context: { sourcePlayerId: signal.playerId, source: signal.card },
          program,
          onField: true,
        });
      } else if (runsOnPlay && hasOnPlayHandler(signal.card.cardNumber)) {
        invocations.push({
          context: { sourcePlayerId: signal.playerId, source: signal.card },
          onPlayHandler: true,
          onField: true,
        });
      }
    } else if (signal.kind === "card-rested") {
      const invocation = whenRestedInvocation(
        state,
        signal.ownerId,
        signal.card,
        {
          sourcePlayerId: signal.sourcePlayerId,
          sourceIsCharacter: signal.sourceIsCharacter,
        },
      );
      if (invocation)
        invocations.push(
          "program" in invocation
            ? { ...invocation, automatic: true }
            : invocation,
        );
    } else if (
      includeOnKo &&
      signal.kind === "card-moved" &&
      signal.from === "board" &&
      signal.ko === true
    ) {
      const program = getOnKoMechanicProgram(
        signal.card.cardNumber,
        "effect",
        signal.sourcePlayerId === signal.ownerId,
      );
      if (program) {
        invocations.push({
          context: { sourcePlayerId: signal.ownerId, source: signal.card },
          program,
          automatic: true,
        });
      }
    }
  }
  // Use turnPlayerId, not activePlayer: during Block/Counter and battle damage, activePlayer is the defender until resumeMainAfterBattle.
  const turnPlayerId = state.turnPlayerId;
  const offeredKeys = new Set<string>();
  for (const signal of signals) {
    for (const playerId of ["p1", "p2"] as const) {
      for (const rule of REACTION_RULES) {
        const sources: CardInstance[] =
          rule.controller === "leader"
            ? state.players[playerId].leaderCardNumber === rule.cardNumber
              ? [
                  {
                    instanceId: `${playerId}-leader`,
                    cardNumber: rule.cardNumber,
                  },
                ]
              : []
            : rule.controller === "stage"
              ? state.players[playerId].stage?.cardNumber === rule.cardNumber
                ? [state.players[playerId].stage]
                : []
              : state.players[playerId].board.filter(
                  (card) => card.cardNumber === rule.cardNumber,
                );
        const exited =
          rule.answersOwnExit === true &&
          signal.kind === "card-moved" &&
          signal.from === "board" &&
          signal.ownerId === playerId &&
          signal.card.cardNumber === rule.cardNumber &&
          !sources.some(
            (source) => source.instanceId === signal.card.instanceId,
          )
            ? signal.card
            : undefined;
        if (exited) sources.push(exited);
        const live = sources.filter(
          (source) => !effectsNegated(state, source.instanceId),
        );
        sources.length = 0;
        sources.push(...live);
        if (
          signal.kind !== rule.signal.kind ||
          sources.length === 0 ||
          (rule.ownTurn && turnPlayerId !== playerId) ||
          (rule.opponentTurn && turnPlayerId === playerId) ||
          (rule.maxHandSize !== undefined &&
            state.players[playerId].hand.length > rule.maxHandSize) ||
          (rule.leaderAttachedDon !== undefined &&
            state.players[playerId].leaderAttachedDon.length <
              rule.leaderAttachedDon)
        ) {
          continue;
        }
        if (
          signal.kind === "card-played" &&
          rule.signal.kind === "card-played"
        ) {
          const played = db.require(signal.card.cardNumber);
          const playedBy =
            rule.signal.playedBy === "self"
              ? playerId
              : playerId === "p1"
                ? "p2"
                : "p1";
          if (
            signal.playerId !== playedBy ||
            played.category !== rule.signal.category ||
            (rule.signal.minBaseCost !== undefined &&
              (played.cost ?? 0) < rule.signal.minBaseCost) ||
            (rule.signal.hasTrigger !== undefined &&
              played.rules.hasTrigger !== rule.signal.hasTrigger) ||
            (rule.signal.bySourceCategory !== undefined &&
              signal.bySourceCategory !== rule.signal.bySourceCategory)
          ) {
            continue;
          }
        } else if (
          signal.kind === "card-moved" &&
          rule.signal.kind === "card-moved"
        ) {
          const moved = db.require(signal.card.cardNumber);
          if (
            signal.from !== rule.signal.from ||
            // Same-zone moves (e.g. reordering Life) do not count as leaving the zone (Bandai Q&A OP08-105 Q2).
            signal.to === signal.from ||
            (rule.signal.to !== undefined && signal.to !== rule.signal.to) ||
            (rule.signal.ko === true && signal.ko !== true) ||
            (rule.signal.movedOwner === "self" &&
              signal.ownerId !== playerId) ||
            (rule.signal.movedOwner === "opponent" &&
              signal.ownerId === playerId) ||
            (rule.signal.movedType !== undefined &&
              !hasCardType(signal.card.cardNumber, rule.signal.movedType)) ||
            (rule.signal.movedTypeIncluding !== undefined &&
              !hasCardTypeIncluding(
                signal.card.cardNumber,
                rule.signal.movedTypeIncluding,
              )) ||
            (rule.signal.movedAnyOfTypes !== undefined &&
              !rule.signal.movedAnyOfTypes.some((type) =>
                hasCardType(signal.card.cardNumber, type),
              )) ||
            (rule.signal.movedMinPower !== undefined &&
              ((signal.from === "board"
                ? departedCardBasePower(state, signal.ownerId, signal.card, db)
                : moved.power) ?? 0) < rule.signal.movedMinPower) ||
            (rule.signal.movedAttribute !== undefined &&
              !hasCardAttribute(
                signal.card.cardNumber,
                rule.signal.movedAttribute,
              )) ||
            (rule.signal.movedLacksKeyword !== undefined &&
              moved.rules.keywords.includes(rule.signal.movedLacksKeyword)) ||
            (rule.signal.sourceType !== undefined &&
              (signal.sourceCardNumber === undefined ||
                !hasCardType(
                  signal.sourceCardNumber,
                  rule.signal.sourceType,
                ))) ||
            (rule.signal.sourceLeaderName !== undefined &&
              (signal.sourcePlayerId !== playerId ||
                signal.sourceCardNumber === undefined ||
                signal.sourceCardNumber !==
                  state.players[playerId].leaderCardNumber ||
                db.require(signal.sourceCardNumber).category !== "leader" ||
                !hasCardName(
                  signal.sourceCardNumber,
                  rule.signal.sourceLeaderName,
                ))) ||
            (rule.signal.bySource === "self" &&
              signal.sourcePlayerId !== playerId) ||
            (rule.signal.bySource === "opponent" &&
              (signal.sourcePlayerId === undefined ||
                signal.sourcePlayerId === playerId)) ||
            (rule.signal.byLeaderAttack === true &&
              signal.byLeaderAttack !== true)
          ) {
            continue;
          }
        } else if (
          signal.kind === "event-activated" &&
          rule.signal.kind === "event-activated"
        ) {
          const activatedBy =
            rule.signal.activatedBy === "self"
              ? playerId
              : playerId === "p1"
                ? "p2"
                : "p1";
          if (signal.playerId !== activatedBy) continue;
        } else if (
          signal.kind === "blocker-activated" &&
          rule.signal.kind === "blocker-activated"
        ) {
          const activatedBy =
            rule.signal.activatedBy === "self"
              ? playerId
              : playerId === "p1"
                ? "p2"
                : "p1";
          if (signal.playerId !== activatedBy) continue;
        } else if (
          signal.kind === "card-rested" &&
          rule.signal.kind === "card-rested"
        ) {
          const restedBy =
            rule.signal.restedBy === "self"
              ? playerId
              : playerId === "p1"
                ? "p2"
                : "p1";
          if (signal.sourcePlayerId !== restedBy) continue;
        } else if (
          signal.kind === "trigger-activated" &&
          rule.signal.kind === "trigger-activated"
        ) {
          // Either player's Trigger.
        } else if (
          signal.kind === "don-returned" &&
          rule.signal.kind === "don-returned"
        ) {
          if (signal.playerId !== playerId) continue;
          if (signal.count < (rule.signal.minCount ?? 1)) continue;
        } else if (
          signal.kind === "card-drawn" &&
          rule.signal.kind === "card-drawn"
        ) {
          const drawnBy =
            rule.signal.drawnBy === "self"
              ? playerId
              : playerId === "p1"
                ? "p2"
                : "p1";
          if (signal.playerId !== drawnBy) continue;
        } else {
          continue;
        }
        const perCopy =
          rule.oncePerCopy === true || rule.controller === "board";
        const key = `${state.turn}:${playerId}:${rule.cardNumber}:reaction`;
        const copyKey = (instanceId: string): string =>
          `${state.turn}:${playerId}:${instanceId}:reaction`;
        if (rule.oncePerTurn && !perCopy && state.oncePerTurn.includes(key)) {
          continue;
        }
        if (
          rule.condition !== undefined &&
          !conditionMatches(
            state,
            { sourcePlayerId: playerId, source: sources[0]! },
            rule.condition,
            {},
            db,
          )
        ) {
          continue;
        }
        const armed = sources.filter((source) => {
          if (
            rule.oncePerTurn &&
            perCopy &&
            state.oncePerTurn.includes(copyKey(source.instanceId))
          ) {
            return false;
          }
          if (rule.sourceAttachedDon === undefined) return true;
          const attached = (source as { attachedDon?: readonly string[] })
            .attachedDon;
          return (attached?.length ?? 0) >= rule.sourceAttachedDon;
        });
        if (armed.length === 0) continue;
        for (const source of armed) {
          const useKey = perCopy ? copyKey(source.instanceId) : key;
          if (rule.oncePerTurn && offeredKeys.has(useKey)) continue;
          if (rule.oncePerTurn) offeredKeys.add(useKey);
          invocations.push({
            context: { sourcePlayerId: playerId, source },
            program: rule.oncePerTurn
              ? onceProgram(rule, useKey)
              : rule.program,
            automatic: true,
            ...(rule.oncePerTurn ? { declinable: rule.program } : {}),
            ...(source === exited ? { answersOwnExit: true as const } : {}),
          });
        }
      }
    }
  }
  return orderSimultaneous(state, invocations);
}

export function onceKeyOf(
  effect: MechanicEffect | undefined,
): string | undefined {
  if (effect?.kind !== "sequence") return undefined;
  const first = effect.effects[0];
  return first?.kind === "spend-once-per-turn" ? first.key : undefined;
}

function onceProgram(rule: ReactionRule, key: string): MechanicProgram {
  const { program } = rule;
  const spend: MechanicEffect = { kind: "spend-once-per-turn", key };
  if (!rule.optionalActivation && program.effect.kind !== "optional") {
    return {
      ...program,
      effect: { kind: "sequence", effects: [spend, program.effect] },
    };
  }
  const body =
    program.effect.kind === "optional" ? program.effect.effect : program.effect;
  return {
    ...program,
    effect: {
      ...(program.effect.kind === "optional" ? program.effect : {}),
      kind: "optional",
      effect: { kind: "sequence", effects: [spend, body] },
    },
  };
}

export function orderSimultaneous(
  state: GameState,
  invocations: readonly MechanicInvocation[],
): MechanicInvocation[] {
  const turnPlayer = state.turnPlayerId;
  const ordered = [
    ...invocations.filter(
      (invocation) => invocation.context.sourcePlayerId === turnPlayer,
    ),
    ...invocations.filter(
      (invocation) => invocation.context.sourcePlayerId !== turnPlayer,
    ),
  ];
  for (const playerId of [turnPlayer, opponentOf(turnPlayer)]) {
    const group = ordered.filter(
      (invocation) => invocation.context.sourcePlayerId === playerId,
    );
    const cards = new Set(
      group.map((invocation) => invocation.context.source.cardNumber),
    );
    if (cards.size < 2) continue;
    const id = `${String(state.revision)}:${playerId}:${group
      .map((invocation) => invocation.context.source.instanceId)
      .join(",")}`;
    for (const invocation of group) invocation.orderGroup = id;
  }
  return ordered;
}

interface MechanicDispatchResult {
  pending: MechanicPendingChoice | null;
  invocation: MechanicInvocation | null;
  continuations: MechanicInvocation[];
  events: PublicEvent[];
}

let fieldReactionPrograms: Map<string, Set<string>> | undefined;

function isFieldReaction(invocation: MechanicProgramInvocation): boolean {
  if (fieldReactionPrograms === undefined) {
    fieldReactionPrograms = new Map();
    for (const rule of REACTION_RULES) {
      if (rule.controller === "leader") continue;
      const known = fieldReactionPrograms.get(rule.cardNumber) ?? new Set();
      known.add(JSON.stringify(rule.program));
      fieldReactionPrograms.set(rule.cardNumber, known);
    }
  }
  return (
    fieldReactionPrograms
      .get(invocation.context.source.cardNumber)
      ?.has(JSON.stringify(invocation.declinable ?? invocation.program)) ??
    false
  );
}

// CR 8-1-3-1-3: a Character/Stage auto effect (and effect-played [On Play]) will not activate if its card left the field first.
function leftFieldBeforeActivating(
  state: GameState,
  invocation: MechanicInvocation,
): boolean {
  if (invocation.onField !== true) {
    if (!("program" in invocation) || !invocation.automatic) return false;
    if (invocation.answersOwnExit) return false;
    if (!isFieldReaction(invocation)) return false;
  }
  const player = state.players[invocation.context.sourcePlayerId];
  const { instanceId } = invocation.context.source;
  return (
    !player.board.some((card) => card.instanceId === instanceId) &&
    player.stage?.instanceId !== instanceId
  );
}

export function dispatchMechanicInvocations(
  state: GameState,
  queued: readonly MechanicInvocation[],
  db: CardDatabase = defaultCardDatabase,
): MechanicDispatchResult {
  const continuations = queued
    .filter((invocation) => !leftFieldBeforeActivating(state, invocation))
    .map(withoutDuringEffect);
  const events: PublicEvent[] = [];
  while (continuations.length > 0) {
    // Pause continuations while pendingTrigger.fromEffect awaits resolution so later damage effects cannot overwrite the single parked trigger.
    if (state.pendingTrigger?.fromEffect) {
      queuePendingContinuations(state, continuations);
      return { pending: null, invocation: null, continuations: [], events };
    }
    const ordering = takeOrderGroup(continuations);
    if (ordering) {
      return {
        pending: ordering.pending,
        invocation: ordering.invocation,
        continuations,
        events,
      };
    }
    const invocation = continuations.shift()!;
    if (!("program" in invocation)) {
      // Park imperative handlers and tail for drainPendingContinuations so callers assigning state.pendingEffect don't overwrite it with null.
      queuePendingContinuations(state, [invocation, ...continuations]);
      return { pending: null, invocation: null, continuations: [], events };
    }
    // Declinable [Once Per Turn] no-ops aren't offered and keep their use (OP12-081#3); mandatory no-ops still spend it (ST34-001#1).
    const onceKey = invocation.declinable
      ? onceKeyOf(
          invocation.program.effect.kind === "optional"
            ? invocation.program.effect.effect
            : invocation.program.effect,
        )
      : undefined;
    if (onceKey !== undefined && state.oncePerTurn.includes(onceKey)) continue;
    if (
      invocation.declinable &&
      !programCanAct(
        state,
        invocation.context,
        invocation.declinable,
        db,
        invocation.bindings,
      )
    ) {
      if (
        onceKey !== undefined &&
        invocation.program.effect.kind !== "optional"
      ) {
        state.oncePerTurn.push(onceKey);
      }
      continue;
    }
    const result = executeMechanicProgram(
      state,
      invocation.context,
      invocation.program,
      db,
      invocation.bindings,
    );
    if (
      invocation.automatic &&
      !invocation.declinable &&
      result.events.length > 0
    ) {
      events.push({
        type: "ability-triggered",
        playerId: invocation.context.sourcePlayerId,
        sourceCardNumber: invocation.context.source.cardNumber,
        sourceInstanceId: invocation.context.source.instanceId,
      });
    }
    events.push(...result.events);
    // Newly raised triggers append behind already-queued triggers (FIFO, OP10-042#3).
    const raised = getMechanicSignalInvocations(state, result.signals);
    if (result.pending) {
      continuations.push(...raised.map(duringEffect));
      return {
        pending: result.pending,
        invocation,
        continuations,
        events,
      };
    }
    continuations.push(...raised);
  }
  return { pending: null, invocation: null, continuations: [], events };
}

export const duringEffect = (
  invocation: MechanicInvocation,
): MechanicInvocation => ({ ...invocation, duringEffect: true });

export function withoutDuringEffect(
  invocation: MechanicInvocation,
): MechanicInvocation {
  if (invocation.duringEffect !== true) return invocation;
  const released = { ...invocation };
  delete released.duringEffect;
  return released;
}

function takeOrderGroup(queue: MechanicInvocation[]): {
  pending: MechanicPendingChoice;
  invocation: MechanicInvocation;
} | null {
  const head = queue[0];
  if (!head || head.orderGroup === undefined) return null;
  let end = 1;
  while (end < queue.length && queue[end]!.orderGroup === head.orderGroup) {
    end += 1;
  }
  const group = queue.slice(0, end);
  if (orderReactionOptions(group).length < 2) {
    for (const invocation of group) delete invocation.orderGroup;
    return null;
  }
  queue.splice(0, end);
  return {
    pending: {
      kind: "order-reactions",
      execution: { context: head.context, bindings: {}, queue: [] },
      reactions: group,
    },
    invocation: head,
  };
}

export function dispatchMechanicSignals(
  state: GameState,
  signals: readonly MechanicSignal[],
  db: CardDatabase = defaultCardDatabase,
): MechanicDispatchResult {
  return dispatchMechanicInvocations(
    state,
    getMechanicSignalInvocations(state, signals),
    db,
  );
}

export function optionalClauseMarker(
  cardNumber: string,
): ClauseMarker | undefined {
  if (optionalClauseMarkers === undefined) {
    optionalClauseMarkers = buildOptionalClauseMarkers();
  }
  return optionalClauseMarkers.get(cardNumber);
}

let optionalClauseMarkers: Map<string, ClauseMarker> | undefined;

export function isClauseOpeningOptional(
  cardNumber: string,
  effect: unknown,
): boolean {
  if (openingOptionals === undefined) {
    openingOptionals = buildOpeningOptionals();
  }
  const opening = openingOptionals.get(cardNumber);
  return opening === undefined || opening.has(JSON.stringify(effect));
}

let openingOptionals: Map<string, Set<string>> | undefined;

function firstOptionalEffect(entry: unknown, depth = 0): unknown {
  if (entry === null || typeof entry !== "object" || depth > 64) {
    return undefined;
  }
  const node = entry as { kind?: unknown; effect?: unknown };
  if (node.kind === "optional") return node.effect;
  for (const value of Object.values(entry)) {
    const found = firstOptionalEffect(value, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function buildOpeningOptionals(): Map<string, Set<string>> {
  const opening = new Map<string, Set<string>>();
  for (const [, registry] of markerRegistries()) {
    for (const [cardNumber, entry] of registry) {
      const effect = firstOptionalEffect(entry);
      if (effect === undefined) continue;
      const known = opening.get(cardNumber) ?? new Set<string>();
      known.add(JSON.stringify(effect));
      opening.set(cardNumber, known);
    }
  }
  return opening;
}

function offersOptional(entry: unknown, depth = 0): boolean {
  if (entry === null || typeof entry !== "object" || depth > 64) return false;
  if ((entry as { kind?: unknown }).kind === "optional") return true;
  return Object.values(entry).some((value) => offersOptional(value, depth + 1));
}

function markerRegistries(): readonly (readonly [
  ClauseMarker,
  ReadonlyMap<string, unknown>,
])[] {
  return [
    ["[On Play]", onPlayPrograms],
    ["[On Block]", onBlockPrograms],
    ["[On K.O.]", onKoPrograms],
    ["[End of Your Turn]", onEndOfYourTurnPrograms],
    ["[Activate: Main]", activateMainPrograms],
    ["[When Attacking]", whenAttackingPrograms],
    ["[Main]", eventMainPrograms],
    ["[Counter]", counterEventPrograms],
    ["[Trigger]", triggerPrograms],
    ["[On Your Opponent's Attack]", onOpponentAttackPrograms],
  ];
}

function buildOptionalClauseMarkers(): Map<string, ClauseMarker> {
  const registries = markerRegistries();
  const found = new Map<string, Set<ClauseMarker>>();
  for (const [marker, registry] of registries) {
    for (const [cardNumber, entry] of registry) {
      if (!offersOptional(entry)) continue;
      const markers = found.get(cardNumber) ?? new Set<ClauseMarker>();
      markers.add(marker);
      found.set(cardNumber, markers);
    }
  }
  const resolved = new Map<string, ClauseMarker>();
  for (const [cardNumber, markers] of found) {
    if (markers.size !== 1) continue;
    const [marker] = markers;
    resolved.set(cardNumber, printedSpelling(cardNumber, marker!));
  }
  return resolved;
}

function printedSpelling(
  cardNumber: string,
  marker: ClauseMarker,
): ClauseMarker {
  if (marker !== "[On Your Opponent's Attack]") return marker;
  const printed = printedClauses(cardNumber);
  return printed.includes("[On Opponent's Attack]")
    ? "[On Opponent's Attack]"
    : marker;
}

export function getCharacterBattleStand(
  cardNumber: string,
): CharacterBattleStand | undefined {
  return st02CharacterBattleStands.get(cardNumber);
}
