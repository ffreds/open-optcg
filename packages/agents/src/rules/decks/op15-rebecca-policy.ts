import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  isOwnChoice,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { PolicyModule } from "../policy-module.js";

const REBECCA_LEADER = "OP15-039";
const KYROS = "OP15-042";
const ORLUMBUS = "OP15-041";

const BOUNCE_FODDER = new Set(["OP15-053", "OP15-040", "OP15-052"]);

const LEADER_PLAYS = new Set([
  "OP10-054",
  ORLUMBUS,
  KYROS,
  "OP15-047",
  "OP15-051",
]);

const LEADER_PLAYS_OR_SEARCH = new Set([...LEADER_PLAYS, "OP10-059"]);

export function createOp15RebeccaMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op15-rebecca-mulligan",
    keep: (observation) => {
      const hand = observation.self.hand.map((card) => card.cardNumber);
      return (
        hand.some((card) => BOUNCE_FODDER.has(card)) &&
        hand.some((card) => LEADER_PLAYS_OR_SEARCH.has(card))
      );
    },
    keepBecause:
      "Keep a 1-cost Dressrosa body and a 3-cost to swap it for: that is the Leader's free play on the first turn.",
    mulliganBecause:
      "Mulligan a hand missing either half of the swap: without a 1-cost to bounce or a 3-cost to play, the Leader does nothing.",
  });
}

const DRESSROSA_CHARACTERS = new Set([
  ...BOUNCE_FODDER,
  ...LEADER_PLAYS,
  "OP10-045",
  "OP10-046",
  "OP15-046",
]);

type BoardCard = GameObservation["self"]["board"][number];

function isSpare(card: BoardCard): boolean {
  if (BOUNCE_FODDER.has(card.cardNumber)) {
    return !card.couldAttack || card.cardNumber === "OP15-053";
  }
  return LEADER_PLAYS.has(card.cardNumber) && card.rested;
}

function bounceValue(card: BoardCard): number {
  if (!isSpare(card)) return -1;
  if (card.cardNumber === KYROS) return 4;
  if (card.cardNumber === "OP15-053" || card.cardNumber === "OP15-040") {
    return 3;
  }
  if (BOUNCE_FODDER.has(card.cardNumber)) return 2;
  return 1;
}

export function createOp15RebeccaLeaderModule(): PolicyModule {
  return heuristics("op15-rebecca-leader", [
    never(
      "Hold the Leader's swap until there is a spare body to return and a cost-3 to play in its place.",
    )
      .by(WEIGHT.deck)
      .as("swap-gate")
      .activate((action, t) => {
        if (action.sourceCardNumber !== REBECCA_LEADER) return false;
        const self = t.observation.self;
        const spare = self.board.filter(
          (card) => DRESSROSA_CHARACTERS.has(card.cardNumber) && isSpare(card),
        );
        if (spare.length === 0) return true;
        const replayable =
          self.hand.some((card) => LEADER_PLAYS.has(card.cardNumber)) ||
          spare.some((card) => LEADER_PLAYS.has(card.cardNumber));
        return !replayable;
      }),
    prefer(
      "Return the body with no attack left in it: a Kyros that has swung, or a 1-cost that digs again.",
    )
      .by(WEIGHT.deck)
      .as("swap-bounce")
      .effect((action, t) => {
        if (!isOwnChoice(action, REBECCA_LEADER)) return false;
        if (action.option.kind !== "card" || action.option.zone !== "board") {
          return false;
        }
        const id = action.option.card.instanceId;
        const card = t.observation.self.board.find(
          (candidate) => candidate.instanceId === id,
        );
        return card === undefined ? false : bounceValue(card);
      }),
    prefer(
      "Play Kyros off the swap when a card is left to pay its [Rush]; otherwise the largest cost-3.",
    )
      .by(WEIGHT.deck)
      .as("swap-play")
      .effect((action, t) => {
        if (!isOwnChoice(action, REBECCA_LEADER)) return false;
        if (action.option.kind !== "card" || action.option.zone !== "hand") {
          return false;
        }
        const card = action.option.card;
        if (card.cardNumber === KYROS && t.observation.self.hand.length >= 2) {
          return 10;
        }
        return (card.power ?? 0) / 1000;
      }),
  ]);
}

export function createOp15RebeccaOrlumbusModule(): PolicyModule {
  return heuristics("op15-rebecca-orlumbus", [
    never(
      "Do not put a Character on the bottom of the deck for one 4000 attack.",
    )
      .by(WEIGHT.deck)
      .as("no-rush-for-a-card")
      .activate((action) => action.sourceCardNumber === ORLUMBUS),
  ]);
}

export function createOp15RebeccaKyrosModule(): PolicyModule {
  return heuristics("op15-rebecca-kyros", [
    never("Do not trash a card for Kyros's [Rush] on a turn no one may attack.")
      .by(WEIGHT.deck)
      .as("dead-rush")
      .when((t) => t.observation.turn <= 2)
      .effect(
        (action) =>
          action.sourceCardNumber === KYROS &&
          action.option.kind === "confirm" &&
          action.option.choice === "apply",
      ),
  ]);
}

const KEEP_VALUE: ReadonlyMap<string, number> = new Map([
  [KYROS, 6],
  ["OP15-053", 5],
  ["OP15-040", 5],
  ["OP15-047", 4],
  ["OP15-051", 4],
  ["OP15-046", 4],
  ["OP10-060", 4],
  ["OP10-045", 3],
  ["OP10-046", 3],
  ["OP10-054", 2],
  [ORLUMBUS, 2],
  ["OP15-052", 2],
  ["OP10-059", 1],
]);

export function createOp15RebeccaDiscardModule(): PolicyModule {
  return heuristics("op15-rebecca-discard", [
    prefer("Trash the card in hand this deck least wants to keep.")
      .by(WEIGHT.deck)
      .as("discard-order")
      .effect((action) => {
        if (!isOwnChoice(action, "OP10-045") && !isOwnChoice(action, KYROS)) {
          return false;
        }
        if (action.option.kind !== "card" || action.option.zone !== "hand") {
          return false;
        }
        return 10 - (KEEP_VALUE.get(action.option.card.cardNumber) ?? 0);
      }),
  ]);
}

const REBECCA_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP15-046",
  "OP10-046",
  "OP10-045",
  "OP15-051",
]);

export function createOp15RebeccaCounterPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== REBECCA_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: REBECCA_PROTECTED_FROM_COUNTER,
      economicalCharacterDefense: false,
    });
  };
}

export function createOp15RebeccaFuelFirstModule(): PolicyModule {
  return heuristics("op15-rebecca-fuel-first", [
    prefer("Play a 1-cost for the Leader to return before the dearer bodies.")
      .by(WEIGHT.deck)
      .as("fuel-first")
      .when((t) => {
        const self = t.observation.self;
        if (self.leader.rested) return false;
        if (self.board.some(isSpare)) return false;
        return self.hand.some((card) => LEADER_PLAYS.has(card.cardNumber));
      })
      .play((card) =>
        card.cardNumber === "OP15-053" || card.cardNumber === "OP15-040"
          ? 2
          : BOUNCE_FODDER.has(card.cardNumber)
            ? 1
            : false,
      ),
  ]);
}
