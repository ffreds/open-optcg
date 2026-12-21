import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set(["OP15-113", "OP15-107", "OP15-108"]);

export function createOp15LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op15-luffy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a 4-cost Sky Island 6000 the Leader protects, or Nami to dig for one.",
    mulliganBecause:
      "Mulligan a hand with no protected 4-cost and no Nami: the Leader guards nothing until one lands.",
  });
}
