import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set([
  "OP13-072",
  "OP13-068",
  "OP13-061",
  "OP13-075",
  "OP13-065",
]);

export function createOp13RogerMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op13-roger-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a cheap ramp card or OP13-065 Shanks: the Leader is a 5000 until ten DON!!, and these are what get there.",
    mulliganBecause:
      "Mulligan a hand with no cheap ramp and no Shanks: nothing adds a DON!! before turn 5.",
  });
}
