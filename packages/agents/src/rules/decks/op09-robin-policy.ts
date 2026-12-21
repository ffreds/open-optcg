import { isOptionCardIn, optionCard } from "../generic-policy.js";
import { prefer, WEIGHT, type Heuristic } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";

const ROBIN_SEARCHERS = ["ST34-003", "OP17-113"];

export function createOp09RobinMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op09-robin-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        ROBIN_SEARCHERS.includes(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with ST34-003 or OP17-113: both cost 1, both play on turn 1, and both dig three deep for the {Big Mom Pirates} cards the rest of the deck is made of.",
    mulliganBecause:
      "Mulligan a hand with no ST34-003 and no OP17-113: the only other card costing 2 or less is OP09-078, a [Counter] Event, which is never a play.",
  });
}

const PLAN_CARDS = new Set(["OP17-112", "OP16-119"]);

const TRIGGER_PLAYS_ITSELF = new Set([
  "OP17-102",
  "OP17-106",
  "OP17-107",
  "OP17-110",
  "OP17-114",
]);

function keepValue(
  card: { cardNumber: string; cost: number | null; counter: number | null },
  t: Tactics,
): number {
  const facts = t.facts(card.cardNumber);
  const liftedByAura =
    facts?.hasTrigger === true && facts.power === 4000 ? 30 : 0;
  const text = facts?.rules.hasPrintedEffect ? 10 : 0;
  return (
    (PLAN_CARDS.has(card.cardNumber) ? 60 : 0) +
    liftedByAura +
    text +
    (card.cost ?? 0) +
    (card.counter ?? 0) / 1000
  );
}

const HAND_COST_SOURCES = new Set(["OP09-062", "OP17-109", "OP09-078"]);

function lifeValue(cardNumber: string, t: Tactics): number {
  if (TRIGGER_PLAYS_ITSELF.has(cardNumber)) return 100;
  if (t.facts(cardNumber)?.hasTrigger) return 60;
  return 20;
}

export const ROBIN_RULES: readonly Heuristic[] = [
  prefer(
    "Pay a hand cost with the card the plan can most afford: never OP17-112 or OP16-119, and a 4000 [Trigger] body only after the cards the aura never lifts.",
  )
    .as("fuel")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (!HAND_COST_SOURCES.has(action.sourceCardNumber)) return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const card = optionCard(action)?.card;
      if (!card) return false;
      return Math.max(1, 100 - keepValue(card, t));
    }),

  prefer(
    "Bank the card that plays itself off Life; failing that, any [Trigger]; failing that, still a Life card.",
  )
    .as("bank")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (action.sourceCardNumber !== "OP16-119") return false;
      if (!isOptionCardIn(action, "self", "deck")) return false;
      if (action.destination?.zone !== "life") return false;
      const card = optionCard(action)?.card;
      return card ? lifeValue(card.cardNumber, t) : false;
    }),
];
