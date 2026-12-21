import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const EARLY_COST = 4;

export function createOp18LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op18-luffy-mulligan",
    keep: (observation) =>
      observation.self.hand.some(
        (card) =>
          observation.cardFacts[card.cardNumber]?.category === "character" &&
          card.cost <= EARLY_COST,
      ),
    keepBecause:
      "Keep a Character at 4 or less: the reset pieces, Nami's search and the bodies that rest and K.O. are all on the early curve.",
    mulliganBecause:
      "Mulligan a hand with no Character at 4 or less: Zoro & Sogeking, OP16-035 Zoro and the 9-cost Luffy have no board to build on.",
  });
}
