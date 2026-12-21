import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const EARLY_PLAYS = new Set(["OP13-113", "OP14-113", "OP14-114", "ST17-004"]);

export function createOp14HancockMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op14-hancock-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => EARLY_PLAYS.has(card.cardNumber)),
    keepBecause:
      "Keep a Lilith, Marguerite, Ran or ST17-004 Hancock: a Character to play before the 5-costs arrive.",
    mulliganBecause:
      "Mulligan a hand with no Character of cost 4 or less: it does nothing until turn five.",
  });
}
