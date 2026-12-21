import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  decision,
  type PolicyDecision,
} from "../generic-policy.js";
import { counterWindowCloses } from "../format/defence.js";
import { createMulliganModule } from "../mulligan.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { PolicyModule } from "../policy-module.js";

const LUFFY_LEADER = "OP13-001";

const REST_STEP = 2_000;

// Coupled to mechanics/op13-battle.ts: branches are named rest-<N> and pre-filtered to affordable active DON!!.
function restCount(action: LegalAction): number | undefined {
  if (action.type !== "resolve-effect") return undefined;
  if (action.sourceCardNumber !== LUFFY_LEADER) return undefined;
  if (action.option.kind !== "mode") return undefined;
  const match = /^rest-(\d+)$/.exec(action.option.mode);
  return match ? Number(match[1]) : undefined;
}

function leaderOffer(observation: GameObservation) {
  let apply: LegalAction | undefined;
  let skip: LegalAction | undefined;
  const branches: { action: LegalAction; count: number }[] = [];
  for (const action of observation.legalActions) {
    if (
      action.type !== "resolve-effect" ||
      action.sourceCardNumber !== LUFFY_LEADER
    ) {
      return undefined;
    }
    if (action.option.kind === "skip") skip = action;
    else if (
      action.option.kind === "confirm" &&
      action.option.choice === "apply"
    ) {
      apply = action;
    } else {
      const count = restCount(action);
      if (count === undefined) return undefined;
      branches.push({ action, count });
    }
  }
  return { apply, skip, branches };
}

export function createOp13LuffyLeaderPolicy(): RulesPolicy {
  return (observation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUFFY_LEADER) return undefined;
    const battle = observation.activeBattle;
    if (!battle) return undefined;
    const offer = leaderOffer(observation);
    if (!offer) return undefined;

    const shortfall = battle.counterShortfall;
    const needed = Math.ceil(Math.max(0, shortfall) / REST_STEP);
    if (offer.apply && offer.skip) {
      if (needed === 0) {
        return decision(
          offer.skip,
          "Rest no DON!! to the Leader: the attack already fails, and the DON!! is the next attack's defence.",
        );
      }
      const affordable = Math.min(observation.self.activeDon, 5);
      if (needed <= affordable) {
        return decision(
          offer.apply,
          `Rest DON!! to the Leader: ${needed} of them win this battle.`,
        );
      }
      if (
        counterWindowCloses(
          observation,
          shortfall - affordable * REST_STEP,
          true,
        )
      ) {
        return decision(
          offer.apply,
          "Rest every DON!! to the Leader: the Counter window closes what is left.",
        );
      }
      return decision(
        offer.skip,
        "Rest no DON!! to the Leader: every DON!! still loses this battle, so keep them for the next one.",
      );
    }
    if (offer.branches.length === 0 || offer.apply || offer.skip) {
      return undefined;
    }
    const largest = offer.branches.reduce((left, right) =>
      right.count > left.count ? right : left,
    );
    const exact = offer.branches.find((branch) => branch.count === needed);
    const pick = exact ?? largest;
    return decision(
      pick.action,
      exact
        ? `Rest ${pick.count} DON!!: the fewest that win this battle.`
        : `Rest ${pick.count} DON!!: all of them, toward a save the Counter window finishes.`,
    );
  };
}

const OPENERS: ReadonlySet<string> = new Set([
  "OP01-016",
  "EB02-017",
  "EB04-002",
  "ST31-005",
  "OP14-022",
  "OP14-031",
  "OP13-016",
  "EB05-001",
]);

export function createOp13LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op13-luffy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a hand with a search, a DON!! refresher or Bonney: each is a turn this deck can take on curve.",
    mulliganBecause:
      "Mulligan a hand with no search, no refresher and no Bonney: Counter cards and stray 1-costs do nothing on the first turns.",
  });
}

const PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP14-022",
  "OP13-027",
  "OP13-118",
]);

export function createOp13LuffyCounterPolicy(): RulesPolicy {
  return (observation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUFFY_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: PROTECTED_FROM_COUNTER,
    });
  };
}
