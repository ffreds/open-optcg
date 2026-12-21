import { heuristicModules, type Heuristic } from "../heuristics.js";
import type { Archetype, PolicyModule } from "../policy-module.js";

export interface StrategyParams {
  leaderCounterBudget: number;
  lifeFloor: number;
  targetCloseTurn: number;
  targetBoardWidth: number;
}

export const DEFAULT_STRATEGY_PARAMS: StrategyParams = {
  leaderCounterBudget: 2,
  lifeFloor: 2,
  targetCloseTurn: 6,
  targetBoardWidth: 3,
};

export interface StrategyProfile {
  id: string;
  extends?: string;
  summary: string;
  pattern?: Archetype;
  leaders?: readonly string[];
  params?: Partial<StrategyParams>;
  rules?: (params: StrategyParams) => readonly Heuristic[];
}

const profiles = new Map<string, StrategyProfile>();

export function registerStrategyProfile(profile: StrategyProfile): void {
  const existing = profiles.get(profile.id);
  if (existing && existing !== profile) {
    throw new Error(`DUPLICATE_STRATEGY_PROFILE: ${profile.id}`);
  }
  profiles.set(profile.id, profile);
}

export function strategyProfile(id: string): StrategyProfile | undefined {
  return profiles.get(id);
}

export interface ResolvedProfile {
  readonly chain: readonly StrategyProfile[];
  readonly params: StrategyParams;
}

export function resolveProfile(id: string): ResolvedProfile {
  const chain: StrategyProfile[] = [];
  const seen = new Set<string>();
  let current: string | undefined = id;
  while (current !== undefined) {
    if (seen.has(current)) {
      throw new Error(`STRATEGY_PROFILE_CYCLE: ${current}`);
    }
    seen.add(current);
    const profile = profiles.get(current);
    if (!profile) throw new Error(`UNKNOWN_STRATEGY_PROFILE: ${current}`);
    chain.unshift(profile);
    current = profile.extends;
  }
  const params = chain.reduce<StrategyParams>(
    (merged, profile) => ({ ...merged, ...profile.params }),
    DEFAULT_STRATEGY_PARAMS,
  );
  return { chain, params };
}

function strategyModuleId(profileId: string): string {
  return `strategy:${profileId}`;
}

export function compileProfile(id: string): PolicyModule[] {
  const { chain, params } = resolveProfile(id);
  return chain.flatMap((profile) => {
    const rules = profile.rules?.(params) ?? [];
    if (rules.length === 0) return [];
    return heuristicModules(strategyModuleId(profile.id), rules);
  });
}
