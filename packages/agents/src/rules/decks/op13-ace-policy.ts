import { isOptionCardIn, optionCard } from "../generic-policy.js";
import { never, prefer, WEIGHT, type Heuristic } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";

const LEADER = "OP13-002";

const DEBUFF = 2_000;

const OPENERS = new Set(["OP13-016", "OP13-043"]);

export function createOp13AceMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op13-ace-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep Garp or Otama: the first turns dig for the bodies the Leader turns into cards.",
    mulliganBecause:
      "Mulligan a hand with no Garp or Otama: nothing in it finds the deck's 6000s early.",
  });
}

function keepValue(
  card: { cardNumber: string; cost: number | null; counter: number | null },
  t: Tactics,
): number {
  const counterEvent = t.facts(card.cardNumber)?.rules.hasCounterEvent
    ? 3_000
    : 0;
  return (
    Math.max(card.counter ?? 0, counterEvent) / 1000 + (card.cost ?? 0) / 4
  );
}

const isLeaderApply = (action: {
  sourceCardNumber?: string;
  option: { kind: string; choice?: string };
}) =>
  action.sourceCardNumber === LEADER &&
  action.option.kind === "confirm" &&
  action.option.choice === "apply";

export const ACE_RULES: readonly Heuristic[] = [
  never(
    "Keep the card when −2000 does not decide the battle: an attack that already fails costs nothing to let through, and one more than 2000 over still lands.",
  )
    .as("op13-ace-debuff-gate")
    .effect((action, t) => {
      if (!isLeaderApply(action)) return false;
      const battle = t.observation.activeBattle;
      if (!battle) return false;
      return battle.counterShortfall === 0 || battle.counterShortfall > DEBUFF;
    }),

  prefer(
    "Pay the Leader's debuff with the card worth least held: no Counter value before a Counter card, and a cheap body before a 6000.",
  )
    .as("op13-ace-pitch")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (action.sourceCardNumber !== LEADER) return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const card = optionCard(action)?.card;
      if (!card) return false;
      return Math.max(1, 100 - keepValue(card, t));
    }),
];
