import { fieldDonCount, returnDonToDeck } from "../don.js";
import {
  applyAfterRest,
  createOnKoResult,
  drawCards,
  effectSource,
  mechanicPendingEffect,
  triggerPerona,
} from "../effects.js";
import { dispatchMechanicInvocations } from "../card-mechanics.js";
import { addBasePowerSetter } from "../mechanic-conditions.js";
import { replacementCostEffect } from "../mechanics.js";
import { currentPower } from "../queries.js";
import {
  applyRosinanteLifeProtection,
  knockOut,
  replacementKey,
  replacementOptionsFor,
} from "../removal.js";
import {
  registeredReplacementOptions,
  replacementHandPayers,
  replacementProtector,
} from "../mechanics-replacements.js";
import { replacementPrograms } from "../mechanics/index.js";
import { type EffectContext } from "./context.js";
import { type PublicEvent } from "@one-piece-sim/protocol";

export function resolveKoCharacter({
  state,
  effect,
  optionId,
  db,
}:
  | EffectContext<"ko-character">
  | EffectContext<"rest-character">): PublicEvent[] {
  if (optionId === "skip") {
    if (effect.kind === "rest-character") {
      return applyAfterRest(state, effect.playerId, effect.afterRest);
    }
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
    return [];
  }

  if (
    !effect.eligibleInstanceIds.includes(optionId) &&
    !(
      effect.kind === "ko-character" &&
      (optionId.startsWith("rosinante:") ||
        optionId.startsWith("vergo:") ||
        optionId.startsWith("handtrash045:") ||
        optionId.startsWith("mechanic:"))
    )
  ) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const targetPlayer = state.players[effect.targetPlayerId];
  const targetIndex = targetPlayer.board.findIndex(
    (card) => card.instanceId === optionId,
  );
  if (effect.kind === "rest-character") {
    const card = targetPlayer.board[targetIndex];
    if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
    card.rested = true;
    const events: PublicEvent[] = [
      {
        type: "character-rested",
        playerId: effect.targetPlayerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
        sourceCardNumber: effect.sourceCardNumber,
      },
    ];
    events.push(...triggerPerona(state, effect.playerId));
    const remaining = (effect.remaining ?? 1) - 1;
    const eligibleInstanceIds = effect.eligibleInstanceIds.filter(
      (instanceId) => instanceId !== optionId,
    );
    if (remaining > 0 && eligibleInstanceIds.length > 0) {
      state.pendingEffect = { ...effect, remaining, eligibleInstanceIds };
    } else {
      events.push(...applyAfterRest(state, effect.playerId, effect.afterRest));
    }
    return events;
  }
  if (optionId.startsWith("rosinante:")) {
    const [, protectedId] = optionId.split(":");
    if (!protectedId || !effect.eligibleInstanceIds.includes(protectedId)) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    const events = applyRosinanteLifeProtection(state, effect.targetPlayerId);
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
    return events;
  }
  if (optionId.startsWith("vergo:")) {
    const [, protectedId, vergoId] = optionId.split(":");
    if (!protectedId || !vergoId) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    const vergo = targetPlayer.board.find(
      (card) => card.instanceId === vergoId && card.cardNumber === "OP14-061",
    );
    if (!vergo || fieldDonCount(state, effect.targetPlayerId) < 1) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    const events: PublicEvent[] = [];
    returnDonToDeck(state, effect.targetPlayerId, 1, vergo, events);
    state.oncePerTurn.push(
      replacementKey(state, effect.targetPlayerId, vergo.instanceId),
    );
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
    return events;
  }
  if (optionId.startsWith("handtrash045:")) {
    const [, protectedId, kyoId] = optionId.split(":");
    if (!protectedId || !kyoId) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    if (
      !targetPlayer.board.some(
        (card) => card.instanceId === kyoId && card.cardNumber === "OP17-045",
      ) ||
      targetPlayer.hand.length < 2
    ) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    state.pendingEffect = {
      kind: "hand-trash-replacement",
      playerId: effect.targetPlayerId,
      sourceCardNumber: "OP17-045",
      sourceInstanceId: kyoId,
      eligibleInstanceIds: targetPlayer.hand.map((card) => card.instanceId),
      remaining: 2,
      ...(effect.resumePhase ? { resumePhase: effect.resumePhase } : {}),
      ...(effect.resumePlayerId
        ? { resumePlayerId: effect.resumePlayerId }
        : {}),
    };
    state.activePlayer = effect.targetPlayerId;
    return [];
  }
  if (optionId.startsWith("mechanic:")) {
    const [, threatenedId, protectorId] = optionId.split(":");
    if (!protectorId || !threatenedId) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    const protector = replacementProtector(
      state,
      effect.targetPlayerId,
      protectorId,
    );
    const entry = protector && replacementPrograms.get(protector.cardNumber);
    if (!protector || !entry) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    if (entry.oncePerTurn) {
      state.oncePerTurn.push(
        replacementKey(state, effect.targetPlayerId, protector.instanceId),
      );
    }
    if (
      entry.cost.kind === "trash-self" ||
      entry.cost.kind === "trash-self-and-draw"
    ) {
      const protectorIndex = targetPlayer.board.findIndex(
        (card) => card.instanceId === protector.instanceId,
      );
      const [trashed] = targetPlayer.board.splice(protectorIndex, 1);
      if (!trashed) throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
      targetPlayer.restedDon.push(...(trashed.attachedDon ?? []));
      targetPlayer.trash.push({
        instanceId: trashed.instanceId,
        cardNumber: trashed.cardNumber,
      });
      const drawn =
        entry.cost.kind === "trash-self-and-draw"
          ? drawCards(
              state,
              effect.targetPlayerId,
              entry.cost.draw,
              protector.cardNumber,
            )
          : [];
      if (effect.resumePhase && effect.resumePlayerId) {
        state.phase = effect.resumePhase;
        state.activePlayer = effect.resumePlayerId;
      }
      return drawn;
    }
    if (entry.cost.kind === "ko-self") {
      const removed = knockOut(
        state,
        effect.targetPlayerId,
        protector.instanceId,
        protector.cardNumber,
      );
      if (!removed) throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
      const koEvents = [...removed.events];
      const onKo = createOnKoResult(
        state,
        effect.targetPlayerId,
        // Pass whole board entry: [DON!! xN] on [On K.O.] (OP14-051) reads DON!! still attached to this object.
        removed.card,
        effect.resumePlayerId ?? effect.playerId,
        db,
      );
      koEvents.push(...onKo.events);
      if (onKo.pending) {
        state.pendingEffect = onKo.pending;
        state.phase = "main";
        state.activePlayer = onKo.pending.playerId;
      } else if (effect.resumePhase && effect.resumePlayerId) {
        state.phase = effect.resumePhase;
        state.activePlayer = effect.resumePlayerId;
      }
      return koEvents;
    }
    if (entry.cost.kind !== "trash-from-hand") {
      const dispatched = dispatchMechanicInvocations(
        state,
        [
          {
            context: {
              sourcePlayerId: effect.targetPlayerId,
              source: protector,
            },
            program: {
              effect: replacementCostEffect(
                { protector, entry },
                true,
                `replacement-${protector.instanceId}`,
              ),
            },
            // Bind both protector and threatened card under replacementCostEffect's expected names (e.g. ST30-011 vs OP05-001).
            bindings: {
              [`replacement-${protector.instanceId}`]: [protector.instanceId],
              [`replacement-${protector.instanceId}-threatened`]: [
                threatenedId,
              ],
            },
          },
        ],
        db,
      );
      if (dispatched.pending && dispatched.invocation) {
        state.pendingEffect = mechanicPendingEffect(
          dispatched.invocation,
          dispatched.pending,
          dispatched.continuations,
        );
        if (effect.resumePhase && effect.resumePlayerId) {
          state.pendingEffectResume = {
            phase: effect.resumePhase,
            playerId: effect.resumePlayerId,
          };
        }
        state.activePlayer = effect.targetPlayerId;
      } else if (effect.resumePhase && effect.resumePlayerId) {
        state.phase = effect.resumePhase;
        state.activePlayer = effect.resumePlayerId;
      }
      return dispatched.events;
    }
    const payers = replacementHandPayers(
      state,
      effect.targetPlayerId,
      protector,
      entry.cost.match,
      db,
    );
    if (payers.length < entry.cost.count) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    state.pendingEffect = {
      kind: "hand-trash-replacement",
      playerId: effect.targetPlayerId,
      sourceCardNumber: protector.cardNumber,
      sourceInstanceId: protector.instanceId,
      eligibleInstanceIds: payers.map((card) => card.instanceId),
      remaining: entry.cost.count,
      ...(effect.resumePhase ? { resumePhase: effect.resumePhase } : {}),
      ...(effect.resumePlayerId
        ? { resumePlayerId: effect.resumePlayerId }
        : {}),
    };
    state.activePlayer = effect.targetPlayerId;
    return [];
  }
  const threatened = targetPlayer.board.find(
    (card) => card.instanceId === optionId,
  );
  if (threatened) {
    const replacements = [
      ...replacementOptionsFor(
        state,
        effect.playerId,
        effect.targetPlayerId,
        threatened,
        optionId,
        db,
      ),
      ...registeredReplacementOptions(
        state,
        effect.playerId,
        effect.targetPlayerId,
        threatened,
        optionId,
        db,
      ),
    ];
    if (replacements.length > 0) {
      state.pendingEffect = {
        kind: "replacement-choice",
        playerId: effect.targetPlayerId,
        sourcePlayerId: effect.playerId,
        targetInstanceId: optionId,
        sourceCardNumber: effect.sourceCardNumber,
        sourceInstanceId: effect.sourceInstanceId,
        options: replacements,
        ...(effect.resumePhase ? { resumePhase: effect.resumePhase } : {}),
        ...(effect.resumePlayerId
          ? { resumePlayerId: effect.resumePlayerId }
          : {}),
      };
      state.activePlayer = effect.targetPlayerId;
      return [];
    }
  }
  const removed = knockOut(
    state,
    effect.targetPlayerId,
    optionId,
    effect.sourceCardNumber,
  );
  if (!removed) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  const card = {
    instanceId: removed.card.instanceId,
    cardNumber: removed.card.cardNumber,
  };
  const onKo = createOnKoResult(
    state,
    effect.targetPlayerId,
    card,
    effect.resumePlayerId ?? effect.playerId,
    db,
  );
  if (onKo.pending) {
    // Mechanic [On K.O.] choices lack a resume target: restore battle unless a battler was K.O.'d, else turn player's Main Phase.
    const battle = state.activeAttack;
    const battleGoesOn =
      onKo.pending.kind === "mechanic-choice" &&
      battle !== null &&
      battle.targetInstanceId !== card.instanceId &&
      battle.attackerInstanceId !== card.instanceId &&
      effect.resumePhase !== undefined &&
      effect.resumePlayerId !== undefined;
    if (onKo.pending.kind === "mechanic-choice") {
      state.pendingEffectResume ??= battleGoesOn
        ? { phase: effect.resumePhase!, playerId: effect.resumePlayerId! }
        : { phase: "main", playerId: state.turnPlayerId };
    }
    if (!battleGoesOn) state.activeAttack = null;
    state.pendingEffect = onKo.pending;
    state.phase = "main";
    // Use onKo.pending.playerId, not effect.targetPlayerId: cards like OP17-053 let the opponent choose.
    state.activePlayer = onKo.pending.playerId;
  } else if (state.activeAttack?.targetInstanceId === card.instanceId) {
    const attackerPlayerId = state.activeAttack.attackerPlayerId;
    state.activeAttack = null;
    state.phase = "main";
    state.activePlayer = attackerPlayerId;
  } else if (effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return [...removed.events, ...onKo.events];
}

export function resolveSt34DonMinusKo({
  state,
  effect,
  optionId,
}: EffectContext<"st34-don-minus-ko">): PublicEvent[] {
  if (optionId === "skip") {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
    return [];
  }
  if (optionId === "apply" && effect.eligibleInstanceIds.length === 0) {
    const events: PublicEvent[] = [];
    returnDonToDeck(state, effect.playerId, 1, effectSource(effect), events);
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
    return events;
  }
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const events: PublicEvent[] = [];
  returnDonToDeck(state, effect.playerId, 1, effectSource(effect), events);
  state.pendingEffect = {
    kind: "ko-character",
    playerId: effect.playerId,
    targetPlayerId: effect.targetPlayerId,
    sourceCardNumber: effect.sourceCardNumber,
    sourceInstanceId: effect.sourceInstanceId,
    eligibleInstanceIds: [optionId],
    resumePhase: effect.resumePhase,
    resumePlayerId: effect.resumePlayerId,
  };
  return events;
}

// Must use a base-power setter, not minus-power: base-power filters/swaps read it and rule 4-9-2-1 lets higher setters outrank 0.
export function resolveSetBasePowerZero({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"set-base-power-zero">): PublicEvent[] {
  if (optionId === "skip") return [];
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const written = addBasePowerSetter(
    state,
    optionId,
    { value: 0, expiresAtTurn: effect.expiresAtTurn },
    db,
  );
  if (!written) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  return [
    {
      type: "base-power-set",
      playerId: written.owner,
      targetInstanceId: optionId,
      basePower: 0,
      ...(written.outrankedBy === undefined
        ? {}
        : { outrankedBy: written.outrankedBy }),
      expiresAtTurn: effect.expiresAtTurn,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
    },
  ];
}

export function resolveReducePower({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"reduce-power">): PublicEvent[] {
  let changedTargetInstanceId: string | undefined;
  const amount = effect.applyAllAtOnce
    ? effect.amount * effect.remaining
    : effect.amount;
  if (optionId === "skip") {
    if (effect.afterKoPowerAtMost === undefined) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
      return [];
    }
  } else {
    const target = state.players[effect.targetPlayerId].board.find(
      (card) => card.instanceId === optionId,
    );
    if (!target) throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    target.powerModifiers ??= [];
    target.powerModifiers.push({
      amount,
      expiresAtTurn: effect.expiresAtTurn,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
    });
    changedTargetInstanceId = target.instanceId;
  }
  if (!effect.applyAllAtOnce && effect.remaining > 1) {
    state.pendingEffect = { ...effect, remaining: effect.remaining - 1 };
  } else if (effect.afterKoPowerAtMost !== undefined) {
    const eligibleInstanceIds = state.players[effect.targetPlayerId].board
      .filter(
        (card) =>
          currentPower(
            state,
            effect.targetPlayerId,
            card.instanceId,
            false,
            db,
          ) <= effect.afterKoPowerAtMost!,
      )
      .map((card) => card.instanceId);
    state.pendingEffect =
      eligibleInstanceIds.length > 0
        ? {
            kind: "ko-character",
            playerId: effect.playerId,
            targetPlayerId: effect.targetPlayerId,
            sourceCardNumber: effect.sourceCardNumber,
            sourceInstanceId: effect.sourceInstanceId,
            eligibleInstanceIds,
            resumePhase: effect.resumePhase,
            resumePlayerId: effect.resumePlayerId,
          }
        : null;
    if (!state.pendingEffect) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
  } else {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return changedTargetInstanceId
    ? [
        {
          type: "power-changed",
          playerId: effect.targetPlayerId,
          targetInstanceId: changedTargetInstanceId,
          amount,
          expiresAtTurn: effect.expiresAtTurn,
          sourceCardNumber: effect.sourceCardNumber,
          sourceInstanceId: effect.sourceInstanceId,
        },
      ]
    : [];
}
