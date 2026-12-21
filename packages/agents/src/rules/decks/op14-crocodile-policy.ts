import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const LEADER = "OP14-079";
const MR_2 = "OP14-091";
const CROCODILE = "OP14-120";

const EARLY_PLAYS = new Set(["OP14-083", "OP14-085", "OP14-087", "OP14-088"]);

export function createOp14CrocodileMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op14-crocodile-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => EARLY_PLAYS.has(card.cardNumber)),
    keepBecause:
      "Keep a 1-cost Baroque Works Character: a turn-one body the Leader can K.O. for its -10 cost.",
    mulliganBecause:
      "Mulligan a hand with no 1-cost Baroque Works Character: the Leader has nothing to K.O. until the 4-costs.",
  });
}

function fodderValue(cardNumber: string, observation: GameObservation): number {
  switch (cardNumber) {
    case MR_2:
      return mr2HasAPlay(observation) ? 10 : 3;
    case CROCODILE:
      return observation.self.hand.length > 0 ? 8 : 0;
    case "OP14-085":
      return 7;
    case "OP14-088":
      return 6;
    case "OP14-083":
    case "OP14-087":
      return 4;
    default:
      return 0;
  }
}

const SPENDABLE = 4;

const MR_2_PLAYS = new Set([
  "OP14-083",
  "OP14-085",
  "OP14-086",
  "OP14-087",
  "OP14-088",
  "OP14-090",
  "OP14-092",
  "OP14-094",
]);

const mr2HasAPlay = (observation: GameObservation): boolean =>
  [...observation.self.hand, ...observation.self.trash].some((card) =>
    MR_2_PLAYS.has(card.cardNumber),
  );

export function createOp14CrocodileFodderModule(): PolicyModule {
  return heuristics("op14-crocodile-fodder", [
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

export function createOp14CrocodileGateModule(): PolicyModule {
  return heuristics("op14-crocodile-gate", [
    never(
      "Do not activate the Leader without a body built to be K.O.'d.",
    ).activate(
      (action, t) =>
        action.sourceCardNumber === LEADER && !worthActivating(t.observation),
    ),
  ]);
}

function worthActivating(observation: GameObservation): boolean {
  const threshold =
    observation.opponent.board.length > 0 ? SPENDABLE : SPENDABLE + 2;
  return observation.self.board.some(
    (card) => fodderValue(card.cardNumber, observation) >= threshold,
  );
}

const DEFEND: ReadonlyMap<string, number> = new Map([
  ["OP14-094", 3000],
  ["OP14-120", 3000],
  ["OP14-084", 3000],
  ["OP14-090", 2000],
  ["OP14-086", 2000],
]);

export function createOp14CrocodileCounterPolicy(): PolicyModule {
  return {
    id: "op14-crocodile-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: new Set(DEFEND.keys()),
            characterDefensePower: (cardNumber) => DEFEND.get(cardNumber) ?? 0,
          })
        : undefined,
  };
}
