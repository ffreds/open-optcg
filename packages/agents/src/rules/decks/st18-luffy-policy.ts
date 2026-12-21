import type { GameObservation } from "@one-piece-sim/protocol";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";
import { createMulliganModule } from "../mulligan.js";
import { heuristicModules, never, WEIGHT } from "../heuristics.js";

export function createSt18LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st18-luffy-mulligan",
    keep: (observation: GameObservation) =>
      observation.self.hand.some((card) => card.cost <= 3),
    keepBecause:
      "Keep a hand with a card castable by turn three: the Leader's Life-for-DON!! activation covers turn two on its own, and this deck's cheap slot is only eight cards deep.",
    mulliganBecause:
      "Mulligan a hand whose cheapest card is a 4-drop: the deck has no searcher, so a top-heavy opener stays top-heavy while the Leader is spending Life to reach eight DON!!.",
  });
}

const keepTheLastLifeCard = never(
  "Do not trade the last Life card for a DON!!: at 0 Life the next Leader hit wins, and this deck cannot put a card back",
)
  .as("last-life-card")
  .by(WEIGHT.deck)
  .when((t) => t.selfLife <= 1)
  .activate((action) => action.sourceCardNumber === "OP05-060");

// Must mirror keepTheLastLifeCard's selfLife <= 1 guard, or the two rules together veto both plays and the activation.
function rampStillToTake(t: Tactics): boolean {
  if (t.selfLife <= 1) return false;
  return t.actions.some(
    (action) =>
      action.type === "activate-main" && action.sourceCardNumber === "OP05-060",
  );
}

const rampBeforeThePlayItPaysFor = never(
  "Take the Leader's DON!! before spending DON!! on a body: the Life card is paid either way, and only the order decides whether the DON!! is spendable this turn",
)
  .as("ramp-before-the-play")
  .by(WEIGHT.deck)
  .when(rampStillToTake)
  .play(() => true);

export function createSt18LuffyModules(): PolicyModule[] {
  return heuristicModules("st18-luffy", [
    keepTheLastLifeCard,
    rampBeforeThePlayItPaysFor,
  ]);
}
