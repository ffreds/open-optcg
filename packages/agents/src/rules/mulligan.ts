import type { GameObservation } from "@one-piece-sim/protocol";
import { decision, type PolicyDecision } from "./generic-policy.js";
import type { PolicyContext, PolicyModule } from "./policy-module.js";

export interface MulliganRule {
  id: string;
  keep: (observation: GameObservation) => boolean;
  keepBecause: string;
  mulliganBecause: string;
  applies?: (context: PolicyContext) => boolean;
}

export function createMulliganModule(rule: MulliganRule): PolicyModule {
  return {
    id: rule.id,
    ...(rule.applies ? { applies: rule.applies } : {}),
    decide: ({ observation }): PolicyDecision | undefined => {
      const offers = observation.legalActions.filter(
        (action) => action.type === "mulligan-decision",
      );
      if (offers.length === 0) return undefined;
      const keep = rule.keep(observation);
      const chosen = offers.find(
        (action) => action.decision === (keep ? "keep" : "mulligan"),
      );
      if (!chosen) return undefined;
      return decision(chosen, keep ? rule.keepBecause : rule.mulliganBecause);
    },
  };
}

export const DECKS_ON_THE_GENERIC_MULLIGAN: readonly string[] = [
  "OP17-079",
  "OP16-080",
  "OP11-041",
  "OP16-060",
  "ST29-001",
  "OP17-099",
  "OP15-022",
  "OP11-021",
  "ST37-001",
  "ST38-001",
];
