import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const EARLY_BODY_COST = 3;

export function createOp05EnelMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op05-enel-mulligan",
    keep: (observation) =>
      observation.self.hand.some(
        (card) =>
          observation.cardFacts[card.cardNumber]?.category === "character" &&
          card.cost <= EARLY_BODY_COST,
      ),
    keepBecause:
      "Keep a hand with a Character the first two turns can pay for: the 4000 bodies are what the top end re-prices.",
    mulliganBecause:
      "Mulligan a hand with no Character costing 3 or less: nothing lands before turn 4.",
  });
}
