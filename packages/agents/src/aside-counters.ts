import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";

// Bandai Q&A (Keywords 4) allows Counters on non-attacked cards; agents filter them out as none weigh other cards' power
export function isAsideCounter(action: LegalAction): boolean {
  return action.type === "counter" && action.targetInstanceId !== undefined;
}

export function withoutAsideCounters(
  observation: GameObservation,
): GameObservation {
  return observation.legalActions.some(isAsideCounter)
    ? {
        ...observation,
        legalActions: observation.legalActions.filter(
          (action) => !isAsideCounter(action),
        ),
      }
    : observation;
}
