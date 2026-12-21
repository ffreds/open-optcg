import type { GameObservation } from "@one-piece-sim/protocol";
import { chooseGenericRules, type PolicyDecision } from "./generic-policy.js";
import {
  decideModule,
  resolveWithModules,
  type PolicyModule,
} from "./policy-module.js";

export type RulesPolicy = (
  observation: GameObservation,
) => PolicyDecision | undefined;

export function chooseWithPolicies(
  observation: GameObservation,
  policies: readonly RulesPolicy[],
): PolicyDecision {
  return chooseWithModules(
    observation,
    policies.map((policy, index) => decideModule(`policy-${index}`, policy)),
  );
}

export function chooseWithModules(
  observation: GameObservation,
  modules: readonly PolicyModule[],
): PolicyDecision {
  if (modules.length === 0) return chooseGenericRules(observation);
  return resolveWithModules(observation, modules);
}
