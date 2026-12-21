import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set([
  "OP12-093",
  "OP12-095",
  "OP12-089",
  "OP12-086",
  "OP12-097",
]);

export function createOp12KoalaMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op12-koala-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a 4-cost body that counts as 8, or a searcher that finds one: the Leader's draw needs two on the field.",
    mulliganBecause:
      "Mulligan a hand with no 4-cost {Revolutionary Army} body and no searcher: the Leader's draw has nothing to count.",
  });
}

const NICO_ROBIN = "OP12-087";

export function createOp12KoalaRobinModule(): PolicyModule {
  return heuristics("op12-koala-robin", [
    never(
      "Do not trash a card to Nico Robin into an opponent holding fewer than 5.",
    ).effect(
      (action, t) =>
        action.sourceCardNumber === NICO_ROBIN &&
        action.optionId === "apply" &&
        t.observation.opponent.handCount < 5,
    ),
  ]);
}

function drawEnablers(observation: GameObservation): Set<string> {
  return new Set(
    observation.self.board
      .filter((card) => card.currentCost >= 8)
      .map((card) => card.cardNumber),
  );
}

export function createOp12KoalaCounterPolicy(): PolicyModule {
  return {
    id: "op12-koala-counter",
    decide: ({ observation }): PolicyDecision | undefined => {
      if (observation.phase !== "counter") return undefined;
      const enablers = drawEnablers(observation);
      return chooseGenericCounter(observation, observation.legalActions, {
        protectedCards: enablers,
        characterDefensePower: (cardNumber) =>
          enablers.has(cardNumber) ? 2000 : 0,
      });
    },
  };
}
