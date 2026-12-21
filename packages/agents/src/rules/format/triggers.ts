import { heuristics, never, preferAmong } from "../heuristics.js";
import { opponentLeaderId, optionCard } from "../generic-policy.js";
import { characterCanStillAttack, opponentCanStillAttack } from "../combat.js";
import type { PolicyModule } from "../policy-module.js";

export function createDeadTriggerModule(): PolicyModule {
  return heuristics("dead-trigger", [
    never(
      "This Trigger is only a power debuff and the opponent has no attack left for it to blunt, so the card is worth more in hand.",
    )
      .when((t) => t.incomingLeaderAttacks === 0)
      .trigger((action, t) => {
        if (action.optionId === "skip") return false;
        const facts = t.facts(action.sourceCardNumber);
        return facts !== undefined && facts.rules.triggerIsDeadWeightDebuff;
      }),
  ]);
}

export function createTriggerDebuffTargetModule(): PolicyModule {
  return heuristics("trigger-debuff-target", [
    preferAmong(
      "Put the expiring debuff on a unit that still has an attack to make, not on one that has already swung.",
    ).trigger((action, t) => {
      const { targetInstanceId } = action;
      if (targetInstanceId === undefined) return false;
      const facts = t.facts(action.sourceCardNumber);
      if (facts?.rules.triggerIsDeadWeightDebuff !== true) return false;
      // Return -1 (not 0) for spent targets: rankAmong treats 0 as "no opinion" and drops the candidate from ranking.
      if (targetInstanceId === opponentLeaderId(t.observation)) {
        return t.observation.opponent.leader.rested ? -1 : 1;
      }
      const target = t.observation.opponent.board.find(
        (card) => card.instanceId === targetInstanceId,
      );
      if (!target) return false;
      return characterCanStillAttack(t.observation, target) ? 1 : -1;
    }),
  ]);
}

export function createMainDebuffTargetModule(): PolicyModule {
  return heuristics("main-debuff-target", [
    preferAmong(
      "Put the expiring debuff where an attack can read it: a rested body you may attack, or a Blocker that may step in front of one.",
    ).effect((action, t) => {
      const { observation } = t;
      if (observation.turnPlayer !== observation.viewer) return false;
      if (observation.activeBattle) return false;
      const power = action.modifiesPower;
      if (!power || power.amount >= 0 || !power.expiresThisTurn) return false;
      const option = optionCard(action);
      if (option?.owner !== "opponent" || option.zone !== "board") return false;
      const target = observation.opponent.board.find(
        (card) => card.instanceId === option.card.instanceId,
      );
      if (!target) return false;
      return target.rested || target.blocker ? 1 : -1;
    }),
  ]);
}

export function createDeadBuffTriggerModule(): PolicyModule {
  return heuristics("dead-buff-trigger", [
    never(
      "This Trigger is only a power boost that expires with this turn and nothing can attack again, so the card is worth more in hand.",
    )
      .when((t) => !opponentCanStillAttack(t.observation))
      .trigger((action) => {
        if (action.optionId === "skip") return false;
        return action.selfPowerForTheTurn === true;
      }),
  ]);
}

export function createInertTriggerModule(): PolicyModule {
  return heuristics("inert-trigger", [
    never(
      "This Trigger would select nothing, so activating it trashes the card and reveals it for no effect; declining keeps it in hand.",
    ).trigger((action) => {
      if (action.optionId === "skip") return false;
      return action.selectsNothing === true;
    }),
  ]);
}

const ATTACK_ONLY_GRANTS = new Set(["Unblockable", "Double Attack"]);

export function createDeadKeywordGrantModule(): PolicyModule {
  return heuristics("dead-keyword-grant", [
    never(
      "This keyword is read by an attack and expires at end of turn, and no attack this turn can read it.",
    )
      .when((t) => t.observation.phase === "main")
      .activate((action, t) => {
        const grants = action.grants;
        if (!grants?.expiresThisTurn) return false;
        if (!ATTACK_ONLY_GRANTS.has(grants.keyword)) return false;
        const canAttack = t.actions.some(
          (candidate) => candidate.type === "attack",
        );
        if (!canAttack) return true;
        if (grants.keyword !== "Unblockable") return false;
        return !t.observation.opponent.board.some(
          (card) =>
            card.blocker &&
            !card.rested &&
            (card.cannotRestUntilTurn ?? -1) < t.observation.turn,
        );
      }),
  ]);
}
