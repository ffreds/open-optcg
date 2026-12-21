import { returnDonToDeck } from "../don.js";
import { drawCards, effectSource } from "../effects.js";
import { addToLife } from "../life.js";
import { leaderEffectsNegated } from "../static-abilities.js";
import { type GameState } from "../model.js";
import { type EffectContext } from "./context.js";

export function markHandTrashedByEffect(
  state: GameState,
  playerId: PlayerId,
): void {
  state.handTrashedByEffectOnTurn = {
    ...state.handTrashedByEffectOnTurn,
    [playerId]: state.turn,
  };
}
import { type CardDatabase } from "@one-piece-sim/cards";
import { type PlayerId, type PublicEvent } from "@one-piece-sim/protocol";

export function resolveSt34Discard({
  state,
  effect,
  optionId,
}: EffectContext<"st34-discard">): PublicEvent[] {
  if (optionId === "skip") return [];
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [discard] = player.hand.splice(handIndex, 1);
  if (!discard) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  player.trash.push(discard);
  if (effect.after === "perospero") {
    state.pendingEffect = {
      kind: "st34-guess-cost",
      playerId: effect.playerId,
      targetPlayerId: effect.targetPlayerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      outcome: "perospero",
      resumePhase: "main",
      resumePlayerId: effect.playerId,
    };
    return [];
  }
  const events: PublicEvent[] = [];
  returnDonToDeck(state, effect.playerId, 4, effectSource(effect), events);
  const life = player.deck.shift();
  if (life) {
    events.push(
      ...addToLife(state, effect.playerId, life, {
        from: "deck",
        sourceCardNumber: effect.sourceCardNumber,
      }),
    );
  }
  const eligibleInstanceIds = state.players[effect.targetPlayerId].board.map(
    (card) => card.instanceId,
  );
  if (eligibleInstanceIds.length > 0) {
    state.pendingEffect = {
      kind: "set-base-power-zero",
      playerId: effect.playerId,
      targetPlayerId: effect.targetPlayerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      eligibleInstanceIds,
      expiresAtTurn: state.turn,
    };
  }
  return events;
}

export function navyHandTrashDraws(
  state: GameState,
  playerId: PlayerId,
  sourceCardNumber: string,
  db: CardDatabase,
): number {
  return state.players[playerId].leaderCardNumber === "OP12-040" &&
    !leaderEffectsNegated(state, playerId) &&
    db.require(sourceCardNumber).types.includes("Navy")
    ? 1
    : 0;
}

export function resolveNavyDiscard({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"navy-discard">): PublicEvent[] {
  if (optionId === "skip") {
    if (!effect.optional) throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
    return [];
  }
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [discard] = player.hand.splice(handIndex, 1);
  if (!discard) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  player.trash.push(discard);
  markHandTrashedByEffect(state, effect.playerId);
  // navy-discard is reused by non-{Navy} cards (e.g. OP13-076, OP15-078), so Leader draw must check sourceCardNumber traits.
  const leaderDrawCount =
    (effect.leaderDrawCount ?? 0) +
    navyHandTrashDraws(state, effect.playerId, effect.sourceCardNumber, db);
  const events: PublicEvent[] = [];
  if (effect.remaining > 1 && player.hand.length > 0) {
    state.pendingEffect = {
      ...effect,
      eligibleInstanceIds: player.hand.map((card) => card.instanceId),
      remaining: effect.remaining - 1,
      optional: false,
      leaderDrawCount,
    };
    return events;
  }
  // OP12-047's trash pays to look at top 5, so any triggered draw must wait until after the look/search finishes.
  const searchFollows =
    effect.sourceCardNumber === "OP12-047" && effect.after.kind === "none";
  if (!searchFollows) {
    events.push(
      ...drawCards(
        state,
        effect.playerId,
        leaderDrawCount,
        effect.sourceCardNumber,
      ),
    );
  }
  if (effect.after.kind === "draw") {
    events.push(
      ...drawCards(
        state,
        effect.playerId,
        effect.after.count,
        effect.sourceCardNumber,
      ),
    );
  } else if (
    effect.after.kind === "bottom-deck" &&
    effect.after.eligibleInstanceIds.length > 0
  ) {
    state.pendingEffect = {
      kind: "bottom-deck-character",
      playerId: effect.playerId,
      targetPlayerId: effect.after.targetPlayerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      eligibleInstanceIds: effect.after.eligibleInstanceIds,
      remaining: effect.after.remaining,
      ...(effect.resumePhase ? { resumePhase: effect.resumePhase } : {}),
      ...(effect.resumePlayerId
        ? { resumePlayerId: effect.resumePlayerId }
        : {}),
    };
  } else if (
    effect.after.kind === "prevent-attack" &&
    effect.after.eligibleInstanceIds.length > 0
  ) {
    state.pendingEffect = {
      kind: "prevent-attack",
      playerId: effect.playerId,
      targetPlayerId: effect.after.targetPlayerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      eligibleInstanceIds: effect.after.eligibleInstanceIds,
      remaining: effect.after.remaining,
      expiresAtTurn: effect.after.expiresAtTurn,
      ...(effect.resumePhase ? { resumePhase: effect.resumePhase } : {}),
      ...(effect.resumePlayerId
        ? { resumePlayerId: effect.resumePlayerId }
        : {}),
    };
  } else if (
    effect.after.kind === "opponent-discard" &&
    state.players[effect.after.targetPlayerId].hand.length >= 6
  ) {
    const targetPlayer = state.players[effect.after.targetPlayerId];
    state.pendingEffect = {
      kind: "opponent-discard",
      playerId: effect.after.targetPlayerId,
      sourcePlayerId: effect.playerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      eligibleInstanceIds: targetPlayer.hand.map((card) => card.instanceId),
      resumePhase: "block",
      resumePlayerId: effect.after.targetPlayerId,
    };
    state.activePlayer = effect.after.targetPlayerId;
  } else if (searchFollows) {
    const revealed = player.deck.splice(0, 5);
    state.pendingEffect = {
      kind: "navy-search",
      ...(leaderDrawCount > 0 ? { drawAfter: leaderDrawCount } : {}),
      playerId: effect.playerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      revealed,
      eligibleInstanceIds: revealed
        .filter((card) => {
          const definition = db.require(card.cardNumber);
          return (
            definition.types.includes("Navy") && definition.name !== "Sengoku"
          );
        })
        .map((card) => card.instanceId),
      remaining: 2,
    };
  }
  if (!state.pendingEffect && effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return events;
}

export function resolveOpponentDiscard({
  state,
  effect,
  optionId,
}: EffectContext<"opponent-discard">): PublicEvent[] {
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [discard] = player.hand.splice(handIndex, 1);
  if (!discard) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  player.trash.push(discard);
  // Opponent-forced discard still counts as trashed "by an effect" (Bandai ST33-004 ruling 1).
  markHandTrashedByEffect(state, effect.playerId);
  const remaining = (effect.remaining ?? 1) - 1;
  const eligibleInstanceIds = effect.eligibleInstanceIds.filter(
    (candidate) => candidate !== optionId,
  );
  if (remaining > 0 && eligibleInstanceIds.length > 0) {
    state.pendingEffect = { ...effect, remaining, eligibleInstanceIds };
    return [];
  }
  state.phase = effect.resumePhase;
  state.activePlayer = effect.resumePlayerId;
  return [];
}

export function resolveBadMannersCounter({
  state,
  effect,
  optionId,
}: EffectContext<"bad-manners-counter">): PublicEvent[] {
  if (optionId === "skip") return [];
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [discard] = player.hand.splice(handIndex, 1);
  if (!discard || !state.activeAttack) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  player.trash.push(discard);
  state.activeAttack.counterPower += 3000;
  return [
    {
      type: "card-moved",
      playerId: effect.playerId,
      cardInstanceId: discard.instanceId,
      cardNumber: discard.cardNumber,
      from: "hand",
      to: "trash",
      sourceCardNumber: effect.sourceCardNumber,
    },
    {
      type: "counter-used",
      playerId: effect.playerId,
      cardNumber: effect.sourceCardNumber,
      power: 3000,
    },
  ];
}

export function resolveDiscardForLife({
  state,
  effect,
  optionId,
}:
  | EffectContext<"discard-for-life">
  | EffectContext<"discard-supernova-draw-two">): PublicEvent[] {
  if (optionId === "skip") {
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
    return [];
  }
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [discard] = player.hand.splice(handIndex, 1);
  if (!discard) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  player.trash.push({
    instanceId: discard.instanceId,
    cardNumber: discard.cardNumber,
  });
  if (effect.kind === "discard-supernova-draw-two") {
    return drawCards(state, effect.playerId, 2, effect.sourceCardNumber);
  }
  const life = player.deck.shift();
  const events = life
    ? addToLife(state, effect.playerId, life, {
        from: "deck",
        sourceCardNumber: effect.sourceCardNumber,
      })
    : [];
  if (effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return events;
}
