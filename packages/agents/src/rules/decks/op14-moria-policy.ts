import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const LEADER = "OP14-080";
const HOGBACK = "OP14-110";
const PERONA = "OP14-111";

const TRASH_STARTERS = new Set(["OP14-097", "OP14-081"]);

export function createOp14MoriaMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op14-moria-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => TRASH_STARTERS.has(card.cardNumber)),
    keepBecause:
      "Keep Hurry Up or Spider Mice: the first turns fill the trash the [Trigger]s play from.",
    mulliganBecause:
      "Mulligan a hand with no Hurry Up or Spider Mice: the [Trigger]s have nothing in the trash to play.",
  });
}

const HOGBACK_PLAYS = new Set([
  "OP14-089",
  "OP14-100",
  "OP14-102",
  "OP14-109",
  "OP14-111",
]);

const hogbackHasAPlay = (observation: GameObservation): boolean =>
  observation.self.trash.some((card) => HOGBACK_PLAYS.has(card.cardNumber));

const peronaHasATarget = (observation: GameObservation): boolean =>
  observation.opponent.board.some((card) => card.cost <= 6);

function fodderValue(cardNumber: string, observation: GameObservation): number {
  switch (cardNumber) {
    case HOGBACK:
      return hogbackHasAPlay(observation) ? 10 : 3;
    case PERONA:
      return peronaHasATarget(observation) ? 8 : 3;
    case "OP14-089":
    case "OP14-100":
      return 6;
    case "OP14-081":
      return 5;
    case "OP14-102":
      return 4;
    case "OP14-109":
      return 1;
    default:
      return 0;
  }
}

const SPENDABLE = 4;

export function createOp14MoriaFodderModule(): PolicyModule {
  return heuristics("op14-moria-fodder", [
    prefer("K.O. the body whose [On K.O.] pays for it.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== LEADER) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "board") return false;
        return 1 + fodderValue(option.card.cardNumber, t.observation);
      }),
  ]);
}

export function createOp14MoriaGateModule(): PolicyModule {
  return heuristics("op14-moria-gate", [
    never(
      "Do not activate the Leader without a body built to be K.O.'d.",
    ).activate(
      (action, t) =>
        action.sourceCardNumber === LEADER &&
        !t.observation.self.board.some(
          (card) => fodderValue(card.cardNumber, t.observation) >= SPENDABLE,
        ),
    ),
  ]);
}

const REVIVABLE = new Set([
  "OP14-081",
  "OP14-089",
  "OP14-100",
  "OP14-102",
  "OP14-109",
  "OP14-110",
  "OP14-111",
]);

const trashHasARevival = (observation: GameObservation): boolean =>
  observation.self.trash.some((card) => REVIVABLE.has(card.cardNumber));

// activeBattle !== null separates the Leader's [When Attacking] optional clause from its [Activate: Main] on the same card.
export function createOp14MoriaBankModule(): PolicyModule {
  return heuristics("op14-moria-bank", [
    never("Do not pitch three cards for a Life card the trash does not need.")
      .when((t) => t.observation.activeBattle !== null)
      .effect(
        (action, t) =>
          action.sourceCardNumber === LEADER &&
          action.optionId === "apply" &&
          trashHasARevival(t.observation),
      ),
  ]);
}

const REVIVERS = new Set([...REVIVABLE, "OP14-104", "OP14-117", "PRB02-013"]);

function revivalValue(
  cardNumber: string,
  observation: GameObservation,
): number {
  switch (cardNumber) {
    case PERONA:
      return peronaHasATarget(observation) ? 10 : 4;
    case HOGBACK:
      return 8;
    case "OP14-089":
    case "OP14-100":
      return 6;
    case "OP14-109":
      return 5;
    case "OP14-081":
      return 4;
    case "OP14-102":
      return 3;
    default:
      return 2;
  }
}

export function createOp14MoriaRevivalModule(): PolicyModule {
  return heuristics("op14-moria-revival", [
    prefer("Play back the body whose arrival or departure does something.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (!REVIVERS.has(action.sourceCardNumber)) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "trash") return false;
        return revivalValue(option.card.cardNumber, t.observation);
      }),
  ]);
}

const DEFEND: ReadonlyMap<string, number> = new Map([
  ["OP14-104", 3000],
  ["PRB02-013", 2000],
  ["PRB02-014", 2000],
]);

export function createOp14MoriaCounterPolicy(): PolicyModule {
  return {
    id: "op14-moria-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: new Set(DEFEND.keys()),
            characterDefensePower: (cardNumber) => DEFEND.get(cardNumber) ?? 0,
          })
        : undefined,
  };
}
