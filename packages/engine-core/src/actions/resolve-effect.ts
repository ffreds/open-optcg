import { resolveEffect } from "../effects.js";
import { offerAttackReactions, resolveBattle } from "../battle.js";
import { handOverPendingEffect } from "../pending.js";
import { endTurn, kidLeaderEndOfTurnKey } from "../turn.js";
import { type ActionContext } from "./context.js";

export function applyResolveEffect({
  state,
  events,
  offered,
}: ActionContext<"resolve-effect">): void {
  const resolvedEffect = state.pendingEffect;
  const onOpponentAttackOffer = state.activeAttack?.onOpponentAttackPending;
  const leaderWatcherOffer = state.activeAttack?.leaderWatcherPending;
  // End-of-turn effect answers re-enter endTurn rather than completing it so remaining end-of-turn clauses can trigger.
  if (resolvedEffect?.kind === "kid-leader-end-turn") {
    state.oncePerTurn.push(
      kidLeaderEndOfTurnKey(state, resolvedEffect.playerId),
    );
  }
  const continuesEndTurn =
    resolvedEffect?.kind === "kid-leader-end-turn" ||
    resolvedEffect?.kind === "borsalino-end-turn" ||
    (resolvedEffect?.kind === "mechanic-choice" &&
      resolvedEffect.endOfTurn === true);
  events.push(...resolveEffect(state, offered.optionId));
  if (onOpponentAttackOffer) {
    if (offered.optionId !== "skip") {
      state.oncePerTurn.push(onOpponentAttackOffer.oncePerTurnKey);
    }
    if (state.activeAttack?.onOpponentAttackPending === onOpponentAttackOffer) {
      delete state.activeAttack.onOpponentAttackPending;
    }
  }
  if (leaderWatcherOffer) {
    if (offered.optionId !== "skip") {
      state.oncePerTurn.push(leaderWatcherOffer.oncePerTurnKey);
    }
    if (state.activeAttack?.leaderWatcherPending === leaderWatcherOffer) {
      delete state.activeAttack.leaderWatcherPending;
    }
  }
  if (
    (resolvedEffect?.kind === "battle-ko-replacement" ||
      resolvedEffect?.kind === "damage-replacement") &&
    !state.pendingEffect &&
    state.activeAttack
  ) {
    resolveBattle(state, events);
  }
  if (continuesEndTurn && !state.pendingEffect) endTurn(state, events);
  else if (
    continuesEndTurn &&
    state.pendingEffect?.kind === "mechanic-choice" &&
    state.pendingEffect.endOfTurn !== true
  ) {
    // Chained decisions raised inside an end-of-turn effect must inherit endOfTurn=true or resolving them drops back to Main Phase.
    state.pendingEffect.endOfTurn = true;
  }
  handOverPendingEffect(state);
  if (!state.pendingEffect && state.pendingEffectResume) {
    // Defer pendingEffectResume if game ended or a non-fromEffect pendingTrigger is open, or resume un-ends the game or drops the Trigger.
    const openTrigger =
      state.pendingTrigger && !state.pendingTrigger.fromEffect
        ? state.pendingTrigger
        : null;
    if (state.phase !== "finished" && openTrigger) {
      state.phase = "trigger";
      state.activePlayer = openTrigger.playerId;
    } else if (state.phase !== "finished") {
      state.phase = state.pendingEffectResume.phase;
      state.activePlayer = state.pendingEffectResume.playerId;
    }
    state.pendingEffectResume = null;
  }
  if (!state.pendingEffect && state.phase === "block" && state.activeAttack) {
    // Reset activePlayer to defenderPlayerId after attack reactions finish; attacker reactions leave activePlayer on the attacker.
    if (!offerAttackReactions(state, events, resolvedEffect)) {
      state.phase = "block";
      state.activePlayer = state.activeAttack.defenderPlayerId;
    }
  }
}
