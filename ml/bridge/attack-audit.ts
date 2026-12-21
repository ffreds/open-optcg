import {
  applyAction,
  observe,
  toGameAction,
  type GameState,
} from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { isDoomedAttack } from "../../packages/agents/src/scorer/dominance.js";

export interface AttackAuditEntry {
  index: number;
  rule: boolean;
  fired: boolean;
  events: string[];
  reason?: string;
  attacker?: string;
}

const PLAIN = new Set([
  "attack-declared",
  "phase-changed",
  "battle-started",
  "attacker-rested",
]);

export function attackAudit(
  state: GameState,
  observation: GameObservation,
  offered: readonly LegalAction[] = observation.legalActions,
): AttackAuditEntry[] {
  const out: AttackAuditEntry[] = [];
  offered.forEach((action, index) => {
    if (action.type !== "attack" || action.attackerIsLeader) return;
    if ((action.counterShortfall ?? 1) !== 0) return;
    const attacker = observation.self.board.find(
      (card) => card.instanceId === action.attackerInstanceId,
    );
    const rule = isDoomedAttack(action, observation);
    let fired: boolean;
    let events: string[] = [];
    let reason: string | undefined;
    try {
      const result = applyAction(state, toGameAction(action, state.revision));
      events = result.events.map((event) => event.type);
      const battle = observe(result.state, state.activePlayer).activeBattle;
      const pendingForAttacker =
        result.state.activePlayer === state.activePlayer &&
        result.state.phase !== "main";
      const reasons = [
        events.some((type) => !PLAIN.has(type)) ? "events" : "",
        pendingForAttacker ? `pending:${result.state.phase}` : "",
        battle != null && battle.counterShortfall > 0 ? "now-lands" : "",
      ].filter(Boolean);
      fired = reasons.length > 0;
      if (fired) reason = reasons.join(",");
    } catch {
      // An attack the engine refuses to declare is not one the rule may prune.
      fired = true;
      reason = "threw";
    }
    out.push({
      index,
      rule,
      fired,
      events,
      ...(reason ? { reason } : {}),
      ...(attacker ? { attacker: attacker.cardNumber } : {}),
    });
  });
  return out;
}
