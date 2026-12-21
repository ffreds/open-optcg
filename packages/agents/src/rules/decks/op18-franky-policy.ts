import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set([
  "OP18-075",
  "OP18-076",
  "OP18-077",
  "OP18-078",
  "OP18-061",
]);

export function createOp18FrankyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op18-franky-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a Stage or Iceburg: the Leader plays a Stage on turn two for a DON!! it gives back, and Iceburg finds one.",
    mulliganBecause:
      "Mulligan a hand with no Stage and no Iceburg: the Leader's activation has nothing to play, and the 6- and 10-costs wait.",
  });
}
