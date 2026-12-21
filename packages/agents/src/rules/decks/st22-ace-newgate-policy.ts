import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const KEEPERS: ReadonlySet<string> = new Set([
  "ST22-002",
  "ST22-004",
  "ST22-008",
  "ST22-012",
  "ST22-014",
]);

export function createSt22AceNewgateMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st22-ace-newgate-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => KEEPERS.has(card.cardNumber)),
    keepBecause:
      "Keep a hand with a 2-to-4-cost body or ST22-002 Izo: the deck's curve needs something that can attack on turns two to four.",
    mulliganBecause:
      "Mulligan a hand with no 2-to-4-cost body and no Izo: its cheap cards are text, not pressure.",
  });
}
