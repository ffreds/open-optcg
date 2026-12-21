import type {
  GameObservation,
  LegalAction,
  PlayerId,
} from "@one-piece-sim/protocol";
import type { Plan, SimulatedLine } from "@one-piece-sim/engine-core";

export interface FollowUpOption {
  actionId: string;
  summary: string;
}

export interface FollowUpStep {
  step: number;
  choose: string;
  conditional?: true;
  options: FollowUpOption[];
}

export interface FollowUpOffer {
  actionId: string;
  then: FollowUpStep[];
}

export interface FollowUpLimits {
  perAction: number;
  perRequest: number;
  maxDepth: number;
  maxNodes: number;
}

const defaultFollowUpLimits: FollowUpLimits = {
  perAction: 16,
  perRequest: 24,
  maxDepth: 4,
  maxNodes: 256,
};

const CONCEALED_ZONES = new Set(["deck", "revealed", "life"]);

const EXPANDABLE = new Set(["play-card", "activate-main", "attack"]);

function isOwnEffectNode(line: SimulatedLine, viewer: PlayerId): boolean {
  const legal = line.observation.legalActions;
  return (
    line.decidingPlayer === viewer &&
    legal.length > 0 &&
    legal.every((action) => action.type === "resolve-effect")
  );
}

// Must skip single-action nodes because LlmAgent.chooseAction auto-takes them; leaving them puts already-consumed IDs in the plan.
function settle(line: SimulatedLine, viewer: PlayerId): SimulatedLine {
  let node = line;
  for (let guard = 0; guard < 16; guard += 1) {
    if (!isOwnEffectNode(node, viewer)) return node;
    const legal = node.observation.legalActions;
    if (legal.length !== 1) return node;
    const next = node.advance(legal[0]!.actionId);
    if (!next) return node;
    node = next;
  }
  return node;
}

function optionsOf(line: SimulatedLine): LegalAction[] {
  return line.observation.legalActions;
}

function namesConcealedZone(action: LegalAction): boolean {
  if (action.type !== "resolve-effect") return false;
  const { option } = action;
  return option.kind === "card" && CONCEALED_ZONES.has(option.zone);
}

// Concealed-zone option checks miss post-peek choices (e.g. deck top/bottom); stop folding on any private card-revealed event.
function looksPrivately(
  node: SimulatedLine,
  viewer: PlayerId,
  eventsBefore: number,
): boolean {
  return node.observation.publicEvents
    .slice(eventsBefore)
    .some(
      (event) => event.type === "card-revealed" && event.visibleTo === viewer,
    );
}

function describeStep(action: LegalAction): string {
  return action.type === "resolve-effect"
    ? `${action.effectKind} of ${action.sourceCardNumber}`
    : "effect";
}

interface Collected {
  steps: Map<string, FollowUpOption>[];
  shapes: Set<string>[];
  labels: string[];
}

function collect(
  line: SimulatedLine,
  viewer: PlayerId,
  limits: FollowUpLimits,
  eventsBefore: number,
): Collected | undefined {
  const collected: Collected = { steps: [], shapes: [], labels: [] };
  const seen = new Set<string>();
  let walked = 0;

  const visit = (node: SimulatedLine, depth: number): boolean => {
    const settled = settle(node, viewer);
    if (!isOwnEffectNode(settled, viewer) || depth >= limits.maxDepth) {
      return true;
    }
    if (looksPrivately(settled, viewer, eventsBefore)) return false;
    walked += 1;
    if (walked > limits.maxNodes) return false;
    const legal = optionsOf(settled);
    const signature = `${depth}:${legal.map((action) => action.actionId).join(",")}`;
    (collected.shapes[depth] ??= new Set()).add(signature);
    if (seen.has(signature)) return true;
    seen.add(signature);
    const step = (collected.steps[depth] ??= new Map());
    collected.labels[depth] ??= describeStep(legal[0]!);
    for (const action of legal) {
      if (namesConcealedZone(action)) return false;
      step.set(action.actionId, {
        actionId: action.actionId,
        summary: action.summary,
      });
    }
    for (const action of legal) {
      const next = settled.advance(action.actionId);
      if (next && !visit(next, depth + 1)) return false;
    }
    return true;
  };

  return visit(line, 0) && collected.steps.length > 0 ? collected : undefined;
}

function toSteps(
  collected: Collected,
  perAction: number,
): FollowUpStep[] | undefined {
  const steps: FollowUpStep[] = [];
  let total = 0;
  for (const [depth, options] of collected.steps.entries()) {
    if (total + options.size > perAction) break;
    total += options.size;
    steps.push({
      step: depth + 1,
      choose: collected.labels[depth] ?? "effect",
      ...((collected.shapes[depth]?.size ?? 1) > 1
        ? { conditional: true as const }
        : {}),
      options: [...options.values()],
    });
  }
  return steps.length > 0 ? steps : undefined;
}

export function expandFollowUps(
  observation: GameObservation,
  plan: Plan,
  limits: FollowUpLimits = defaultFollowUpLimits,
): FollowUpOffer[] {
  if (observation.legalActions.length < 2) return [];
  const viewer = observation.viewer;
  const offers: FollowUpOffer[] = [];
  let budget = limits.perRequest;
  for (const action of observation.legalActions) {
    if (budget <= 0) break;
    if (!EXPANDABLE.has(action.type)) continue;
    const line = plan(action.actionId);
    if (!line) continue;
    const collected = collect(
      line,
      viewer,
      limits,
      observation.publicEvents.length,
    );
    if (!collected) continue;
    const steps = toSteps(collected, Math.min(limits.perAction, budget));
    if (!steps) continue;
    budget -= steps.reduce((total, step) => total + step.options.length, 0);
    offers.push({ actionId: action.actionId, then: steps });
  }
  return offers;
}

function wasOffered(
  offered: FollowUpOffer | undefined,
  index: number,
  actionId: string,
): boolean {
  return (
    offered?.then[index]?.options.some(
      (option) => option.actionId === actionId,
    ) ?? false
  );
}

// Truncate rather than reject if the ID was offered in a conditional union; rejecting deterministically re-offers the same union and loops.
export function followUpSequence(
  observation: GameObservation,
  plan: Plan,
  action: LegalAction,
  followUpIds: readonly string[],
  offered?: FollowUpOffer,
): string[] {
  const viewer = observation.viewer;
  let line = plan(action.actionId);
  if (!line) {
    throw new Error(
      `LLM_INVALID_ACTION_RESPONSE: ${action.actionId} has no follow-up decision, so it must be the only action ID.`,
    );
  }
  const steps: string[] = [];
  for (const [index, actionId] of followUpIds.entries()) {
    line = settle(line, viewer);
    if (!isOwnEffectNode(line, viewer)) {
      if (wasOffered(offered, index, actionId)) return steps;
      throw new Error(
        `LLM_INVALID_ACTION_RESPONSE: the chain after ${action.actionId} ends before ${actionId}; it has ${steps.length} step(s) to answer, not ${followUpIds.length}.`,
      );
    }
    const legal = optionsOf(line);
    const chosen = legal.find((option) => option.actionId === actionId);
    if (!chosen) {
      if (wasOffered(offered, index, actionId)) return steps;
      throw new Error(
        `LLM_INVALID_FOLLOW_UP: ${actionId} is not offered at step ${steps.length + 1} of ${action.actionId}. Choose from ${JSON.stringify(legal.map((option) => option.actionId))}.`,
      );
    }
    steps.push(chosen.actionId);
    line = line.advance(chosen.actionId)!;
  }
  return steps;
}
