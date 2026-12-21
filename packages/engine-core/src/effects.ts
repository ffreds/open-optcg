import {
  cards as defaultCardDatabase,
  cardAttributes,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  dispatchMechanicInvocations,
  getMechanicSignalInvocations,
  orderSimultaneous,
  getOnPlayMechanicProgram,
} from "./card-mechanics.js";

import {
  type MechanicInvocation,
  type MechanicPendingChoice,
} from "./mechanics.js";
import {
  forgetOncePerTurnUses,
  type CardInstance,
  type GameState,
  type PendingEffect,
} from "./model.js";

import {
  charactersArriveRested,
  effectsNegated,
  onPlayEffectsNegated,
} from "./static-abilities.js";

import { noOnPlay, runOnPlayHandler } from "./on-play-handlers.js";

import {
  EFFECT_RESOLVERS,
  type EffectResolver,
} from "./resolve-effect/index.js";
export {
  onPlayHandlerCards,
  hasOnPlayHandler,
  runOnPlayHandler,
} from "./on-play-handlers.js";
export {
  applyAfterRest,
  createEnelSearch,
  createOnEndOfYourTurnResult,
  createOnKoEffect,
  createOnKoResult,
  createOnStartOfYourTurnResult,
  createPuddingSearch,
  createSupernovaSearch,
  createTriggerResult,
  fieldStrawHatCount,
  restEffect,
  runEndOfTurnProgram,
  searchBigMomTopThree,
  searchImpelDownTopThree,
  searchTopFive,
  triggerPerona,
} from "./effect-factories.js";
export { getEffectOptions, hiddenPickPosition } from "./effect-option-list.js";

export interface OnPlayResult {
  pending: PendingEffect | null;
  events: PublicEvent[];
}

export function placeCharacter(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  rested = false,
  db: CardDatabase = defaultCardDatabase,
): OnPlayResult {
  const player = state.players[playerId];
  rested = rested || charactersArriveRested(state, playerId, db);
  if (player.board.length >= 5) {
    return {
      pending: {
        kind: "character-area-replacement",
        playerId,
        sourceCardNumber: card.cardNumber,
        sourceInstanceId: card.instanceId,
        eligibleInstanceIds: player.board.map(
          (character) => character.instanceId,
        ),
        card,
        rested,
      },
      events: [],
    };
  }
  forgetOncePerTurnUses(state, card.instanceId);
  player.board.push({
    ...card,
    rested,
    playedTurn: state.turn,
    attachedDon: [],
    powerModifiers: [],
  });
  const onPlay = createOnPlayEffect(state, playerId, card, db);
  return {
    pending: onPlay.pending,
    events: [
      {
        type: "card-played",
        playerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
      },
      ...onPlay.events,
    ],
  };
}

export function mechanicPendingEffect(
  invocation: MechanicInvocation,
  choice: MechanicPendingChoice,
  continuations: MechanicInvocation[],
  endOfTurn = false,
  // Controller who clicked [Activate: Main]; distinct from playerId because a later step can prompt the opponent.
  activatedBy?: PlayerId,
): PendingEffect {
  return {
    kind: "mechanic-choice",
    playerId:
      (choice.kind === "cards" ||
      choice.kind === "choice" ||
      choice.kind === "optional" ||
      choice.kind === "order-to-bottom"
        ? choice.chooserPlayerId
        : undefined) ?? invocation.context.sourcePlayerId,
    sourceCardNumber: invocation.context.source.cardNumber,
    sourceInstanceId: invocation.context.source.instanceId,
    choice,
    ...(continuations.length > 0 ? { continuations } : {}),
    ...(endOfTurn ? { endOfTurn: true as const } : {}),
    ...(activatedBy ? { activatedBy } : {}),
  };
}

export const leaderInstanceId = (playerId: PlayerId): string =>
  `${playerId}-leader`;
export const opponentOf = (playerId: PlayerId): PlayerId =>
  playerId === "p1" ? "p2" : "p1";

export const isSlash = (cardNumber: string, db: CardDatabase): boolean =>
  cardAttributes(db.require(cardNumber)).includes("Slash");

export const effectSource = (effect: {
  sourceCardNumber: string;
  sourceInstanceId: string;
}): CardInstance => ({
  instanceId: effect.sourceInstanceId,
  cardNumber: effect.sourceCardNumber,
});

export function drawCards(
  state: GameState,
  playerId: PlayerId,
  count: number,
  sourceCardNumber?: string,
): PublicEvent[] {
  const player = state.players[playerId];
  let drawn = 0;
  while (drawn < count) {
    const card = player.deck.shift();
    if (!card) break;
    player.hand.push(card);
    drawn += 1;
  }
  return drawn > 0
    ? [
        {
          type: "cards-drawn",
          playerId,
          count: drawn,
          ...(sourceCardNumber ? { sourceCardNumber } : {}),
        },
      ]
    : [];
}

export function applyPowerModifier(
  state: GameState,
  playerId: PlayerId,
  targetInstanceId: string,
  amount: number,
  expiresAtTurn: number,
  source?: CardInstance,
): void {
  const modifier = {
    amount,
    expiresAtTurn,
    ...(source
      ? {
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
        }
      : {}),
  };
  const player = state.players[playerId];
  if (targetInstanceId === leaderInstanceId(playerId)) {
    player.leaderPowerModifiers.push(modifier);
    return;
  }
  const target = player.board.find(
    (card) => card.instanceId === targetInstanceId,
  );
  if (!target) throw new Error(`MISSING_POWER_TARGET: ${targetInstanceId}`);
  target.powerModifiers ??= [];
  target.powerModifiers.push(modifier);
}

export function queuePendingContinuations(
  state: GameState,
  invocations: readonly MechanicInvocation[],
): void {
  if (invocations.length === 0) return;
  state.pendingContinuations = [
    ...(state.pendingContinuations ?? []),
    ...invocations,
  ];
}

export function releaseDamageReactions(state: GameState): void {
  const held = state.pendingDamageReactions;
  if (!held) return;
  if (state.phase === "finished") {
    delete state.pendingDamageReactions;
    return;
  }
  if (
    state.phase === "trigger" ||
    state.pendingTrigger ||
    state.pendingBattleDamage ||
    state.pendingEffect
  ) {
    return;
  }
  delete state.pendingDamageReactions;
  queuePendingContinuations(state, held);
}

export function drainPendingContinuations(
  state: GameState,
  db: CardDatabase = defaultCardDatabase,
): PublicEvent[] {
  const events: PublicEvent[] = [];
  while (
    state.pendingContinuations &&
    state.pendingContinuations.length > 0 &&
    !state.pendingEffect &&
    !state.pendingTrigger
  ) {
    const next = state.pendingContinuations.shift()!;
    if ("program" in next || next.orderGroup !== undefined) {
      const batch = [next];
      while (
        next.orderGroup !== undefined &&
        state.pendingContinuations[0] !== undefined &&
        state.pendingContinuations[0].orderGroup === next.orderGroup
      ) {
        batch.push(state.pendingContinuations.shift()!);
      }
      const queued = state.pendingContinuations.length;
      const dispatched = dispatchMechanicInvocations(state, batch, db);
      events.push(...dispatched.events);
      // Move continuations parked during dispatch from the tail to the head so they resolve before already-queued outer continuations.
      const parked = state.pendingContinuations.splice(queued);
      if (dispatched.continuations.length > 0 || parked.length > 0) {
        state.pendingContinuations.unshift(
          ...parked,
          ...dispatched.continuations,
        );
      }
      if (dispatched.pending && dispatched.invocation) {
        state.pendingEffect = mechanicPendingEffect(
          dispatched.invocation,
          dispatched.pending,
          [],
        );
      }
      continue;
    }
    const result = runOnPlayHandler(
      state,
      next.context.sourcePlayerId,
      next.context.source,
      db,
    );
    events.push(...result.events);
    state.pendingEffect = result.pending;
  }
  if (state.pendingContinuations?.length === 0) {
    delete state.pendingContinuations;
  }
  return events;
}

export function createOnPlayEffect(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase = defaultCardDatabase,
): OnPlayResult {
  if (effectsNegated(state, source.instanceId)) {
    return noOnPlay();
  }
  const onPlayNegated = onPlayEffectsNegated(state, playerId, db);
  const watchers = getMechanicSignalInvocations(
    state,
    [{ kind: "card-played", card: source, playerId }],
    true,
    db,
    false,
  );
  const mechanicProgram = onPlayNegated
    ? undefined
    : getOnPlayMechanicProgram(source.cardNumber);
  if (mechanicProgram) {
    const dispatched = dispatchMechanicInvocations(
      state,
      orderSimultaneous(state, [
        {
          context: { sourcePlayerId: playerId, source },
          program: mechanicProgram,
        },
        ...watchers,
      ]),
      db,
    );
    return {
      pending:
        dispatched.pending && dispatched.invocation
          ? mechanicPendingEffect(
              dispatched.invocation,
              dispatched.pending,
              dispatched.continuations,
            )
          : null,
      events: dispatched.events,
    };
  }
  const own = onPlayNegated
    ? noOnPlay()
    : runOnPlayHandler(state, playerId, source, db);
  if (own.pending) {
    queuePendingContinuations(state, watchers);
    return own;
  }
  if (watchers.length === 0) return own;
  const dispatched = dispatchMechanicInvocations(state, watchers, db);
  return {
    pending:
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
          )
        : null,
    events: [...own.events, ...dispatched.events],
  };
}

const KEEPS_EFFECT_PENDING: ReadonlySet<PendingEffect["kind"]> = new Set([
  "character-area-replacement",
  "p105-life-cost",
  "st35-attack-cost",
  "reduce-cost",
  "replacement-choice",
  "mechanic-choice",
  "return-own-for-free-play",
  "slave-arrow-cost",
  "grant-prisoner-blocker",
]);

export function resolveEffect(
  state: GameState,
  optionId: string,
  db: CardDatabase = defaultCardDatabase,
): PublicEvent[] {
  const effect = state.pendingEffect;
  if (!effect) throw new Error("NO_PENDING_EFFECT");
  if (!KEEPS_EFFECT_PENDING.has(effect.kind)) state.pendingEffect = null;
  const resolve = EFFECT_RESOLVERS[effect.kind] as EffectResolver<
    PendingEffect["kind"]
  >;
  return resolve({ state, effect, optionId, db });
}
