import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const LEADER = "OP09-042";
const BIG_BUGGY = "OP09-051";

const CURVE_BODIES = new Set([
  "ST25-001",
  "ST25-002",
  "ST25-004",
  "ST25-005",
  "OP09-045",
  "P-082",
]);

export function createOp09BuggyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op09-buggy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => CURVE_BODIES.has(card.cardNumber)),
    keepBecause:
      "Keep a 4- or 5-cost Cross Guild body: it is the turn-three play that builds toward OP09-051 Buggy's five.",
    mulliganBecause:
      "Mulligan a hand with no 4- or 5-cost body: nothing in it builds the board OP09-051 Buggy needs.",
  });
}

const fiveCostBodies = (observation: GameObservation): number =>
  observation.self.board.filter((card) => card.currentCost >= 5).length;

const bigBuggyStays = (observation: GameObservation): boolean =>
  fiveCostBodies(observation) >= 4 && observation.self.board.length < 5;

function leaderTarget(cardNumber: string, observation: GameObservation) {
  switch (cardNumber) {
    case BIG_BUGGY:
      return bigBuggyStays(observation) ? 10 : 0;
    case "ST25-003":
      return 8;
    case "OP09-046":
      return 7;
    case "OP09-048":
      return 6;
    default:
      return 0;
  }
}

function leaderLineOpen(observation: GameObservation): boolean {
  const offered = observation.legalActions.some(
    (action) =>
      action.type === "activate-main" && action.sourceCardNumber === LEADER,
  );
  if (!offered) return false;
  // The trash cost is a second card: a lone target cannot pay for itself.
  if (observation.self.hand.length < 2) return false;
  return observation.self.hand.some(
    (card) => leaderTarget(card.cardNumber, observation) > 0,
  );
}

export function createOp09BuggyLeaderModule(): PolicyModule {
  return heuristics("op09-buggy-leader", [
    never("Activate the Leader before hard-casting: the play spends its DON!!.")
      .as("leader-first")
      .play((_card, t) => leaderLineOpen(t.observation)),
    prefer("The Leader's activation is the deck's engine.")
      .by(WEIGHT.deck)
      .as("leader-over-other-activations")
      .when((t) => leaderLineOpen(t.observation))
      .activate((action) => action.sourceCardNumber === LEADER),
  ]);
}

const PUTS_INTO_PLAY = new Set([LEADER, "ST25-003", "ST25-004", "OP09-046"]);

export function createOp09BuggyPlayPickModule(): PolicyModule {
  return heuristics("op09-buggy-play-pick", [
    prefer("Put the biggest body down that stays.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (!PUTS_INTO_PLAY.has(action.sourceCardNumber)) return false;
        if (action.destination !== undefined) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        if (option.card.cardNumber === BIG_BUGGY) {
          return bigBuggyStays(t.observation) ? 20 : 1;
        }
        return 2 + (option.card.cost ?? 0);
      }),
  ]);
}

function keepValue(cardNumber: string): number {
  switch (cardNumber) {
    case "OP09-057":
    case "OP09-056":
      return 1;
    case "PRB02-009":
      return 2;
    case "ST25-002":
    case "ST25-005":
      return 3;
    case "ST25-001":
    case "ST25-004":
    case "OP09-045":
      return 4;
    case "P-082":
      return 5;
    case "OP09-048":
      return 6;
    case "OP09-046":
      return 7;
    case "ST25-003":
      return 8;
    case BIG_BUGGY:
      return 9;
    default:
      return 5;
  }
}

export function createOp09BuggyDiscardModule(): PolicyModule {
  return heuristics("op09-buggy-discard", [
    prefer("Trash the card the plan needs least.")
      .by(WEIGHT.deck)
      .effect((action) => {
        if (action.destination?.zone !== "trash") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        return 10 - keepValue(option.card.cardNumber);
      }),
  ]);
}

const DEFEND: ReadonlyMap<string, number> = new Map([
  [BIG_BUGGY, 3000],
  ["ST25-003", 3000],
  ["OP09-046", 2000],
  ["OP09-048", 2000],
]);

export function createOp09BuggyCounterPolicy(): PolicyModule {
  return {
    id: "op09-buggy-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: new Set(DEFEND.keys()),
            characterDefensePower: (cardNumber) => DEFEND.get(cardNumber) ?? 0,
          })
        : undefined,
  };
}
