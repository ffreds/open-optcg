import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  isOptionCardIn,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import { never, prefer, WEIGHT, type Heuristic } from "../heuristics.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { Tactics } from "../tactics.js";

const PLAN_CARDS = new Set(["OP17-112", "OP17-115"]);

function keepValue(
  card: { cardNumber: string; cost: number | null; counter: number | null },
  t: Tactics,
): number {
  const facts = t.facts(card.cardNumber);
  return (
    (PLAN_CARDS.has(card.cardNumber) ? 60 : 0) +
    (facts?.rules.hasPrintedEffect ? 10 : 0) +
    (card.cost ?? 0) +
    (card.counter ?? 0) / 1000
  );
}

const HAND_FLOOR = 3;

export const LINLIN_RULES: readonly Heuristic[] = [
  never(
    `Decline the Leader's trash with ${HAND_FLOOR} or fewer cards in hand: the clause costs a card before the opponent chooses, and the branch they take early costs a second, so a hand this thin pays its own Counter for one Life card.`,
  )
    .as("leader-hand-floor")
    .effect(
      (action, t) =>
        action.sourceCardNumber === "OP17-099" &&
        action.option.kind === "confirm" &&
        action.option.choice === "apply" &&
        t.hand.length <= HAND_FLOOR,
    ),

  prefer(
    "Pay the Leader's trash with the card the plan can most afford: never OP17-112 or OP17-115, and a body with printed text only after the ones whose whole text is their [Trigger].",
  )
    .as("leader-pitch")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (action.sourceCardNumber !== "OP17-099") return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const card = optionCard(action)?.card;
      if (!card) return false;
      return Math.max(1, 100 - keepValue(card, t));
    }),
];

const LINLIN_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP17-112",
]);

const LINLIN_COUNTER_OPTIONS = {
  protectedCards: LINLIN_PROTECTED_FROM_COUNTER,
  characterDefensePower: () => 4_000,
} as const;

export function createOp17LinlinCounterPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== "OP17-099") return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(
      observation,
      observation.legalActions,
      LINLIN_COUNTER_OPTIONS,
    );
  };
}
