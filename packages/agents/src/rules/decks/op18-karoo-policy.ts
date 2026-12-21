import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const SEARCHER = "OP13-012";

const CURVE = new Set([
  "OP18-004",
  "OP18-009",
  "OP18-010",
  "OP18-011",
  "OP18-043",
]);

export function createOp18KarooMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op18-karoo-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => card.cardNumber === SEARCHER) ||
      observation.self.hand.filter((card) => CURVE.has(card.cardNumber))
        .length >= 2,
    keepBecause:
      "Keep OP13-012 Vivi or two 2- to 4-cost bodies: the attacks start on the first turns with 3 or 4 DON!!.",
    mulliganBecause:
      "Mulligan a hand with no Vivi and fewer than two early bodies: a [Rush] deck that cannot attack until turn 5 has given up its plan.",
  });
}
