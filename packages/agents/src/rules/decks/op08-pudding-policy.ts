import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set(["ST34-003", "OP17-113", "OP07-077", "OP17-074"]);

export function createOp08PuddingMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op08-pudding-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a {Big Mom Pirates} digger or OP17-074 Yamato: the payoffs cost 6 to 10, and these are what reach them.",
    mulliganBecause:
      "Mulligan a hand with no digger and no OP17-074: nothing to do on the opening turns while the 6-, 8- and 10-costs wait.",
  });
}
