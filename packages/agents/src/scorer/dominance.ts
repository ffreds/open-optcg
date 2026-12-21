import { isAsideCounter } from "../aside-counters.js";
import {
  damageReplacementCards,
  donCountReaders,
  leaderWatcherCards,
  onOpponentAttackCards,
  selfWhenRestedCards,
} from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { turnStart } from "./render.js";

const LEGACY_REST_ATTACK_TRIGGERS: ReadonlySet<string> = new Set([
  "ST32-003",
  "EB04-026",
]);
let restAttackTriggers: ReadonlySet<string> | undefined;
let oppAttackReactions: ReadonlySet<string> | undefined;
let ownLeaderWatchers: ReadonlySet<string> | undefined;

export function isDoomedAttack(
  action: LegalAction,
  observation: GameObservation,
): boolean {
  if (action.type !== "attack") return false;
  if (action.counterShortfall !== 0) return false;
  if (action.attackerIsLeader) {
    const leaderNum = observation.self.leader.cardNumber;
    if (leaderNum === "OP11-062") return false;
    const leaderFacts = observation.cardFacts[leaderNum];
    if (leaderFacts?.colors.includes("Green")) return false;
    const leaderClauses = leaderFacts?.rules.clauses;
    if (
      action.whenAttackingInert !== true &&
      leaderClauses?.some((clause) => clause.includes("When Attacking"))
    ) {
      return false;
    }
    ownLeaderWatchers ??= leaderWatcherCards();
    if (
      observation.self.board.some(
        (card) => !card.negated && ownLeaderWatchers!.has(card.cardNumber),
      ) ||
      (observation.self.stage !== null &&
        ownLeaderWatchers.has(observation.self.stage.cardNumber))
    ) {
      return false;
    }
    oppAttackReactions ??= onOpponentAttackCards();
    const oppHasReaction =
      oppAttackReactions.has(observation.opponent.leader.cardNumber) ||
      observation.opponent.board.some(
        (card) => !card.negated && oppAttackReactions!.has(card.cardNumber),
      ) ||
      (observation.opponent.stage !== null &&
        oppAttackReactions.has(observation.opponent.stage.cardNumber));
    return oppHasReaction;
  }
  const attacker = observation.self.board.find(
    (card) => card.instanceId === action.attackerInstanceId,
  );
  if (!attacker) return false;
  if (attacker.negated) return true;
  restAttackTriggers ??= new Set([
    ...selfWhenRestedCards(),
    ...LEGACY_REST_ATTACK_TRIGGERS,
  ]);
  if (restAttackTriggers.has(attacker.cardNumber)) return false;
  const clauses = observation.cardFacts[attacker.cardNumber]?.rules.clauses;
  if (!clauses) return false;
  return (
    action.whenAttackingInert === true ||
    !clauses.some((clause) => clause.includes("When Attacking"))
  );
}

export function isWastedCounter(
  action: LegalAction,
  observation: GameObservation,
): boolean {
  if (action.type !== "counter") return false;
  const battle = observation.activeBattle;
  if (!battle || battle.counterShortfall === 0) return false;
  let reachable = 0;
  for (const offered of observation.legalActions) {
    // Aside counters duplicate the same hand card onto another target, so skip them to avoid double-counting.
    if (offered.type === "pass" || isAsideCounter(offered)) continue;
    if (offered.type !== "counter" || offered.counterPower === undefined) {
      return false;
    }
    reachable += offered.counterPower;
  }
  return reachable < battle.counterShortfall;
}

let damageProtectors: ReadonlySet<string> | undefined;

export function isLethalCounterPass(
  action: LegalAction,
  observation: GameObservation,
): boolean {
  if (action.type !== "pass" || observation.phase !== "counter") return false;
  if (observation.self.lifeCount > 0) return false;
  const battle = observation.activeBattle;
  if (
    !battle ||
    battle.counterShortfall === 0 ||
    battle.targetInstanceId !== `${observation.viewer}-leader`
  ) {
    return false;
  }
  damageProtectors ??= damageReplacementCards();
  if (
    observation.self.board.some(
      (card) => !card.negated && damageProtectors!.has(card.cardNumber),
    )
  ) {
    return false;
  }
  let charReachable = 0;
  for (const offered of observation.legalActions) {
    if (offered.type === "pass" || isAsideCounter(offered)) continue;
    if (offered.type === "counter" && offered.counterPower !== undefined) {
      charReachable += offered.counterPower;
    } else if (
      offered.type === "activate-counter-event" &&
      offered.counterPower !== undefined &&
      offered.counterPower >= battle.counterShortfall
    ) {
      return true;
    }
  }
  return charReachable >= battle.counterShortfall;
}

const LEADER_BASE_POWER_PAYMENTS: Readonly<Record<string, number>> = {
  "ST26-005": 7000,
};

let readers: ReturnType<typeof donCountReaders> | undefined;

export function isSpentLeaderOverride(
  action: LegalAction,
  observation: GameObservation,
): boolean {
  if (action.type !== "resolve-effect") return false;
  if (action.option.kind !== "confirm" || action.option.choice !== "apply") {
    return false;
  }
  const value = LEADER_BASE_POWER_PAYMENTS[action.sourceCardNumber];
  const returned = action.cost?.returnsDon;
  if (value === undefined || !returned) return false;
  const { self, opponent, viewer, publicEvents } = observation;
  if (observation.turnPlayer !== viewer) return false;
  const leaderId = `${viewer}-leader`;
  const alreadyPaid = publicEvents
    .slice(turnStart(publicEvents, viewer))
    .some(
      (event) =>
        event.type === "base-power-set" &&
        event.targetInstanceId === leaderId &&
        event.sourceCardNumber === action.sourceCardNumber &&
        event.basePower === value,
    );
  if (!alreadyPaid) return false;
  if (self.activeDon + self.restedDon < returned) return false;
  readers ??= donCountReaders();
  const { reactions, ceilings, ramps, opponent: watching } = readers;
  if (
    reactions.has(self.leader.cardNumber) &&
    !self.leader.leaderReactionSpent
  ) {
    return false;
  }
  const inPlay = [
    ...self.board.map((card) => card.cardNumber),
    ...(self.stage ? [self.stage.cardNumber] : []),
  ];
  if (inPlay.some((card) => reactions.has(card))) return false;
  const held = [
    self.leader.cardNumber,
    ...inPlay,
    ...self.hand.map((card) => card.cardNumber),
  ];
  if (held.some((card) => ceilings.has(card))) return false;
  const rampDemand = held.reduce(
    (sum, card) => sum + (ramps.get(card) ?? 0),
    0,
  );
  if (rampDemand > self.donDeckCount) return false;
  const theirs = [
    opponent.leader.cardNumber,
    ...opponent.board.map((card) => card.cardNumber),
    ...(opponent.stage ? [opponent.stage.cardNumber] : []),
  ];
  return !theirs.some((card) => watching.has(card));
}

const DEFENDING_LEADER_DEBUFFS: Readonly<Record<string, number>> = {
  "OP17-058": 2000,
};

export function isDebuffForADecidedBattle(
  action: LegalAction,
  observation: GameObservation,
): boolean {
  if (action.type !== "resolve-effect") return false;
  if (action.option.kind !== "confirm" || action.option.choice !== "apply") {
    return false;
  }
  const amount = DEFENDING_LEADER_DEBUFFS[action.sourceCardNumber];
  const battle = observation.activeBattle;
  if (amount === undefined || !battle) return false;
  const { self, turnPlayer, viewer, cardFacts } = observation;
  if (turnPlayer === viewer) return false;
  if (battle.attackerInstanceId === `${turnPlayer}-leader`) return true;
  if (
    self.board.some(
      (card) => !card.rested && card.effectiveKeywords.includes("Blocker"),
    )
  ) {
    return false;
  }
  if (
    self.hand.some((card) => cardFacts[card.cardNumber]?.category === "event")
  ) {
    return false;
  }
  const counters = self.hand.reduce(
    (sum, card) => sum + card.currentCounter,
    0,
  );
  return (
    battle.attackPower - amount >=
    battle.targetPower + battle.counterPower + counters
  );
}

export function isNoOpActivation(action: LegalAction): boolean {
  return (
    action.type === "activate-main" &&
    action.changesNothing === true &&
    action.cost === undefined
  );
}

export function prunedActions(observation: GameObservation): Set<number> {
  const pruned = new Set<number>();
  observation.legalActions.forEach((action, index) => {
    if (
      isAsideCounter(action) ||
      isDoomedAttack(action, observation) ||
      isWastedCounter(action, observation) ||
      isLethalCounterPass(action, observation) ||
      isSpentLeaderOverride(action, observation) ||
      isDebuffForADecidedBattle(action, observation) ||
      isNoOpActivation(action)
    ) {
      pruned.add(index);
    }
  });
  return pruned.size === observation.legalActions.length ? new Set() : pruned;
}
