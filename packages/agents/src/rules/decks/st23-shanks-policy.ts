import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const KEEPERS: ReadonlySet<string> = new Set([
  "OP09-010",
  "OP09-011",
  "OP09-012",
  "OP09-014",
  "OP09-015",
  "OP09-016",
  "OP09-020",
  "ST23-003",
]);

export function createSt23ShanksMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st23-shanks-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => KEEPERS.has(card.cardNumber)),
    keepBecause:
      "Keep a hand with a 3-or-4-cost Character or OP09-020: the deck's attacks come from that slot on turns three and four.",
    mulliganBecause:
      "Mulligan a hand with no 3-or-4-cost Character and no OP09-020: its cheap cards are text, not pressure.",
  });
}
