import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set([
  "EB05-050",
  "OP13-113",
  "OP17-109",
  "OP17-107",
  "EB05-052",
  "EB04-018",
]);

export function createEb05RobinMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "eb05-robin-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep Atlas or Lilith to dig, or an early body to play before the 6-costs.",
    mulliganBecause:
      "Mulligan a hand with no 1-cost digger and no early body: it develops nothing until turn five.",
  });
}
