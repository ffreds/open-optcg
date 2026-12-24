import { leaderInstanceId } from "../board.js";
import { applyPowerModifier } from "../effects.js";
import { type EffectContext } from "./context.js";
import { type PublicEvent } from "@one-piece-sim/protocol";

export function resolveGrantPrisonerBlocker({
  state,
  effect,
  optionId,
}: EffectContext<"grant-prisoner-blocker">): PublicEvent[] {
  const events: PublicEvent[] = [];
  if (optionId !== "skip") {
    if (!effect.eligibleInstanceIds.includes(optionId)) {
      throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
    }
    const player = state.players[effect.playerId];
    let targetCardNumber: string;
    if (optionId === leaderInstanceId(effect.playerId)) {
      player.leaderBlockerUntilTurn = state.turn;
      targetCardNumber = player.leaderCardNumber;
    } else {
      const target = player.board.find((card) => card.instanceId === optionId);
      if (!target) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
      target.blockerUntilTurn = state.turn;
      targetCardNumber = target.cardNumber;
    }
    state.oncePerTurn.push(
      `${state.turn}:${effect.playerId}:${effect.sourceInstanceId}:buggy-blocker`,
    );
    // The grant outlasts Buggy: the log has to say so, or a Prisoner blocking
    // after Buggy has left the field reads as a [Blocker] from nowhere.
    events.push({
      type: "keyword-granted",
      playerId: effect.playerId,
      targetInstanceId: optionId,
      targetCardNumber,
      keyword: "Blocker",
      expiresAtTurn: state.turn,
      sourceCardNumber: effect.sourceCardNumber,
    });
  }
  state.pendingEffect = null;
  state.phase = "block";
  state.activePlayer = effect.resumePlayerId;
  return events;
}

export function resolvePreventRest({
  state,
  effect,
  optionId,
}: EffectContext<"prevent-rest">): PublicEvent[] {
  if (optionId === "skip") return [];
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const target = state.players[effect.targetPlayerId].board.find(
    (card) => card.instanceId === optionId,
  );
  if (!target) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  target.cannotRestUntilTurn = effect.expiresAtTurn;
  target.cannotRestSourceCardNumber = effect.sourceCardNumber;
  return [
    {
      type: "rest-prevented",
      playerId: effect.targetPlayerId,
      targetInstanceId: target.instanceId,
      targetCardNumber: target.cardNumber,
      expiresAtTurn: effect.expiresAtTurn,
      sourceCardNumber: effect.sourceCardNumber,
    },
  ];
}

export function resolveSt34PowerBoost({
  state,
  effect,
  optionId,
}: EffectContext<"st34-power-boost">): PublicEvent[] {
  if (optionId === "skip") return [];
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  applyPowerModifier(
    state,
    effect.playerId,
    optionId,
    effect.amount,
    effect.expiresAtTurn,
    {
      instanceId: effect.sourceInstanceId,
      cardNumber: effect.sourceCardNumber,
    },
  );
  return [
    {
      type: "power-changed",
      playerId: effect.playerId,
      targetInstanceId: optionId,
      amount: effect.amount,
      expiresAtTurn: effect.expiresAtTurn,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
    },
  ];
}
