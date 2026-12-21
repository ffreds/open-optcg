import type { GameObservation } from "@one-piece-sim/protocol";
import { optionCard } from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set(["OP12-071", "OP12-079"]);

export function createOp12SanjiMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op12-sanji-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a Charlotte Pudding or OP12-079: a 1-cost that finds the Events the trash count is built from.",
    mulliganBecause:
      "Mulligan a hand with neither Charlotte Pudding nor OP12-079: nothing in it starts filling the trash with Events.",
  });
}

const LEADER = "OP12-041";

const hasBounceTarget = (observation: GameObservation): boolean =>
  observation.opponent.board.some((card) => card.currentCost <= 4);

const hasLightningTarget = (observation: GameObservation): boolean =>
  observation.opponent.board.some((card) => card.currentPower <= 6000);

function eventValue(cardNumber: string, observation: GameObservation): number {
  switch (cardNumber) {
    case "OP12-060":
      return hasBounceTarget(observation) || observation.self.hand.length <= 7
        ? 10
        : 0;
    case "OP12-078":
      return observation.opponent.board.length > 0 ? 9 : 4;
    case "OP09-077":
      return hasLightningTarget(observation) ? 7 : 0;
    case "OP12-079":
      return 3;
    case "OP12-059":
      return 1;
    default:
      return 0;
  }
}

export function createOp12SanjiEventModule(): PolicyModule {
  return heuristics("op12-sanji-event", [
    never("Do not activate an Event that does nothing here.").effect(
      (action, t) => {
        if (action.sourceCardNumber !== LEADER) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        return eventValue(option.card.cardNumber, t.observation) === 0;
      },
    ),
    prefer("Activate the Event whose waived cost is worth the most.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== LEADER) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        return eventValue(option.card.cardNumber, t.observation);
      }),
  ]);
}

export function createOp12SanjiGateModule(): PolicyModule {
  return heuristics("op12-sanji-gate", [
    never(
      "Do not activate the Leader without an Event worth a DON!!.",
    ).activate(
      (action, t) =>
        action.sourceCardNumber === LEADER &&
        !t.observation.self.hand.some(
          (card) => eventValue(card.cardNumber, t.observation) > 0,
        ),
    ),
  ]);
}

export function createOp12SanjiBoeufModule(): PolicyModule {
  const worthBouncing = (observation: GameObservation) =>
    observation.opponent.board.some(
      (card) => card.currentCost >= 3 && card.currentCost <= 4,
    );
  return heuristics("op12-sanji-boeuf", [
    prefer("Bounce a 3- or 4-cost; otherwise draw 2.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== "OP12-060") return false;
        const bounce = worthBouncing(t.observation);
        const canDraw = t.observation.self.hand.length <= 6;
        if (action.optionId === "bounce") return bounce || !canDraw ? 2 : 1;
        if (action.optionId === "draw") return bounce || !canDraw ? 1 : 2;
        return false;
      }),
  ]);
}
