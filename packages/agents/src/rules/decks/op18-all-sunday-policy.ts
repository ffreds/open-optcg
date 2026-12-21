import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const SEARCHER = "OP09-056";

const TWO_DROPS = new Set(["OP18-047", "OP18-051", "OP18-053", "OP18-054"]);

export function createOp18AllSundayMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op18-all-sunday-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => card.cardNumber === SEARCHER) ||
      observation.self.hand.filter((card) => TWO_DROPS.has(card.cardNumber))
        .length >= 2,
    keepBecause:
      "Keep OP09-056 Mr.3 or two 2-cost Baroque Works bodies: the board has to be wide by turn 3 for the Leader's K.O. clause to pay.",
    mulliganBecause:
      "Mulligan a hand with no Mr.3 and fewer than two 2-costs: the 5- and 9-costs do nothing on the first turns.",
  });
}
