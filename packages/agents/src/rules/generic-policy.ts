import type {
  GameObservation,
  KnownCardRef,
  LegalAction,
} from "@one-piece-sim/protocol";
import { incomingLeaderDamage, nextTurnLeaderDamage } from "./combat.js";

export interface PolicyDecision {
  action: LegalAction;
  reasons: string[];
  moduleId?: string;
  narrowedBy?: readonly string[];
}

export interface CounterPolicyOptions {
  protectedCards?: ReadonlySet<string>;
  economicalCharacterDefense?: boolean;
  characterDefensePower?: (cardNumber: string) => number;
  counterEventBeatsCards?: number;
  refreshedBoardHorizonAtLife?: number;
}

const DEFAULT_REFRESHED_BOARD_HORIZON = 2;

export type AttackAction = Extract<LegalAction, { type: "attack" }>;
export type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;
type CounterAction = Extract<LegalAction, { type: "counter" }>;

// Area replacements and wrappers reuse sourceCardNumber, so effectKind must also be mechanic-choice.
export function isOwnChoice(action: EffectAction, source: string): boolean {
  return (
    action.sourceCardNumber === source &&
    action.effectKind === "mechanic-choice"
  );
}

export function optionCard(action: EffectAction) {
  return action.option.kind === "card" ? action.option : undefined;
}

export function isOptionCardIn(
  action: EffectAction,
  owner: "self" | "opponent",
  ...zones: readonly string[]
): boolean {
  const option = optionCard(action);
  return (
    option !== undefined &&
    option.owner === owner &&
    zones.includes(option.zone)
  );
}

export function nonSkipEffects(
  effects: readonly EffectAction[],
): EffectAction[] {
  return effects.filter((action) => action.option.kind !== "skip");
}

export function bestSearchResult(
  effects: readonly EffectAction[],
  value: (cardNumber: string) => number,
  among?: (card: KnownCardRef) => boolean,
): EffectAction | undefined {
  return nonSkipEffects(effects)
    .filter((action) => {
      const card = optionCard(action)?.card;
      return card !== undefined && (among?.(card) ?? true);
    })
    .sort(
      (left, right) =>
        value(optionCardNumberOf(right)) - value(optionCardNumberOf(left)),
    )[0];
}

export function isSearchResult(action: EffectAction): boolean {
  if (action.destination?.zone !== "hand") return false;
  if (action.destination.player !== "self") return false;
  const option = optionCard(action);
  return (
    option !== undefined &&
    option.owner === "self" &&
    (option.zone === "deck" || option.zone === "revealed")
  );
}

export function optionCardCost(action: EffectAction): number {
  return optionCard(action)?.card.cost ?? 0;
}

export function optionCardNumberOf(action: EffectAction): string {
  return optionCard(action)?.card.cardNumber ?? "";
}

export function optionCurrentPower(action: EffectAction): number {
  const option = optionCard(action);
  return option?.currentPower ?? option?.card.power ?? 0;
}

export function decision(
  action: LegalAction,
  ...reasons: string[]
): PolicyDecision {
  return { action, reasons };
}

function chooseDonReturn(
  effects: readonly EffectAction[],
): PolicyDecision | undefined {
  const options = effects.filter(
    (action) => action.option.kind === "don-return",
  );
  if (options.length === 0) return undefined;
  const rank = (action: EffectAction): number => {
    const option = action.option;
    if (option.kind !== "don-return") return 4;
    if (option.pool === "rested") return 0;
    if (option.pool === "active") return 1;
    return 2;
  };
  const best = [...options].sort((left, right) => {
    const byPool = rank(left) - rank(right);
    if (byPool !== 0) return byPool;
    const available = (action: EffectAction): number =>
      action.option.kind === "don-return" ? action.option.available : 0;
    return available(right) - available(left);
  })[0]!;
  return decision(best, "Pay DON!! −N with the least useful DON!! available.");
}

export function chooseStrongestOpponentTarget(
  effects: readonly EffectAction[],
): PolicyDecision | undefined {
  const targets = effects.filter((action) =>
    isOptionCardIn(action, "opponent", "board"),
  );
  if (targets.length === 0) return undefined;
  const best = [...targets].sort(
    (left, right) => optionCurrentPower(right) - optionCurrentPower(left),
  )[0]!;
  return decision(best, "Apply the effect to the strongest target.");
}

const ATTACK_ONLY_KEYWORDS = new Set(["Unblockable", "Double Attack"]);

const RUSH_KEYWORDS = new Set(["Rush", "Rush: Character"]);

function chooseDamageReplacement(
  observation: GameObservation,
  effects: readonly EffectAction[],
): PolicyDecision | undefined {
  const takeDamage = effects.find(
    (action) =>
      (action.effectKind === "damage-replacement" &&
        action.option.kind === "skip") ||
      (action.option.kind === "mode" && action.option.mode === "take-damage"),
  );
  if (!takeDamage) return undefined;
  if (observation.self.lifeCount > 0) {
    return decision(
      takeDamage,
      "Take the damage: a Life card is cheaper than the Character.",
    );
  }
  const replace = effects.find((action) => action !== takeDamage);
  return replace
    ? decision(replace, "Trash the Character: the damage would lose the game.")
    : undefined;
}

export function chooseCostWithNoTarget(
  effects: readonly EffectAction[],
): PolicyDecision | undefined {
  if (effects[0]?.effectKind !== "st34-don-minus-ko") return undefined;
  if (effects.some((action) => action.option.kind === "card")) return undefined;
  const skip = effects.find((action) => action.option.kind === "skip");
  return skip
    ? decision(skip, "Keep the DON!!: there is no Character to K.O.")
    : undefined;
}

export function chooseKeywordGrantTarget(
  observation: GameObservation,
  effects: readonly EffectAction[],
): PolicyDecision | undefined {
  const grants = effects.find((action) => action.grants)?.grants;
  if (!grants?.expiresThisTurn) return undefined;
  const wantsRush = RUSH_KEYWORDS.has(grants.keyword);
  if (!wantsRush && !ATTACK_ONLY_KEYWORDS.has(grants.keyword)) return undefined;

  const eligible = effects.filter((action) => {
    const option = optionCard(action);
    if (!option || option.owner !== "self" || option.zone !== "board") {
      return false;
    }
    const card = observation.self.board.find(
      (candidate) => candidate.instanceId === option.card.instanceId,
    );
    if (!card || card.rested) return false;
    if ((card.cannotAttackUntilTurn ?? -1) >= observation.turn) return false;
    return wantsRush ? Boolean(card.summoningSick) : !card.summoningSick;
  });
  if (eligible.length === 0) return undefined;

  const best = [...eligible].sort(
    (left, right) => optionCurrentPower(right) - optionCurrentPower(left),
  )[0]!;
  return decision(
    best,
    wantsRush
      ? `Give ${grants.keyword} to the strongest Character it lets attack this turn.`
      : `Give ${grants.keyword} to the strongest Character that can still attack this turn.`,
  );
}

export function chooseBattleDebuffTarget(
  observation: GameObservation,
  effects: readonly EffectAction[],
): PolicyDecision | undefined {
  const battle = observation.activeBattle;
  if (!battle) return undefined;
  const opposing =
    observation.turnPlayer === observation.viewer
      ? battle.targetInstanceId
      : battle.attackerInstanceId;
  const target = effects.find((action) => {
    if ((action.modifiesPower?.amount ?? 0) >= 0) return false;
    const option = optionCard(action);
    return (
      option !== undefined &&
      option.owner === "opponent" &&
      option.zone === "board" &&
      option.card.instanceId === opposing
    );
  });
  if (!target) return undefined;
  return decision(
    target,
    "Put the debuff on the card in this battle: anywhere else it decides nothing.",
  );
}

export function pass(actions: readonly LegalAction[]): LegalAction {
  const action = actions.find((candidate) => candidate.type === "pass");
  if (!action) throw new Error("NO_LEGAL_ACTION");
  return action;
}

// "pass" can be absent when a mustAct module vetoes it; undefined means declining is forbidden.
export function passOrNone(
  actions: readonly LegalAction[],
): LegalAction | undefined {
  return actions.find((candidate) => candidate.type === "pass");
}

export function selfLeaderId(observation: GameObservation): string {
  return `${observation.viewer}-leader`;
}

export function opponentLeaderId(observation: GameObservation): string {
  return `${observation.viewer === "p1" ? "p2" : "p1"}-leader`;
}

// Prefer action.attackPower over board currentPower; "while attacking" modifiers only activate once the attack opens and are simulated there.
export function attackerPower(
  observation: GameObservation,
  action: AttackAction,
): number {
  if (action.attackPower !== undefined) return action.attackPower;
  if (action.attackerInstanceId === selfLeaderId(observation)) {
    return observation.self.leader.currentPower;
  }
  return (
    observation.self.board.find(
      (card) => card.instanceId === action.attackerInstanceId,
    )?.currentPower ?? 0
  );
}

export function targetPower(
  observation: GameObservation,
  action: AttackAction,
): number {
  if (action.targetInstanceId === opponentLeaderId(observation)) {
    return observation.opponent.leader.currentPower;
  }
  return (
    observation.opponent.board.find(
      (card) => card.instanceId === action.targetInstanceId,
    )?.currentPower ?? Number.POSITIVE_INFINITY
  );
}

export function viableAttacks(
  observation: GameObservation,
  actions: readonly LegalAction[],
): AttackAction[] {
  return actions.filter(
    (action): action is AttackAction =>
      action.type === "attack" &&
      attackerPower(observation, action) >= targetPower(observation, action),
  );
}

export function mustPreventCurrentLeaderHit(
  observation: GameObservation,
  horizonAtLife: number = DEFAULT_REFRESHED_BOARD_HORIZON,
): boolean {
  const battle = observation.activeBattle;
  if (!battle || !battle.targetInstanceId.endsWith("-leader")) return false;
  const currentDamage =
    battle.attackPower >= battle.targetPower + battle.counterPower
      ? battle.lifeCost
      : 0;
  const threats =
    observation.self.lifeCount <= horizonAtLife
      ? nextTurnLeaderDamage(observation)
      : incomingLeaderDamage(observation);
  return currentDamage + threats >= observation.self.lifeCount;
}

function mustBlockCurrentLeaderHit(observation: GameObservation): boolean {
  const battle = observation.activeBattle;
  if (!battle || !battle.targetInstanceId.endsWith("-leader")) return false;
  const currentDamage =
    battle.attackPower >= battle.targetPower + battle.counterPower
      ? battle.lifeCost
      : 0;
  return (
    currentDamage + incomingLeaderDamage(observation) >=
    observation.self.lifeCount
  );
}

type BlockAction = Extract<LegalAction, { type: "block" }>;

function cheapestSurvivingBlock(
  observation: GameObservation,
  blocks: readonly BlockAction[],
): BlockAction {
  const power = new Map(
    observation.self.board.map((card) => [card.instanceId, card.currentPower]),
  );
  // Redirect block actions use the Leader as the block target, which is absent from self.board.
  power.set(
    `${observation.viewer}-leader`,
    observation.self.leader.currentPower,
  );
  const attackPower = observation.activeBattle?.attackPower;
  const survives = (block: BlockAction) =>
    attackPower !== undefined &&
    (power.get(block.blockerInstanceId) ?? 0) > attackPower;
  return [...blocks].sort(
    (left, right) =>
      Number(survives(right)) - Number(survives(left)) ||
      (power.get(left.blockerInstanceId) ?? 0) -
        (power.get(right.blockerInstanceId) ?? 0),
  )[0]!;
}

export function chooseGenericBlock(
  observation: GameObservation,
  actions: readonly LegalAction[],
): PolicyDecision | undefined {
  const blocks = actions.filter(
    (action): action is Extract<LegalAction, { type: "block" }> =>
      action.type === "block",
  );
  if (blocks.length === 0) return undefined;
  const declining = passOrNone(actions);
  const required = mustBlockCurrentLeaderHit(observation);
  if (declining && !required) {
    return decision(
      declining,
      "Preserve Blockers because this hit is not required to survive the remaining attacks.",
    );
  }
  const block = cheapestSurvivingBlock(observation, blocks);
  return decision(
    block,
    required
      ? "Block the cheapest way because the projected attack count otherwise exceeds remaining Life."
      : "Block the cheapest way because declining this hit is no longer an option.",
  );
}

function bestCounterCombination(
  observation: GameObservation,
  actions: readonly LegalAction[],
  required: number,
  protectedCards: ReadonlySet<string>,
): CounterAction[] | undefined {
  const options = actions
    .filter((action): action is CounterAction => action.type === "counter")
    .map((action) => {
      const card = observation.self.hand.find(
        (candidate) => candidate.instanceId === action.cardInstanceId,
      );
      return {
        action,
        power: action.counterPower ?? card?.currentCounter ?? 0,
        protected: protectedCards.has(card?.cardNumber ?? "") ? 1 : 0,
      };
    });
  const combinations = new Map<number, Array<(typeof options)[number]>>([
    [0, []],
  ]);
  const strategicLoss = (combination: Array<(typeof options)[number]>) =>
    combination.reduce((total, option) => total + option.protected, 0);
  const isBetter = (
    candidate: Array<(typeof options)[number]>,
    existing: Array<(typeof options)[number]>,
  ) =>
    candidate.length < existing.length ||
    (candidate.length === existing.length &&
      strategicLoss(candidate) < strategicLoss(existing));

  for (const option of options) {
    for (const [power, combination] of [...combinations]) {
      const nextPower = power + option.power;
      const candidate = [...combination, option];
      const existing = combinations.get(nextPower);
      if (!existing || isBetter(candidate, existing)) {
        combinations.set(nextPower, candidate);
      }
    }
  }

  return [...combinations]
    .filter(([power]) => power >= required)
    .sort(
      ([leftPower, left], [rightPower, right]) =>
        left.length - right.length ||
        strategicLoss(left) - strategicLoss(right) ||
        leftPower - rightPower,
    )[0]?.[1]
    .sort(
      (left, right) =>
        left.protected - right.protected || right.power - left.power,
    )
    .map((option) => option.action);
}

export function willSpendToSaveCharacter(
  observation: GameObservation,
  cardNumber: string,
  shortfall: number,
  options: CounterPolicyOptions,
): boolean {
  const protectedCards = options.protectedCards ?? new Set<string>();
  if (!protectedCards.has(cardNumber)) return false;
  if (!(options.economicalCharacterDefense ?? true)) return true;
  const defenceBudget = options.characterDefensePower ?? (() => 1_000);
  return (
    shortfall <= defenceBudget(cardNumber) &&
    observation.self.lifeCount > incomingLeaderDamage(observation)
  );
}

// counterPower is 0 when the Event has no effect on this target, and undefined only when its bonus resolves dynamically.
function counterEventDefense(
  action: Extract<LegalAction, { type: "activate-counter-event" }>,
): number {
  if (action.counterPower !== undefined) return action.counterPower;
  return action.sourceCardNumber === "OP11-079"
    ? 5000
    : action.sourceCardNumber === "OP12-057"
      ? 4000
      : 3000;
}

export function chooseGenericCounter(
  observation: GameObservation,
  actions: readonly LegalAction[],
  options: CounterPolicyOptions = {},
): PolicyDecision {
  const battle = observation.activeBattle;
  const passAction = passOrNone(actions);
  if (!battle) {
    return decision(
      passAction ?? actions[0]!,
      "No active battle requires Counter.",
    );
  }
  const required =
    battle.attackPower - battle.targetPower - battle.counterPower + 1;
  if (required <= 0 && passAction) {
    return decision(
      passAction,
      "Current defense already exceeds attack power.",
    );
  }

  const protectedCards = options.protectedCards ?? new Set<string>();
  const protectsLeader = battle.targetInstanceId.endsWith("-leader");
  const protectedCharacter = observation.self.board.find(
    (card) => card.instanceId === battle.targetInstanceId,
  );
  const shouldDefend = protectsLeader
    ? mustPreventCurrentLeaderHit(
        observation,
        options.refreshedBoardHorizonAtLife ?? DEFAULT_REFRESHED_BOARD_HORIZON,
      )
    : protectedCharacter !== undefined &&
      willSpendToSaveCharacter(
        observation,
        protectedCharacter.cardNumber,
        required,
        options,
      );
  if (!shouldDefend && passAction) {
    return decision(
      passAction,
      protectsLeader
        ? "Take nonlethal Life rather than spend future defense prematurely."
        : "Do not spend hand resources protecting a replaceable Character.",
    );
  }

  const counters = actions.filter(
    (action): action is CounterAction => action.type === "counter",
  );
  const counterPower = new Map(
    observation.self.hand.map((card) => [card.instanceId, card.currentCounter]),
  );
  const available = counters.reduce(
    (total, action) =>
      total +
      (action.counterPower ?? counterPower.get(action.cardInstanceId) ?? 0),
    0,
  );
  const counterCombination = bestCounterCombination(
    observation,
    actions,
    required,
    protectedCards,
  );
  const eventDefense = actions.reduce(
    (total, action) =>
      action.type === "activate-counter-event"
        ? total + counterEventDefense(action)
        : total,
    0,
  );
  const counterEvent = actions.find((action) => {
    if (action.type !== "activate-counter-event") return false;
    const power = counterEventDefense(action);
    if (power === 0) return false;
    return required <= power || required <= available + eventDefense;
  });
  const eventBeatsCards =
    options.counterEventBeatsCards ?? Number.POSITIVE_INFINITY;
  if (
    counterEvent &&
    counterCombination &&
    counterCombination.length >= eventBeatsCards
  ) {
    return decision(
      counterEvent,
      "Use the Counter Event because it costs fewer cards than the ordinary Counter line.",
    );
  }
  if (counterCombination?.[0]) {
    return decision(
      counterCombination[0],
      `Use the ${counterCombination.length}-card Counter line that preserves the most strategic hand value.`,
    );
  }
  if (counterEvent) {
    return decision(
      counterEvent,
      "Use the Counter Event because ordinary Counter is insufficient.",
    );
  }
  return decision(
    passAction ?? actions[0]!,
    "Available Counter cannot save the target, so preserve the hand.",
  );
}

export function chooseGenericTrigger(
  actions: readonly LegalAction[],
): PolicyDecision | undefined {
  const triggers = actions.filter(
    (action) => action.type === "resolve-trigger",
  );
  if (triggers.length === 0) return undefined;
  const useful = triggers.find((action) => action.optionId !== "skip");
  return decision(
    useful ?? triggers[0]!,
    "Resolve the available beneficial Trigger.",
  );
}

export function chooseGenericRules(
  observation: GameObservation,
): PolicyDecision {
  const actions = observation.legalActions;
  if (actions.length === 1) {
    return decision(actions[0]!, "Only one legal action is available.");
  }

  const mulligan = actions.filter(
    (action) => action.type === "mulligan-decision",
  );
  if (mulligan.length > 0) {
    const keep = observation.self.hand.some((card) => card.cost <= 2);
    return decision(
      mulligan.find(
        (action) => action.decision === (keep ? "keep" : "mulligan"),
      )!,
      keep
        ? "Keep a hand with an early play."
        : "Mulligan a hand without an early play.",
    );
  }

  const effects = actions.filter((action) => action.type === "resolve-effect");
  if (effects.length > 0) {
    const donReturn = chooseDonReturn(effects);
    if (donReturn) return donReturn;
    const damage = chooseDamageReplacement(observation, effects);
    if (damage) return damage;
    const unpaid = chooseCostWithNoTarget(effects);
    if (unpaid) return unpaid;
    const debuffed = chooseBattleDebuffTarget(observation, effects);
    if (debuffed) return debuffed;
    const granted = chooseKeywordGrantTarget(observation, effects);
    if (granted) return granted;
    const strongest = chooseStrongestOpponentTarget(effects);
    if (strongest) return strongest;
    const nonSkip = nonSkipEffects(effects)[0];
    return decision(
      nonSkip ?? effects[0]!,
      "Resolve a legal beneficial effect before optional actions.",
    );
  }

  const trigger = chooseGenericTrigger(actions);
  if (trigger) return trigger;
  const block = chooseGenericBlock(observation, actions);
  if (block) return block;
  if (observation.phase === "counter") {
    return chooseGenericCounter(observation, actions);
  }

  const costs = new Map(
    observation.self.hand.map((card) => [card.instanceId, card.cost]),
  );
  const play = actions
    .filter((action) => action.type === "play-card")
    .sort(
      (left, right) =>
        (costs.get(right.cardInstanceId) ?? 0) -
        (costs.get(left.cardInstanceId) ?? 0),
    )[0];
  if (play) return decision(play, "Develop the highest-cost legal card.");

  const activation = actions.find((action) => action.type === "activate-main");
  if (activation)
    return decision(activation, "Use an available Main-phase effect.");
  const attachment = actions.find((action) => action.type === "attach-don");
  if (attachment)
    return decision(attachment, "Convert unused DON!! into attack power.");

  const attacks = viableAttacks(observation, actions);
  const leaderAttack = attacks.find(
    (action) => action.targetInstanceId === opponentLeaderId(observation),
  );
  if (leaderAttack)
    return decision(leaderAttack, "Use a viable attack to pressure Life.");
  if (attacks[0])
    return decision(attacks[0], "Use the remaining viable Character attack.");
  const declining = passOrNone(actions);
  if (declining) {
    return decision(declining, "No remaining legal action improves the turn.");
  }
  return decision(
    actions[0]!,
    "Declining is not available, so take the remaining action.",
  );
}
