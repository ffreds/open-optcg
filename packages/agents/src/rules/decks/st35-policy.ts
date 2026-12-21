import type { CardFacts, GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import { WEIGHT, never, prefer, type Heuristic } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { Tactics } from "../tactics.js";
import { isElbaphSaboList } from "./op13-sabo-policy.js";

const AURA_COST = 8;

const KOALA = "OP13-081";
const ACE_EVENT = "OP13-019";

const KARASU = "ST35-003";
const BELO_BETTY = "OP12-090";

const SABO_BLOCKER = "P-105";

const KARASU_HAND_GATE = 7;

const ACE_EVENT_REACH = 6_000;

// Hand card.currentCost is play cost, not on-board boost; costBoosts[0] assumes OP13-004 meets the Revolutionary Army condition.
function printedCostBoost(facts: CardFacts): number {
  return facts.rules.costBoosts[0] ?? 0;
}

function enablesAura(facts: CardFacts): boolean {
  return facts.cost + printedCostBoost(facts) >= AURA_COST;
}

function auraAlreadyEnabled(t: Tactics): boolean {
  return t.observation.self.board.some((card) => card.currentCost >= AURA_COST);
}

function aceEventInRange(t: Tactics): boolean {
  return t.observation.opponent.board.some(
    (card) => card.currentPower <= ACE_EVENT_REACH,
  );
}

const ST35_PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "ST35-004",
  "ST35-005",
  "OP13-081",
  "OP12-093",
  "P-105",
  "OP13-017",
  "ST35-001",
]);

export const ST35_RULES: readonly Heuristic[] = [
  never(
    "Do not pay Karasu's two cards off the deck below the hand size its discard needs.",
  )
    .as("karasu-mill")
    .when((t) => t.opponentHandCount < KARASU_HAND_GATE)
    .effect(
      (action) =>
        action.sourceCardNumber === KARASU &&
        action.option.kind === "confirm" &&
        action.option.choice === "apply",
    ),

  never(
    "Do not pay Belo Betty's two cards for a cost reduction nothing in this list reads.",
  )
    .as("betty-mill")
    .effect(
      (action) =>
        action.sourceCardNumber === BELO_BETTY &&
        action.option.kind === "confirm" &&
        action.option.choice === "apply",
    ),

  never(
    "Do not spend a Life card on a DON!! gift with no rested DON!! to give, or on the last Life.",
  )
    .as("life-for-don")
    .when((t) => t.observation.self.restedDon === 0 || t.selfLife <= 1)
    .effect(
      (action) =>
        action.sourceCardNumber === SABO_BLOCKER &&
        action.option.kind !== "skip",
    ),

  never("Do not rest four DON!! for a −3000 and a K.O. with nothing in range.")
    .as("dead-ace-event")
    .when((t) => !aceEventInRange(t))
    .activate((action) => action.sourceCardNumber === ACE_EVENT),

  prefer(
    "Recycle a trash card for a rested DON!! on the Leader, switching on Sabo's aura.",
  )
    .as("koala-recycle")
    .by(WEIGHT.deck)
    .activate((action) => action.sourceCardNumber === KOALA),

  prefer("Aim Koala's rested DON!! at the Leader, where Sabo's aura reads it.")
    .as("koala-gift-leader")
    .by(WEIGHT.deck)
    .effect(
      (action, t) =>
        action.sourceCardNumber === KOALA &&
        action.optionId === `${t.observation.viewer}-leader`,
    ),

  prefer(
    "Land the cost-8 body the Leader's [DON!! x1] aura needs before anything else.",
  )
    .as("aura-enabler")
    .when((t) => !auraAlreadyEnabled(t))
    .by(WEIGHT.deck)
    .play((card) => enablesAura(card.facts)),

  prefer("Develop the largest body the DON!! can pay for.")
    .as("develop-largest")
    .play((card) => card.facts.power / 1_000),
];

export function createSt35MulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st35-mulligan",
    applies: (context) => !isElbaphSaboList(context.observation),
    keep: (observation) =>
      observation.self.hand.some((card) =>
        ["ST35-004", "ST35-005", "OP13-081", "P-105"].includes(card.cardNumber),
      ),
    keepBecause: "Keep an ST35 engine or high-cost aura enabler.",
    mulliganBecause: "Mulligan for Koala, Kuma, or Sabo.",
  });
}

export function createSt35DefensePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== "OP13-004") return undefined;
    if (isElbaphSaboList(observation)) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: ST35_PROTECTED_CARDS,
    });
  };
}
