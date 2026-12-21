import {
  applyMechanicReactions,
  getMechanicSignalInvocations,
  getTriggerMechanicProgram,
} from "../card-mechanics.js";
import { type MechanicInvocation } from "../mechanics.js";
import {
  createSupernovaSearch,
  createTriggerResult,
  placeCharacter,
} from "../effects.js";
import { opponentOf } from "../board.js";
import { bankDamagedLifeCard } from "../life.js";
import { addPowerModifier, resumeAfterTrigger } from "../pending.js";
import { knockOut, replacementOptionsFor } from "../removal.js";
import { registeredReplacementOptions } from "../mechanics-replacements.js";
import { type ActionContext } from "./context.js";

export function applyResolveTrigger({
  state,
  events,
  offered,
  db,
}: ActionContext<"resolve-trigger">): void {
  const trigger = state.pendingTrigger;
  const attack = state.activeAttack;
  if (!trigger) throw new Error("NO_PENDING_TRIGGER");
  const resume =
    trigger.resume ??
    (attack
      ? { phase: "main" as const, playerId: attack.attackerPlayerId }
      : undefined);
  if (!resume) throw new Error("NO_PENDING_TRIGGER");
  const opposingPlayerId = resume.playerId;
  const effectResumePhase = resume.phase === "counter" ? "main" : resume.phase;
  const player = state.players[trigger.playerId];
  let reactions: readonly MechanicInvocation[] = [];
  if (offered.optionId !== "skip") {
    // Activating reveals the Trigger card publicly; the prior card-revealed when the window opened was visibleTo the damaged player only.
    events.push({
      type: "card-revealed",
      playerId: trigger.playerId,
      cardNumber: trigger.card.cardNumber,
      sourceCardNumber: trigger.card.cardNumber,
    });
    if (getTriggerMechanicProgram(trigger.card.cardNumber)) {
      reactions = getMechanicSignalInvocations(state, [
        { kind: "trigger-activated", playerId: trigger.playerId },
      ]);
    } else {
      events.push(
        ...applyMechanicReactions(state, [
          { kind: "trigger-activated", playerId: trigger.playerId },
        ]).events,
      );
    }
  }
  if (offered.optionId === "skip") {
    events.push(
      ...bankDamagedLifeCard(state, trigger.playerId, trigger.card, db),
    );
    resumeAfterTrigger(state);
  } else if (getTriggerMechanicProgram(trigger.card.cardNumber)) {
    // Withhold pendingDamageReactions while pendingBattleDamage still owes a second Double Attack damage point (Bandai Q&A OP05-098#4).
    const held = state.pendingBattleDamage
      ? []
      : (state.pendingDamageReactions ?? []);
    if (held.length > 0) delete state.pendingDamageReactions;
    const triggered = createTriggerResult(
      state,
      trigger.playerId,
      trigger.card,
      db,
      reactions,
      held,
    );
    const relocated = [
      ...player.board,
      ...player.hand,
      ...player.trash,
      ...player.deck,
      ...player.life,
      ...(player.stage ? [player.stage] : []),
    ].some((card) => card.instanceId === trigger.card.instanceId);
    if (!relocated) {
      player.trash.push({
        instanceId: trigger.card.instanceId,
        cardNumber: trigger.card.cardNumber,
      });
    }
    events.push(...triggered.events);
    if (!trigger.resume) state.activeAttack = null;
    state.pendingTrigger = null;
    state.phase = resume.phase;
    state.activePlayer = triggered.pending?.playerId ?? trigger.playerId;
    state.pendingEffect = triggered.pending;
    if (triggered.pending) {
      state.pendingEffectResume = {
        phase: effectResumePhase,
        playerId: opposingPlayerId,
      };
    } else {
      state.activePlayer = opposingPlayerId;
    }
  } else if (["OP02-068", "OP11-061"].includes(trigger.card.cardNumber)) {
    const ownerId = (["p1", "p2"] as const).find((playerId) =>
      state.players[playerId].board.some(
        (card) => card.instanceId === offered.optionId,
      ),
    );
    if (!ownerId) {
      throw new Error(`MISSING_EFFECT_TARGET: ${offered.optionId}`);
    }
    const owner = state.players[ownerId];
    const targetIndex = owner.board.findIndex(
      (card) => card.instanceId === offered.optionId,
    );
    const [target] = owner.board.splice(targetIndex, 1);
    if (!target) throw new Error(`MISSING_EFFECT_TARGET: ${offered.optionId}`);
    owner.restedDon.push(...(target.attachedDon ?? []));
    const moved = {
      instanceId: target.instanceId,
      cardNumber: target.cardNumber,
    };
    if (trigger.card.cardNumber === "OP02-068") owner.hand.push(moved);
    else owner.deck.push(moved);
    player.trash.push(trigger.card);
    events.push({
      type: "card-moved",
      playerId: ownerId,
      cardInstanceId: target.instanceId,
      cardNumber: target.cardNumber,
      from: "board",
      to: trigger.card.cardNumber === "OP02-068" ? "hand" : "deck",
      ...(trigger.card.cardNumber === "OP02-068" ? {} : { position: "bottom" }),
      sourceCardNumber: trigger.card.cardNumber,
    });
    resumeAfterTrigger(state);
  } else if (
    trigger.card.cardNumber === "ST36-002" ||
    trigger.card.cardNumber === "P-088"
  ) {
    const attackerPlayerId = state.activeAttack?.attackerPlayerId;
    const placement = placeCharacter(
      state,
      trigger.playerId,
      trigger.card,
      false,
      db,
    );
    if (!trigger.resume) state.activeAttack = null;
    state.pendingTrigger = null;
    state.phase = resume.phase;
    state.activePlayer = trigger.playerId;
    state.pendingEffect = placement.pending;
    events.push(...placement.events);
    if (placement.pending && attackerPlayerId) {
      state.pendingEffectResume = {
        phase: "main",
        playerId: attackerPlayerId,
      };
    } else if (attackerPlayerId) {
      state.activePlayer = attackerPlayerId;
    }
  } else if (trigger.card.cardNumber === "OP11-079") {
    const drawn = player.deck.shift();
    if (drawn) {
      player.hand.push(drawn);
      events.push({
        type: "cards-drawn",
        playerId: trigger.playerId,
        count: 1,
      });
    }
    player.trash.push(trigger.card);
    resumeAfterTrigger(state);
  } else if (trigger.card.cardNumber === "OP11-081") {
    player.activeDon.push(...player.donDeck.splice(0, 1));
    player.trash.push(trigger.card);
    resumeAfterTrigger(state);
  } else if (trigger.card.cardNumber === "OP10-109") {
    let drawn = 0;
    while (drawn < 2) {
      const card = player.deck.shift();
      if (!card) break;
      player.hand.push(card);
      drawn += 1;
    }
    if (drawn > 0) {
      events.push({
        type: "cards-drawn",
        playerId: trigger.playerId,
        count: drawn,
      });
    }
    player.trash.push({
      instanceId: trigger.card.instanceId,
      cardNumber: trigger.card.cardNumber,
    });
    if (!trigger.resume) state.activeAttack = null;
    state.pendingTrigger = null;
    state.phase = resume.phase;
    state.activePlayer = trigger.playerId;
    if (player.hand.length > 0) {
      state.pendingEffect = {
        kind: "draw-trash",
        playerId: trigger.playerId,
        sourceCardNumber: trigger.card.cardNumber,
        sourceInstanceId: trigger.card.instanceId,
        trashCount: 1,
        resumePhase: "main",
        resumePlayerId: opposingPlayerId,
      };
    } else {
      state.activePlayer = opposingPlayerId;
    }
  } else if (trigger.card.cardNumber === "OP12-113") {
    const koTargetId =
      offered.optionId === "activate" ? undefined : offered.optionId;
    // Use opponentOf(trigger.playerId), not opposingPlayerId: effect-damage triggers set resume.playerId to the controller, not the attacker.
    const opponentId = opponentOf(trigger.playerId);
    const opponent = state.players[opponentId];
    const koTarget = koTargetId
      ? opponent.board.find((card) => card.instanceId === koTargetId)
      : undefined;
    if (koTargetId && !koTarget) {
      throw new Error(`MISSING_EFFECT_TARGET: ${koTargetId}`);
    }
    player.hand.push({
      instanceId: trigger.card.instanceId,
      cardNumber: trigger.card.cardNumber,
    });
    const replacements = koTarget && [
      ...replacementOptionsFor(
        state,
        trigger.playerId,
        opponentId,
        koTarget,
        koTarget.instanceId,
        db,
      ),
      ...registeredReplacementOptions(
        state,
        trigger.playerId,
        opponentId,
        koTarget,
        koTarget.instanceId,
        db,
      ),
    ];
    if (koTarget && replacements && replacements.length > 0) {
      // Keep activePlayer on trigger.playerId to match all other ko-character replacement paths (do not switch to target's controller here).
      if (!trigger.resume) state.activeAttack = null;
      state.pendingTrigger = null;
      state.phase = resume.phase;
      state.activePlayer = trigger.playerId;
      state.pendingEffect = {
        kind: "ko-character",
        playerId: trigger.playerId,
        targetPlayerId: opponentId,
        sourceCardNumber: trigger.card.cardNumber,
        sourceInstanceId: trigger.card.instanceId,
        eligibleInstanceIds: [koTarget.instanceId],
        resumePhase: "main",
        resumePlayerId: opposingPlayerId,
      };
    } else {
      if (koTarget) {
        const removed = knockOut(
          state,
          opponentId,
          koTarget.instanceId,
          trigger.card.cardNumber,
        );
        if (removed) events.push(...removed.events);
      }
      resumeAfterTrigger(state);
    }
  } else if (trigger.card.cardNumber === "OP13-116") {
    player.trash.push({
      instanceId: trigger.card.instanceId,
      cardNumber: trigger.card.cardNumber,
    });
    const pending = createSupernovaSearch(
      state,
      trigger.playerId,
      trigger.card,
      true,
      db,
    );
    pending.resumePhase = "main";
    pending.resumePlayerId = opposingPlayerId;
    state.pendingEffect = pending;
    if (!trigger.resume) state.activeAttack = null;
    state.pendingTrigger = null;
    state.phase = resume.phase;
    state.activePlayer = trigger.playerId;
  } else if (trigger.card.cardNumber === "OP12-057") {
    player.trash.push(trigger.card);
    if (!trigger.resume) state.activeAttack = null;
    state.pendingTrigger = null;
    state.phase = resume.phase;
    state.activePlayer = trigger.playerId;
    state.pendingEffect = {
      kind: "navy-discard",
      playerId: trigger.playerId,
      sourceCardNumber: trigger.card.cardNumber,
      sourceInstanceId: trigger.card.instanceId,
      eligibleInstanceIds: player.hand.map((card) => card.instanceId),
      remaining: 1,
      optional: true,
      after: { kind: "draw", count: 1 },
      resumePhase: "main",
      resumePlayerId: opposingPlayerId,
    };
  } else if (trigger.card.cardNumber === "EB04-028") {
    const targetOwnerId = (["p1", "p2"] as const).find((playerId) =>
      state.players[playerId].board.some(
        (card) => card.instanceId === offered.optionId,
      ),
    );
    if (!targetOwnerId) throw new Error("MISSING_EFFECT_TARGET");
    const owner = state.players[targetOwnerId];
    const targetIndex = owner.board.findIndex(
      (card) => card.instanceId === offered.optionId,
    );
    const [target] = owner.board.splice(targetIndex, 1);
    if (!target) throw new Error("MISSING_EFFECT_TARGET");
    owner.restedDon.push(...(target.attachedDon ?? []));
    owner.hand.push({
      instanceId: target.instanceId,
      cardNumber: target.cardNumber,
    });
    player.trash.push(trigger.card);
    events.push({
      type: "event-activated",
      playerId: trigger.playerId,
      cardNumber: trigger.card.cardNumber,
    });
    resumeAfterTrigger(state);
  } else {
    player.trash.push(trigger.card);
    const amount =
      trigger.card.cardNumber === "OP04-016"
        ? -3000
        : trigger.card.cardNumber === "OP13-021"
          ? -2000
          : 1000;
    const targetPlayerId =
      trigger.card.cardNumber === "OP12-039"
        ? trigger.playerId
        : opposingPlayerId;
    addPowerModifier(
      state,
      targetPlayerId,
      offered.optionId,
      amount,
      state.turn,
      trigger.card,
    );
    events.push(
      {
        type: "event-activated",
        playerId: trigger.playerId,
        cardNumber: trigger.card.cardNumber,
      },
      {
        type: "power-changed",
        playerId: targetPlayerId,
        targetInstanceId: offered.optionId,
        amount,
        expiresAtTurn: state.turn,
        sourceCardNumber: trigger.card.cardNumber,
        sourceInstanceId: trigger.card.instanceId,
      },
    );
  }
  if (
    trigger.card.cardNumber === "OP04-016" ||
    trigger.card.cardNumber === "OP13-021" ||
    trigger.card.cardNumber === "OP12-039"
  ) {
    resumeAfterTrigger(state);
  }
}
