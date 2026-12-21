import { never, type Heuristic } from "../heuristics.js";
import type { Tactics } from "../tactics.js";

function freeActiveRampOffered(t: Tactics): boolean {
  return t.actions.some(
    (action) =>
      action.type === "activate-main" &&
      action.cost === undefined &&
      action.targetInstanceId === undefined &&
      (action.ramps?.active ?? 0) > 0,
  );
}

export const RAMP_RULES: readonly Heuristic[] = [
  never("Take the free DON!! before spending DON!! on a body.")
    .as("free-ramp-first")
    .when(freeActiveRampOffered)
    .play(() => true),
];
