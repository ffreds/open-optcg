import type { PolicyModule } from "../policy-module.js";
import { createMulliganModule } from "../mulligan.js";
import {
  heuristicModules,
  mustAct,
  never,
  preferAmong,
  WEIGHT,
} from "../heuristics.js";
import type { Tactics } from "../tactics.js";

const EARLY_RETURNS = ["ST26-002", "ST26-003", "OP09-076"];

export function createSt26LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st26-luffy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        EARLY_RETURNS.includes(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with ST26-002, ST26-003 or OP09-076: a 3-cost body that returns DON!!, which is the cost OP09-061's once-per-turn refund is printed to answer.",
    mulliganBecause:
      "Mulligan a hand with no ST26-002, ST26-003 or OP09-076: the only cards costing 2 or less in this deck are Events -- a [Main] removal with nothing to remove yet, and a [Counter] that is never a play.",
  });
}

const returnTwoForTheRefund = preferAmong(
  "Return exactly 2 DON!!: the Leader refunds 2 for a return of 2 or more, so 2 is the threshold and anything above it is given away",
)
  .as("return-count")
  .by(WEIGHT.deck)
  .when((t) => !t.leaderReactionSpent)
  .effect((action) => {
    const option = action.option;
    if (option.kind !== "don-return-count") return false;
    if (option.count === 2) return 3;
    if (option.count === 1) return 2;
    return 1 / option.count;
  });

const FINISHER = "OP05-119";

// Must check hand and activeDon rather than offered plays: finisherLast vetoes playing OP05-119, so it is absent post-veto.
const finisherCastable = (t: Tactics): boolean =>
  t.observation.self.activeDon >= 10 &&
  t.observation.self.hand.some((card) => card.cardNumber === FINISHER);

const attackOffered = (t: Tactics): boolean =>
  t.observation.legalActions.some((action) => action.type === "attack");

const finisherLast = never(
  "Attack with everything before OP05-119: its On Play buries the rest of the board, so an attack not made first is lost",
)
  .as("finisher-last")
  .when((t) => finisherCastable(t) && attackOffered(t))
  .action((action) => action.type !== "attack" && action.type !== "pass");

const finisherLastAttack = mustAct(
  "Do not end the turn holding a castable OP05-119 while a body can still swing: the attack is free, the body is buried either way",
)
  .as("finisher-last-attack")
  .when(finisherCastable)
  .insteadOfPass(attackOffered);

const ROBIN = "ST26-003";

const holdRobin = never(
  "Keep ST26-003 Nico Robin for her 2000 Counter: on the board she buys one DON!!, which OP09-076 Zoro buys without spending a Counter card",
)
  .as("hold-robin")
  .play((card) => card.cardNumber === ROBIN);

export function createSt26LuffyModules(): PolicyModule[] {
  return heuristicModules("st26-luffy", [
    returnTwoForTheRefund,
    finisherLast,
    finisherLastAttack,
    holdRobin,
  ]);
}
