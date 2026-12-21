import type { GameObservation } from "@one-piece-sim/protocol";

const MAX_COUNTER_STEP = 2_000;

// Attacker wins ties in OPTCG, so defender power must strictly exceed attackPower (+ 1).
export function counterDemand(
  attackPower: number,
  defensePower: number,
): number {
  return Math.max(0, attackPower - defensePower + 1);
}

export function counterCardsNeeded(demand: number): number {
  return demand <= 0 ? 0 : Math.ceil(demand / MAX_COUNTER_STEP);
}

export function counterCardsFromHand(
  steps: readonly number[],
  demand: number,
): number {
  if (demand <= 0) return 0;
  let remaining = demand;
  let spent = 0;
  for (const step of [...steps].sort((left, right) => right - left)) {
    if (remaining <= 0) break;
    if (step <= 0) continue;
    remaining -= step;
    spent += 1;
  }
  return remaining > 0 ? Number.POSITIVE_INFINITY : spent;
}

export function leaderHitDamage(attacker: {
  readonly effectiveKeywords: readonly string[];
}): number {
  return attacker.effectiveKeywords.includes("Double Attack") ? 2 : 1;
}

export function ownAttackerLeaderDamage(
  observation: GameObservation,
  attackerInstanceId: string,
): number {
  if (attackerInstanceId === `${observation.viewer}-leader`) {
    return leaderHitDamage(observation.self.leader);
  }
  const card = observation.self.board.find(
    (candidate) => candidate.instanceId === attackerInstanceId,
  );
  return card ? leaderHitDamage(card) : 1;
}

// Win needs an attack at 0 Life; Double Attack does not win from 1 Life (Bandai Q&A). Sort desc to leave an attacker.
export function attacksAreLethal(
  damages: readonly number[],
  life: number,
): boolean {
  if (life <= 0) return damages.length > 0;
  let remaining = life;
  let used = 0;
  for (const damage of [...damages].sort((a, b) => b - a)) {
    if (remaining <= 0) break;
    remaining -= Math.min(damage, remaining);
    used += 1;
  }
  return remaining <= 0 && used < damages.length;
}

export function incomingLeaderDamages(observation: GameObservation): number[] {
  return [
    ...(observation.opponent.leader.rested
      ? []
      : [leaderHitDamage(observation.opponent.leader)]),
    ...observation.opponent.board
      .filter(
        (card) =>
          !card.rested &&
          card.playedTurn !== observation.turn &&
          card.currentPower >= observation.self.leader.currentPower,
      )
      .map((card) => leaderHitDamage(card)),
  ];
}

export function opponentCanStillAttack(observation: GameObservation): boolean {
  if (!observation.opponent.leader.rested) return true;
  return observation.opponent.board.some((card) =>
    characterCanStillAttack(observation, card),
  );
}

export function characterCanStillAttack(
  observation: GameObservation,
  card: GameObservation["opponent"]["board"][number],
): boolean {
  return (
    !card.rested &&
    card.summoningSick !== true &&
    !(
      card.cannotAttackUntilTurn !== undefined &&
      card.cannotAttackUntilTurn >= observation.turn
    ) &&
    !(
      card.cannotRestUntilTurn !== undefined &&
      card.cannotRestUntilTurn >= observation.turn
    )
  );
}

export function incomingLeaderAttacks(observation: GameObservation): number {
  const activeLeader = observation.opponent.leader.rested ? 0 : 1;
  const activeCharacters = observation.opponent.board.filter(
    (card) =>
      !card.rested &&
      card.playedTurn !== observation.turn &&
      card.currentPower >= observation.self.leader.currentPower,
  ).length;
  return activeLeader + activeCharacters;
}

export function incomingLeaderDamage(observation: GameObservation): number {
  const leader = observation.opponent.leader.rested
    ? 0
    : leaderHitDamage(observation.opponent.leader);
  const characters = observation.opponent.board
    .filter(
      (card) =>
        !card.rested &&
        card.playedTurn !== observation.turn &&
        card.currentPower >= observation.self.leader.currentPower,
    )
    .reduce((total, card) => total + leaderHitDamage(card), 0);
  return leader + characters;
}

export function nextTurnLeaderThreats(observation: GameObservation): number {
  const characters = observation.opponent.board.filter(
    (card) => card.currentPower >= observation.self.leader.currentPower,
  ).length;
  return characters + 1;
}

// Read on viewer's own turn, so opponent [Your Turn] layers (e.g. Double Attack) are off in observation; result is a floor.
export function nextTurnLeaderDamage(observation: GameObservation): number {
  return (
    leaderHitDamage(observation.opponent.leader) +
    observation.opponent.board
      .filter(
        (card) => card.currentPower >= observation.self.leader.currentPower,
      )
      .reduce((total, card) => total + leaderHitDamage(card), 0)
  );
}
