import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristicModules, never, WEIGHT } from "../heuristics.js";
import type { Tactics } from "../tactics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const SANJI_PUDDING = "EB02-035";

const OPENERS = new Set([SANJI_PUDDING, "EB02-017", "OP05-076"]);

export function createEb02LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "eb02-luffy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep Sanji & Pudding, or a 1-cost search that finds it: it is what refunds the Leader's DON!! return.",
    mulliganBecause:
      "Mulligan a hand with no Sanji & Pudding and no 1-cost search: the Leader's DON!! return has nothing to refund it.",
  });
}

const LEADER = "EB02-010";

const DON_CAP = 10;

const DON_PER_TURN = 2;

function returnPrice(fieldDon: number, refund: number): number {
  const kept = Math.min(fieldDon + DON_PER_TURN, DON_CAP);
  const returned = Math.min(fieldDon - 2 + refund + DON_PER_TURN, DON_CAP);
  return kept - returned;
}

const FINISHER = "EB02-061";

const RESTAND_PRICE = 2;

function finisherToAttack(t: Tactics): boolean {
  const finishers = new Set(
    t.observation.self.board
      .filter((card) => card.cardNumber === FINISHER)
      .map((card) => card.instanceId),
  );
  if (finishers.size === 0) return false;
  return t.actions.some(
    (action) =>
      action.type === "attack" && finishers.has(action.attackerInstanceId),
  );
}

const leaderReturnGate = never(
  "Do not return two DON!! to the Leader unless it readies two and costs at most one DON!! next turn, or readies the finisher's restand",
)
  .as("leader-return-gate")
  .by(WEIGHT.deck)
  .activate((action, t) => {
    if (action.sourceCardNumber !== LEADER) return false;
    const self = t.observation.self;
    if (self.restedDon < 4) return true;
    if (finisherToAttack(t) && self.activeDon < RESTAND_PRICE) return false;
    const refund = self.board.some((card) => card.cardNumber === SANJI_PUDDING)
      ? 1
      : 0;
    return returnPrice(t.fieldDon, refund) > 1;
  });

export function createEb02LuffyModules(): PolicyModule[] {
  return heuristicModules("eb02-luffy", [leaderReturnGate]);
}

const ENGINE = new Set([SANJI_PUDDING, FINISHER]);

export function createEb02LuffyCounterPolicy(): PolicyModule {
  return {
    id: "eb02-luffy-counter",
    decide: ({ observation }): PolicyDecision | undefined => {
      if (observation.phase !== "counter") return undefined;
      return chooseGenericCounter(observation, observation.legalActions, {
        protectedCards: ENGINE,
        characterDefensePower: (cardNumber) =>
          ENGINE.has(cardNumber) ? 2000 : 0,
      });
    },
  };
}
