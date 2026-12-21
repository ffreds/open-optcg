import type {
  Agent,
  GameObservation,
  LegalAction,
} from "@one-piece-sim/protocol";
import {
  isSimulatingAgent as acceptsSimulator,
  nextInt,
  seedRng,
  type Plan,
  type RngState,
  type Simulate,
  type SimulatingAgent,
} from "@one-piece-sim/engine-core";
import { chooseGenericRules, type PolicyDecision } from "./generic-policy.js";
import { chooseWithModules } from "./policy-chain.js";
import type { PolicyModule } from "./policy-module.js";
import { LEADERS, policiesForDeck } from "./registry.js";
import { withoutAsideCounters } from "../aside-counters.js";

export { isAsideCounter } from "../aside-counters.js";
export { acceptsSimulator, type SimulatingAgent };

export type { Agent } from "@one-piece-sim/protocol";

export class FirstLegalAgent implements Agent {
  async chooseAction(observation: GameObservation): Promise<LegalAction> {
    const action = observation.legalActions[0];
    if (!action) throw new Error("NO_LEGAL_ACTION");
    return action;
  }
}

export class SeededRandomAgent implements Agent {
  #rng: RngState;

  constructor(seed: string) {
    this.#rng = seedRng(seed);
  }

  async chooseAction(observation: GameObservation): Promise<LegalAction> {
    if (observation.legalActions.length === 0)
      throw new Error("NO_LEGAL_ACTION");
    const result = nextInt(this.#rng, observation.legalActions.length);
    this.#rng = result.state;
    return observation.legalActions[result.value]!;
  }
}

export class GenericRulesAgent implements Agent {
  async chooseAction(observation: GameObservation): Promise<LegalAction> {
    return chooseGenericRules(withoutAsideCounters(observation)).action;
  }
}

export class RulesFirstAgent extends GenericRulesAgent {}

abstract class ComposedRulesAgent implements Agent, SimulatingAgent {
  #lastDecision: PolicyDecision | undefined;
  #simulate: Simulate | undefined;
  #plan: Plan | undefined;

  useSimulator(simulate: Simulate | undefined): void {
    this.#simulate = simulate;
  }

  usePlanner(plan: Plan | undefined): void {
    this.#plan = plan;
  }

  protected simulate(): Simulate | undefined {
    return this.#simulate;
  }

  protected plan(): Plan | undefined {
    return this.#plan;
  }

  protected abstract modules(): readonly PolicyModule[];

  async chooseAction(observation: GameObservation): Promise<LegalAction> {
    const policyDecision = chooseWithModules(
      withoutAsideCounters(observation),
      this.modules(),
    );
    this.#lastDecision = policyDecision;
    return policyDecision.action;
  }

  get lastDecision(): PolicyDecision | undefined {
    return this.#lastDecision ? structuredClone(this.#lastDecision) : undefined;
  }
}

export interface RegistryAgentOptions {
  disableModules?: readonly string[];
}

export class RegistryRulesAgent extends ComposedRulesAgent {
  readonly #modules: readonly PolicyModule[];

  constructor(leaderCardNumber: string, options: RegistryAgentOptions = {}) {
    super();
    const disabled = new Set(options.disableModules ?? []);
    const isDisabled = (id: string): boolean =>
      disabled.has(id) ||
      [...disabled].some((entry) => id.startsWith(`${entry}#`));
    this.#modules = policiesForDeck(leaderCardNumber).filter(
      (module) => !isDisabled(module.id),
    );
  }

  protected override modules(): readonly PolicyModule[] {
    return this.#modules;
  }
}

export class St31RulesAgent extends RegistryRulesAgent {
  constructor(options?: RegistryAgentOptions) {
    super(LEADERS.ST31, options);
  }
}

export class St32RulesAgent extends RegistryRulesAgent {
  constructor(options?: RegistryAgentOptions) {
    super(LEADERS.ST32, options);
  }
}

export class St33RulesAgent extends RegistryRulesAgent {
  constructor(options?: RegistryAgentOptions) {
    super(LEADERS.ST33, options);
  }
}

export class St34RulesAgent extends RegistryRulesAgent {
  constructor(options?: RegistryAgentOptions) {
    super(LEADERS.ST34, options);
  }
}

export class St35RulesAgent extends RegistryRulesAgent {
  constructor(options?: RegistryAgentOptions) {
    super(LEADERS.ST35, options);
  }
}

export class St36RulesAgent extends RegistryRulesAgent {
  constructor(options?: RegistryAgentOptions) {
    super(LEADERS.ST36, options);
  }
}

export {
  chooseGenericRules,
  chooseKeywordGrantTarget,
  isSearchResult,
} from "./generic-policy.js";
export {
  chooseWithModules,
  chooseWithPolicies,
  type RulesPolicy,
} from "./policy-chain.js";
export {
  avoid,
  heuristics,
  prefer,
  preferAmong,
  type Heuristic,
  mustAct,
} from "./heuristics.js";
export { DECKS_ON_THE_GENERIC_MULLIGAN } from "./mulligan.js";
export { race } from "./race.js";
export { BUILT_IN_STRATEGY_PROFILES } from "./strategy/archetypes.js";
export {
  compileProfile,
  DEFAULT_STRATEGY_PARAMS,
  registerStrategyProfile,
  resolveProfile,
  strategyProfile,
  type StrategyParams,
} from "./strategy/profile.js";
export { leadersWithPattern, patternOf } from "./strategy/patterns.js";
export {
  createSearchValueModule,
  SEARCH_TABLES,
  tabledCards,
} from "./search-values.js";
export {
  createAreaReplacementChoiceModule,
  createSearchBlockerModule,
  createAttackOrderModule,
  createAuraAttachmentModule,
  createBoardReplacementModule,
  createReplacementBlockerModule,
  createCounterOverDyingBlockModule,
  createCounterBudgetModule,
  createDeadAttachmentModule,
  createPreCombatAttachmentModule,
  createDeadOpeningPlayModule,
  createPressThroughBlockersModule,
  createDeadBuffTriggerModule,
  createDeadTriggerModule,
  createDeadKeywordGrantModule,
  createDeadRampModule,
  createCappedRampModule,
  createInertActivationModule,
  createInertTriggerModule,
  createDeadRampTriggerModule,
  createDonReservationModule,
  createKoReachAttachmentModule,
  createLethalCloseModule,
  createKoPayoffTargetModule,
  createThreatRemovalModule,
  createTriggerDebuffTargetModule,
  createMainDebuffTargetModule,
  createStageReplacementModule,
} from "./format-heuristics.js";
export { tactics, tacticsFor } from "./tactics.js";
export {
  archetypeOf,
  decideModule,
  policyContext,
  resolveWithModules,
  type PolicyModule,
} from "./policy-module.js";
export {
  attacksAreLethal,
  incomingLeaderDamages,
  nextTurnLeaderThreats,
} from "./combat.js";
export {
  LEADERS,
  moduleScopes,
  policiesForDeck,
  registeredDecks,
  type ModuleScope,
} from "./registry.js";

export { chooseSt31Rules } from "./decks/st31-policy.js";

export {
  LEADER_TURN_ORDER,
  TURN_ORDER_GAMES,
  TURN_ORDER_MEASURED,
  TURN_ORDER_MIN_GAP,
  TURN_ORDER_MIN_GAMES,
  TURN_ORDER_MIN_Z,
  leaderWantsSecond,
  secondSeatEdge,
  secondSeatEdgeError,
  turnOrderChoice,
  type LeaderTurnOrderRecord,
  type TurnOrderChoice,
} from "./turn-order.js";
