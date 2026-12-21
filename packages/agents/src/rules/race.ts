import type { GameObservation } from "@one-piece-sim/protocol";

export type Role = "beatdown" | "control";

export interface Race {
  readonly ownClock: number;
  readonly opponentClock: number;
  readonly tempoMargin: number;
  readonly role: Role;
  readonly mustStabilise: boolean;
  readonly ownHitsPerTurn: number;
  readonly opponentHitsPerTurn: number;
}

// OPTCG rule: reaching 0 Life does not lose; one more hit after 0 Life is required to win.
function hitsToKill(lifeCount: number): number {
  return Math.max(0, lifeCount) + 1;
}

function hitsPerTurn(
  attacker: GameObservation["self"] | GameObservation["opponent"],
  defender: GameObservation["self"] | GameObservation["opponent"],
): number {
  const defence = defender.leader.currentPower;
  const characters = attacker.board.filter(
    (card) => card.currentPower >= defence,
  ).length;
  const blockers = defender.board.filter((card) => card.blocker).length;
  return Math.max(0, 1 + characters - blockers);
}

function clock(hitsNeeded: number, perTurn: number): number {
  if (perTurn <= 0) return Number.POSITIVE_INFINITY;
  return Math.ceil(hitsNeeded / perTurn);
}

const DEFAULT_ABANDON_MARGIN = 1;

export function race(
  observation: GameObservation,
  abandonMargin: number = DEFAULT_ABANDON_MARGIN,
): Race {
  const ownHitsPerTurn = hitsPerTurn(observation.self, observation.opponent);
  const opponentHitsPerTurn = hitsPerTurn(
    observation.opponent,
    observation.self,
  );
  const ownClock = clock(
    hitsToKill(observation.opponent.lifeCount),
    ownHitsPerTurn,
  );
  const opponentClock = clock(
    hitsToKill(observation.self.lifeCount),
    opponentHitsPerTurn,
  );
  // Guard against Infinity - Infinity producing NaN when neither side can damage the other's Leader.
  const tempoMargin = ownClock === opponentClock ? 0 : opponentClock - ownClock;
  return {
    ownClock,
    opponentClock,
    tempoMargin,
    role: tempoMargin >= 0 ? "beatdown" : "control",
    mustStabilise: tempoMargin < -abandonMargin,
    ownHitsPerTurn,
    opponentHitsPerTurn,
  };
}
