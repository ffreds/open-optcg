import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set([
  "OP12-108",
  "OP10-065",
  "OP16-064",
  "OP16-078",
  "EB05-040",
  "P-093",
  "ST10-010",
  "P-088",
]);

export function createOp12RosinanteMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op12-rosinante-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a 1-cost searcher, the 3-card draw or a 4-cost Law to play on curve.",
    mulliganBecause:
      "Mulligan a hand with no searcher and no 4-cost Law: it finds nothing to play until the 6- and 7-costs.",
  });
}
