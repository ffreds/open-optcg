import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import { surplusCardClosesLeaderHit } from "../format/defence.js";
import { heuristics, mustAct } from "../heuristics.js";
import type { PolicyModule } from "../policy-module.js";

export function createOp11JinbeCounterModule(): PolicyModule {
  return heuristics("op11-jinbe-counter", [
    mustAct(
      "Spend the one Counter card that stops this Leader hit: the hand is past what the DON!! can cast, and the Leader needs it at 6 or fewer.",
    )
      .when((t) => surplusCardClosesLeaderHit(t.observation))
      .insteadOfPass((t) => surplusCardClosesLeaderHit(t.observation)),
  ]);
}

const DEFEND: ReadonlyMap<string, number> = new Map([
  ["OP06-035", 3000],
  ["OP11-031", 3000],
  ["OP11-035", 3000],
  ["OP11-024", 2000],
  ["OP10-030", 2000],
  ["OP11-032", 2000],
  ["OP11-033", 2000],
]);

export function createOp11JinbeDefendModule(): PolicyModule {
  return {
    id: "op11-jinbe-defend",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: new Set(DEFEND.keys()),
            characterDefensePower: (cardNumber) => DEFEND.get(cardNumber) ?? 0,
          })
        : undefined,
  };
}
