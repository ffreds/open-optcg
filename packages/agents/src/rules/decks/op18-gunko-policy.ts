import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set(["OP18-084", "OP18-095", "OP18-097"]);

export function createOp18GunkoMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op18-gunko-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep OP18-084 Gunko, I'm Late, I'm Very Late!! or Abyss Pentagram: the 1-costs that fill the trash the rest of the deck plays out of.",
    mulliganBecause:
      "Mulligan a hand with none of the 1-cost openers: Sleeptids and the 8- and 10-costs need a trash that is not there yet.",
  });
}
