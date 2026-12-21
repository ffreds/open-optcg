import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  decision,
  type PolicyDecision,
} from "../generic-policy.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { PolicyModule } from "../policy-module.js";
import { createMulliganModule } from "../mulligan.js";
import { heuristicModules, never } from "../heuristics.js";

const ST27_KEEPABLE = [
  "OP09-086",
  "PRB02-015",
  "EB01-048",
  "OP09-096",
] as const;

export function createSt27TeachMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st27-teach-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        (ST27_KEEPABLE as readonly string[]).includes(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with a 4-cost body (OP09-086, PRB02-015, EB01-048) or with OP09-096, the deck's only searcher: this curve starts at four, and the Leader spends the rest of the hand.",
    mulliganBecause:
      "Mulligan a hand of cheap engine pieces with no 4-cost body and no OP09-096: twenty of this fifty cost 2 or less, but three of those five slots are 0-power utility or a Stage, so acting on turn two says nothing about turn four.",
  });
}

const LEADER_NEGATION_HAND_FLOOR = 4;

const priceTheLeaderNegation = never(
  "Trashing another card for the Leader's [On Play] negation costs more than the negation is worth once the hand is this short: the deck has no repeatable draw, and a hand of one is a turn with no play in it.",
)
  .as("leader-negation-price")
  .when((tactics) => tactics.hand.length <= LEADER_NEGATION_HAND_FLOOR)
  .activate((action) => action.sourceCardNumber === "OP09-081");

const doNotRepayALiveNegation = never(
  "Their [On Play] effects are already negated, and a second payment writes the same expiry the first one did: this trashes a card for nothing.",
)
  .as("negation-already-up")
  .when((tactics) => tactics.observation.opponent.onPlayNegated)
  .activate((action) => action.sourceCardNumber === "OP09-081");

export function createSt27TeachModules(): PolicyModule[] {
  return heuristicModules("st27-teach", [
    priceTheLeaderNegation,
    doNotRepayALiveNegation,
    requireAKillerForTheDebuff,
  ]);
}

const ST27_LEADER = "OP09-081";

function pitchValue(
  observation: GameObservation,
  action: LegalAction,
): { power: number; counter: number } | undefined {
  if (action.type !== "resolve-effect") return undefined;
  const option = action.option;
  if (option.kind !== "card") return undefined;
  if (option.zone !== "hand" || option.owner !== "self") return undefined;
  const held = observation.self.hand.find(
    (card) => card.instanceId === option.card.instanceId,
  );
  if (!held) return undefined;
  return { power: option.card.power ?? 0, counter: held.currentCounter };
}

export function createSt27TeachPitchPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== ST27_LEADER) return undefined;
    const priced = observation.legalActions.map((action) => ({
      action,
      value: pitchValue(observation, action),
    }));
    // Bail unless every option is a hand card so mixed-zone or optional decisions are never treated as a mandatory pitch.
    if (priced.some((entry) => entry.value === undefined)) return undefined;
    if (priced.length < 2) return undefined;
    const ranked = priced as {
      action: LegalAction;
      value: { power: number; counter: number };
    }[];
    const best = ranked.reduce((left, right) => {
      if (right.value.power !== left.value.power) {
        return right.value.power < left.value.power ? right : left;
      }
      return right.value.counter < left.value.counter ? right : left;
    });
    return decision(
      best.action,
      "Pay the trash cost with the smallest body in hand: a hand pitched down to its 1-costs has no board to put down, and this deck redraws an engine piece far more easily than a turn.",
    );
  };
}

const ST27_COST_DEBUFFS = new Set(["EB01-048", "OP09-083", "OP09-089"]);

const ST27_COST_KILLERS = new Set(["ST27-005", "OP09-090"]);

const requireAKillerForTheDebuff = never(
  "Resting a body to lower an opponent's cost buys nothing while no ST27-005 or OP09-090 is standing to K.O. what the debuff put in range -- and it gives up the block, which is most of what a 5000 or 6000 body does here.",
)
  .as("debuff-needs-a-killer")
  .when(
    (tactics) =>
      !tactics.observation.self.board.some(
        (card) => ST27_COST_KILLERS.has(card.cardNumber) && !card.rested,
      ),
  )
  .activate((action) => ST27_COST_DEBUFFS.has(action.sourceCardNumber));

const ST27_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP09-086",
  "PRB02-015",
  "EB01-048",
  "PRB02-014",
]);

export function createSt27TeachDefensePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== ST27_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: ST27_PROTECTED_FROM_COUNTER,
    });
  };
}
