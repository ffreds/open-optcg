import {
  dispatchMechanicInvocations,
  getMechanicSignalInvocations,
  onBlockInvocation,
} from "../card-mechanics.js";
import { mechanicPendingEffect } from "../effects.js";
import { winsOnOpponentBlock } from "../static-abilities.js";
import { leaderInstanceId } from "../board.js";
import { retargetAttack } from "../model.js";
import { type ActionContext } from "./context.js";

export function applyBlock({
  state,
  events,
  activePlayer,
  offered,
  db,
}: ActionContext<"block">): void {
  const attack = state.activeAttack;
  if (!attack) throw new Error("NO_ACTIVE_ATTACK");
  if (offered.blockerInstanceId === leaderInstanceId(activePlayer)) {
    state.players[activePlayer].leaderRested = true;
    retargetAttack(attack, offered.blockerInstanceId);
    state.phase = "counter";
    events.push({
      type: "attack-blocked",
      playerId: activePlayer,
      blockerInstanceId: offered.blockerInstanceId,
    });
    if (winsOnOpponentBlock(state, attack.attackerPlayerId, db)) {
      state.phase = "finished";
      state.winner = attack.attackerPlayerId;
      state.activeAttack = null;
      events.push({
        type: "game-ended",
        winner: attack.attackerPlayerId,
        reason: "card-effect",
      });
      return;
    }
    const watchers = dispatchMechanicInvocations(
      state,
      getMechanicSignalInvocations(state, [
        { kind: "blocker-activated", playerId: activePlayer },
      ]),
      db,
    );
    events.push(...watchers.events);
    if (watchers.pending && watchers.invocation) {
      state.pendingEffect = mechanicPendingEffect(
        watchers.invocation,
        watchers.pending,
        watchers.continuations,
      );
      state.pendingEffectResume = { phase: "counter", playerId: activePlayer };
      state.phase = "main";
      state.activePlayer = attack.attackerPlayerId;
    }
  } else {
    const blocker = state.players[activePlayer].board.find(
      (card) => card.instanceId === offered.blockerInstanceId,
    );
    if (!blocker)
      throw new Error(`MISSING_BLOCKER: ${offered.blockerInstanceId}`);
    blocker.rested = true;
    retargetAttack(attack, blocker.instanceId);
    state.phase = "counter";
    events.push({
      type: "attack-blocked",
      playerId: activePlayer,
      blockerInstanceId: blocker.instanceId,
    });
    if (winsOnOpponentBlock(state, attack.attackerPlayerId, db)) {
      state.phase = "finished";
      state.winner = attack.attackerPlayerId;
      state.activeAttack = null;
      events.push({
        type: "game-ended",
        winner: attack.attackerPlayerId,
        reason: "card-effect",
      });
      return;
    }
    const watchers = dispatchMechanicInvocations(
      state,
      getMechanicSignalInvocations(state, [
        { kind: "blocker-activated", playerId: activePlayer },
      ]),
      db,
    );
    events.push(...watchers.events);
    const onBlock = onBlockInvocation(state, activePlayer, blocker);
    if (watchers.pending && watchers.invocation) {
      // Turn-player blocker-activated watchers resolve before defender's [On Block] (Q&A OP06-048 Q2).
      state.pendingEffect = mechanicPendingEffect(
        watchers.invocation,
        watchers.pending,
        onBlock
          ? [...watchers.continuations, onBlock.invocation]
          : watchers.continuations,
      );
      state.pendingEffectResume = { phase: "counter", playerId: activePlayer };
      state.phase = "main";
      state.activePlayer = attack.attackerPlayerId;
      if (onBlock) state.oncePerTurn.push(onBlock.oncePerTurnKey);
      return;
    }
    if (onBlock) {
      const dispatched = dispatchMechanicInvocations(
        state,
        [onBlock.invocation],
        db,
      );
      events.push(...dispatched.events);
      if (dispatched.pending && dispatched.invocation) {
        state.pendingEffect = mechanicPendingEffect(
          dispatched.invocation,
          dispatched.pending,
          dispatched.continuations,
        );
        state.pendingEffectResume = {
          phase: "counter",
          playerId: activePlayer,
        };
        state.phase = "main";
        state.activePlayer = activePlayer;
      }
      state.oncePerTurn.push(onBlock.oncePerTurnKey);
    }
  }
}
