import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { chooseGenericRules, type PolicyDecision } from "./generic-policy.js";
import { patternOf } from "./strategy/patterns.js";

export type Archetype = "aggro" | "midrange" | "control" | "unknown";

export function archetypeOf(leaderCardNumber: string): Archetype {
  return patternOf(leaderCardNumber);
}

export interface PolicyContext {
  observation: GameObservation;
  actions: readonly LegalAction[];
  selfLeader: string;
  opponentLeader: string;
}

export function policyContext(observation: GameObservation): PolicyContext {
  const selfLeader = observation.self.leader.cardNumber;
  const opponentLeader = observation.opponent.leader.cardNumber;
  return {
    observation,
    actions: observation.legalActions,
    selfLeader,
    opponentLeader,
  };
}

export type ScoreContribution =
  number | { score: number; reason: string } | undefined;

export interface PolicyModule {
  id: string;
  applies?(context: PolicyContext): boolean;
  rank?(context: PolicyContext, action: LegalAction): ScoreContribution;
  rankAmong?(context: PolicyContext, action: LegalAction): ScoreContribution;
  veto?(context: PolicyContext, action: LegalAction): string | undefined;
  decide?(context: PolicyContext): PolicyDecision | undefined;
}

function contribution(value: ScoreContribution): {
  score: number;
  reason?: string;
} {
  if (value === undefined) return { score: 0 };
  if (typeof value === "number") return { score: value };
  return { score: value.score, reason: value.reason };
}

function applyRanking(
  context: PolicyContext,
  modules: readonly PolicyModule[],
): {
  survivors: LegalAction[];
  reasons: Map<string, string[]>;
  narrowers: Set<string>;
} {
  const rankers = modules.filter((module) => module.rank !== undefined);
  const subsetRankers = modules.filter(
    (module) => module.rankAmong !== undefined,
  );
  const reasons = new Map<string, string[]>();
  const narrowers = new Set<string>();
  if (rankers.length === 0 && subsetRankers.length === 0) {
    return { survivors: [...context.actions], reasons, narrowers };
  }

  const subsetHidden = new Set<string>();
  const protectedIds = new Set<string>();
  for (const module of subsetRankers) {
    const scored = new Map<string, number>();
    const bestOfSubsetByType = new Map<string, number>();
    const worstOfSubsetByType = new Map<string, number>();
    for (const action of context.actions) {
      if (action.type === "pass") continue;
      const { score, reason } = contribution(
        module.rankAmong?.(context, action),
      );
      if (score === 0 && reason === undefined) continue;
      narrowers.add(module.id);
      scored.set(action.actionId, score);
      if (reason) {
        reasons.set(action.actionId, [
          ...(reasons.get(action.actionId) ?? []),
          reason,
        ]);
      }
      const best = bestOfSubsetByType.get(action.type);
      if (best === undefined || score > best) {
        bestOfSubsetByType.set(action.type, score);
      }
      const worst = worstOfSubsetByType.get(action.type);
      if (worst === undefined || score < worst) {
        worstOfSubsetByType.set(action.type, score);
      }
    }
    for (const [actionId, score] of scored) {
      const action = context.actions.find(
        (candidate) => candidate.actionId === actionId,
      );
      if (!action) continue;
      const best = bestOfSubsetByType.get(action.type);
      if (best === undefined) continue;
      // Skip ties (worst === best) so an indifferent module does not add everything to protectedIds and undo another module's narrowing.
      if (worstOfSubsetByType.get(action.type) === best) continue;
      if (score < best) subsetHidden.add(actionId);
      else protectedIds.add(actionId);
    }
  }
  for (const actionId of protectedIds) subsetHidden.delete(actionId);

  if (rankers.length === 0) {
    const survivors = keepOnePerType(context, subsetHidden);
    return { survivors, reasons, narrowers };
  }

  const scores = new Map<string, number>();
  const bestByType = new Map<string, number>();
  let anyOpinion = false;
  for (const action of context.actions) {
    if (action.type === "pass") continue;
    let total = 0;
    const because: string[] = [];
    for (const module of rankers) {
      const { score, reason } = contribution(module.rank?.(context, action));
      if (score === 0 && reason === undefined) continue;
      anyOpinion = true;
      narrowers.add(module.id);
      total += score;
      if (reason) because.push(reason);
    }
    scores.set(action.actionId, total);
    if (because.length > 0) reasons.set(action.actionId, because);
    const best = bestByType.get(action.type);
    if (best === undefined || total > best) bestByType.set(action.type, total);
  }
  if (!anyOpinion) {
    const survivors = keepOnePerType(context, subsetHidden);
    return { survivors, reasons, narrowers };
  }

  const hidden = new Set(
    context.actions
      .filter((action) => {
        if (action.type === "pass") return false;
        if (subsetHidden.has(action.actionId)) return true;
        const best = bestByType.get(action.type);
        return best !== undefined && (scores.get(action.actionId) ?? 0) < best;
      })
      .map((action) => action.actionId),
  );
  const survivors = keepOnePerType(context, hidden, scores);
  return { survivors, reasons, narrowers };
}

// Independent rank modules can union hidden sets to empty an action type; keepOnePerType guarantees at least one survivor per type.
function keepOnePerType(
  context: PolicyContext,
  hidden: ReadonlySet<string>,
  scores?: ReadonlyMap<string, number>,
): LegalAction[] {
  const survivors = context.actions.filter(
    (action) => !hidden.has(action.actionId),
  );
  const survivingTypes = new Set(survivors.map((action) => action.type));
  const rescued: LegalAction[] = [];
  for (const action of context.actions) {
    if (action.type === "pass") continue;
    if (survivingTypes.has(action.type)) continue;
    const best = rescued.find((candidate) => candidate.type === action.type);
    if (!best) {
      rescued.push(action);
      continue;
    }
    const score = (candidate: LegalAction): number =>
      scores?.get(candidate.actionId) ?? 0;
    if (score(action) > score(best)) {
      rescued.splice(rescued.indexOf(best), 1, action);
    }
  }
  if (rescued.length === 0) return survivors;
  // Rebuild in original legalActions order rather than appending rescued actions so resolver tie-breaking stays deterministic.
  const keep = new Set([...survivors, ...rescued].map((a) => a.actionId));
  return context.actions.filter((action) => keep.has(action.actionId));
}

// Play vetoes must run first because attachment vetoes inspect remaining affordable plays and would otherwise deadlock over DON!!.
function withoutVetoedPlays(
  context: PolicyContext,
  vetoed: ReadonlySet<string>,
): PolicyContext {
  const survivors = context.actions.filter(
    (action) => !vetoed.has(action.actionId),
  );
  if (survivors.length === context.actions.length) return context;
  return {
    ...context,
    actions: survivors,
    // Fresh observation object required so identity-cached deriveTactics recomputes against the narrowed legalActions.
    observation: { ...context.observation, legalActions: survivors },
  };
}

export function resolveWithModules(
  observation: GameObservation,
  modules: readonly PolicyModule[],
): PolicyDecision {
  const fullContext = policyContext(observation);
  const active = modules.filter(
    (module) => module.applies?.(fullContext) ?? true,
  );

  const vetoed = new Set<string>();
  const vetoReasons = new Set<string>();
  const passVetoReasons = new Set<string>();
  const passIds = new Set<string>();
  const vetoers = new Set<string>();
  const passVetoers = new Set<string>();
  const sweep = (context: PolicyContext, plays: boolean): void => {
    for (const action of context.actions) {
      if ((action.type === "play-card") !== plays) continue;
      for (const module of active) {
        const reason = module.veto?.(context, action);
        if (reason === undefined) continue;
        if (action.type === "pass") {
          passIds.add(action.actionId);
          passVetoReasons.add(reason);
          passVetoers.add(module.id);
          continue;
        }
        vetoed.add(action.actionId);
        vetoReasons.add(reason);
        vetoers.add(module.id);
      }
    }
  };
  sweep(fullContext, true);
  sweep(withoutVetoedPlays(fullContext, vetoed), false);
  if (passIds.size > 0) {
    const othersSurvive = fullContext.actions.some(
      (action) => action.type !== "pass" && !vetoed.has(action.actionId),
    );
    if (othersSurvive) {
      for (const id of passIds) vetoed.add(id);
      for (const reason of passVetoReasons) vetoReasons.add(reason);
      for (const id of passVetoers) vetoers.add(id);
    }
  }
  const vetoSurvivors = fullContext.actions.filter(
    (action) => !vetoed.has(action.actionId),
  );
  const afterVeto: PolicyContext =
    vetoSurvivors.length > 0 &&
    vetoSurvivors.length < fullContext.actions.length
      ? { ...fullContext, actions: vetoSurvivors }
      : fullContext;

  const {
    survivors,
    reasons: rankReasons,
    narrowers,
  } = applyRanking(afterVeto, active);
  const narrowedBy = [...new Set([...vetoers, ...narrowers])].sort();
  const context: PolicyContext =
    survivors.length < afterVeto.actions.length
      ? { ...afterVeto, actions: survivors }
      : afterVeto;
  const visible = new Set(context.actions.map((action) => action.actionId));
  // Keep vetoed pass in decideActions (hidden via visible) because policies call pass(actions) and throw NO_LEGAL_ACTION if absent.
  const vetoedPass = fullContext.actions.filter(
    (action) => action.type === "pass" && vetoed.has(action.actionId),
  );
  const decideActions = [...context.actions, ...vetoedPass];
  const decideContext: PolicyContext =
    vetoedPass.length > 0 ? { ...context, actions: decideActions } : context;
  const decideObservation =
    context === fullContext
      ? observation
      : { ...observation, legalActions: [...decideActions] };
  const fallbackObservation =
    context === fullContext
      ? observation
      : { ...observation, legalActions: [...context.actions] };

  for (const module of active) {
    const decided = module.decide?.({
      ...decideContext,
      observation: decideObservation,
    });
    if (!decided) continue;
    // This is a trust boundary: `decided` comes from an arbitrary registered
    // module, and `PolicyDecision.action` being declared non-optional is a
    // promise the type system cannot enforce here. Several policies build a
    // decision as `decision(actions[0]!, …)`, and `no-non-null-assertion` is off
    // repo-wide, so a policy whose guard is wrong hands back an undefined action
    // that types as present. Every current call site was checked and is guarded,
    // which is why the rule below fires -- but falling through to the next
    // module is strictly better than a TypeError mid-match, and the next module
    // to be registered has not been checked yet.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!decided.action) continue;
    const chosen = decided.action;
    if (!visible.has(chosen.actionId)) continue;
    const narrowing = [
      ...vetoReasons,
      ...(rankReasons.get(chosen.actionId) ?? []),
    ];
    return {
      ...decided,
      ...(narrowing.length > 0
        ? { reasons: [...decided.reasons, ...narrowing] }
        : {}),
      moduleId: module.id,
      ...(narrowedBy.length > 0 ? { narrowedBy } : {}),
    };
  }

  return generic(fallbackObservation, narrowedBy);
}

function generic(
  observation: GameObservation,
  narrowedBy: readonly string[],
): PolicyDecision {
  const decision = chooseGenericRules(observation);
  return narrowedBy.length > 0 ? { ...decision, narrowedBy } : decision;
}

export function decideModule(
  id: string,
  policy: (observation: GameObservation) => PolicyDecision | undefined,
): PolicyModule {
  return { id, decide: (context) => policy(context.observation) };
}
