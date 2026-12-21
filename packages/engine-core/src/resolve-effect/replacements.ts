import {
  createOnKoResult,
  drawCards,
  mechanicPendingEffect,
  placeCharacter,
  resolveEffect,
} from "../effects.js";
import { dispatchMechanicInvocations } from "../card-mechanics.js";
import { replacementCostEffect, SOURCE_BINDING } from "../mechanics.js";
import { replacementPrograms } from "../mechanics/index.js";
import { replacementProtector } from "../mechanics-replacements.js";
import { type PendingEffect } from "../model.js";
import {
  applyRosinanteLifeProtection,
  knockOut,
  replacementKey,
} from "../removal.js";
import { type EffectContext } from "./context.js";
import { damageReplacementOption } from "../damage-replacement.js";
import { resumeMainAfterBattle } from "../pending.js";
import { markHandTrashedByEffect, navyHandTrashDraws } from "./discards.js";
import { type PublicEvent } from "@one-piece-sim/protocol";

export function resolveCharacterAreaReplacement({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"character-area-replacement">): PublicEvent[] {
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const boardIndex = player.board.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [trashed] = player.board.splice(boardIndex, 1);
  if (!trashed) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  player.restedDon.push(...(trashed.attachedDon ?? []));
  player.trash.push({
    instanceId: trashed.instanceId,
    cardNumber: trashed.cardNumber,
  });
  const placement = placeCharacter(
    state,
    effect.playerId,
    effect.card,
    effect.rested,
    db,
  );
  state.pendingEffect = placement.pending;
  return [
    {
      type: "character-trashed",
      playerId: effect.playerId,
      cardInstanceId: trashed.instanceId,
      cardNumber: trashed.cardNumber,
      reason: "character-area-limit",
    },
    ...placement.events,
  ];
}

export function resolveReplacementChoice({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"replacement-choice">): PublicEvent[] {
  const resume = (): void => {
    state.pendingEffect = null;
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    } else {
      state.activePlayer = effect.sourcePlayerId;
    }
  };
  if (optionId === "skip") {
    const removed = knockOut(
      state,
      effect.playerId,
      effect.targetInstanceId,
      effect.sourceCardNumber,
    );
    resume();
    if (!removed) return [];
    const koEvents = [...removed.events];
    const onKo = createOnKoResult(
      state,
      effect.playerId,
      removed.card,
      effect.resumePlayerId ?? effect.sourcePlayerId,
      db,
    );
    koEvents.push(...onKo.events);
    if (onKo.pending) state.pendingEffect = onKo.pending;
    return koEvents;
  }
  if (!effect.options.some((option) => option.optionId === optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const planted: PendingEffect = {
    kind: "ko-character",
    playerId: effect.sourcePlayerId,
    targetPlayerId: effect.playerId,
    sourceCardNumber: effect.sourceCardNumber,
    sourceInstanceId: effect.sourceInstanceId,
    eligibleInstanceIds: [effect.targetInstanceId],
    ...(effect.resumePhase ? { resumePhase: effect.resumePhase } : {}),
    ...(effect.resumePlayerId ? { resumePlayerId: effect.resumePlayerId } : {}),
  };
  state.pendingEffect = planted;
  const events = resolveEffect(state, optionId, db);
  // Replacement handlers don't clear pendingEffect; tear down planted if still set so source isn't re-prompted to K.O.
  if (state.pendingEffect === planted) resume();
  return events;
}

export function resolveHandTrashReplacement({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"hand-trash-replacement">): PublicEvent[] {
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [card] = player.hand.splice(handIndex, 1);
  if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  player.trash.push(card);
  markHandTrashedByEffect(state, effect.playerId);
  const leaderDrawCount =
    (effect.leaderDrawCount ?? 0) +
    navyHandTrashDraws(state, effect.playerId, effect.sourceCardNumber, db);
  const events: PublicEvent[] = [
    {
      type: "card-moved",
      playerId: effect.playerId,
      cardInstanceId: card.instanceId,
      cardNumber: card.cardNumber,
      from: "hand",
      to: "trash",
      sourceCardNumber: effect.sourceCardNumber,
    },
  ];
  if (effect.remaining > 1) {
    state.pendingEffect = {
      ...effect,
      eligibleInstanceIds: player.hand.map((candidate) => candidate.instanceId),
      remaining: effect.remaining - 1,
      leaderDrawCount,
    };
    return events;
  }
  events.push(
    ...drawCards(
      state,
      effect.playerId,
      leaderDrawCount,
      effect.sourceCardNumber,
    ),
  );
  if (effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return events;
}

export function resolveBattleKoReplacement({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"battle-ko-replacement">): PublicEvent[] {
  const mechanic = optionId.startsWith("mechanic:")
    ? (effect.mechanicOptions ?? []).find(
        (option) => option.optionId === optionId,
      )
    : undefined;
  if (optionId !== "apply" && optionId !== "skip" && !mechanic) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  // Declining returns [] because resolveBattle re-enters with koReplacementOffered set and performs the K.O.
  if (optionId === "skip") return [];
  const events: PublicEvent[] = [];
  if (mechanic) {
    const [, , protectorId] = optionId.split(":");
    const protector =
      protectorId === undefined
        ? undefined
        : replacementProtector(state, effect.playerId, protectorId);
    const entry = protector && replacementPrograms.get(protector.cardNumber);
    if (!protector || !entry) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    if (entry.oncePerTurn) {
      state.oncePerTurn.push(
        replacementKey(state, effect.playerId, protector.instanceId),
      );
    }
    const dispatched = dispatchMechanicInvocations(
      state,
      [
        {
          context: { sourcePlayerId: effect.playerId, source: protector },
          program: {
            // Must pass SOURCE_BINDING: ko-self and trash-self costs act on the card bound to SOURCE_BINDING.
            effect: replacementCostEffect(
              { protector, entry },
              true,
              SOURCE_BINDING,
            ),
          },
          bindings: {
            [`${SOURCE_BINDING}-threatened`]: [effect.targetInstanceId],
          },
        },
      ],
      db,
    );
    events.push(...dispatched.events);
    const attackerPlayerId = state.activeAttack?.attackerPlayerId;
    state.activeAttack = null;
    state.pendingTrigger = null;
    if (dispatched.pending && dispatched.invocation) {
      state.pendingEffect = mechanicPendingEffect(
        dispatched.invocation,
        dispatched.pending,
        dispatched.continuations,
      );
      if (attackerPlayerId) {
        state.pendingEffectResume = {
          phase: "main",
          playerId: attackerPlayerId,
        };
      }
      state.activePlayer = effect.playerId;
      return events;
    }
    if (attackerPlayerId) {
      state.phase = "main";
      state.activePlayer = attackerPlayerId;
    }
    return events;
  }
  events.push(...applyRosinanteLifeProtection(state, effect.playerId));
  const attackerPlayerId = state.activeAttack?.attackerPlayerId;
  state.activeAttack = null;
  state.pendingTrigger = null;
  if (attackerPlayerId) {
    state.phase = "main";
    state.activePlayer = attackerPlayerId;
  }
  return events;
}

// skip lets resolveBattle re-enter with damageReplacementOffered; paying cancels all battle damage, even [Double Attack] (EB05-052#2).
export function resolveDamageReplacement({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"damage-replacement">): PublicEvent[] {
  if (optionId === "skip") return [];
  const protectorId = effect.protectorInstanceIds.find(
    (instanceId) => damageReplacementOption(instanceId) === optionId,
  );
  const protector =
    protectorId === undefined
      ? undefined
      : state.players[effect.playerId].board.find(
          (card) => card.instanceId === protectorId,
        );
  if (!protector) throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  const dispatched = dispatchMechanicInvocations(
    state,
    [
      {
        context: { sourcePlayerId: effect.playerId, source: protector },
        program: {
          effect: {
            kind: "move",
            binding: SOURCE_BINDING,
            to: { player: "self", zone: "trash" },
            skipReplacements: true,
          },
        },
      },
    ],
    db,
  );
  const events = [...dispatched.events];
  const attackerPlayerId = state.activeAttack?.attackerPlayerId;
  resumeMainAfterBattle(state);
  if (dispatched.pending && dispatched.invocation) {
    state.pendingEffect = mechanicPendingEffect(
      dispatched.invocation,
      dispatched.pending,
      dispatched.continuations,
    );
    if (attackerPlayerId) {
      state.pendingEffectResume = { phase: "main", playerId: attackerPlayerId };
    }
    state.activePlayer = effect.playerId;
  }
  return events;
}
