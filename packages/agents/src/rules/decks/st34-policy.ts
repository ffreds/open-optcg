import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  attackerPower,
  bestSearchResult,
  chooseCostWithNoTarget,
  chooseGenericBlock,
  chooseGenericCounter,
  chooseGenericTrigger,
  decision,
  isSearchResult,
  nonSkipEffects,
  opponentLeaderId,
  pass,
  type PolicyDecision,
  selfLeaderId,
  viableAttacks,
} from "../generic-policy.js";
import { WEIGHT, prefer, type Heuristic } from "../heuristics.js";
import type { RulesPolicy } from "../policy-chain.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const ST34_LEADER = "OP11-062";
const ST31_LEADER = "ST21-001";

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;

const CARD_PRIORITY = new Map([
  ["ST34-004", 120],
  ["ST34-002", 105],
  ["EB03-035", 100],
  ["ST34-003", 95],
  ["ST34-001", 90],
  ["OP11-071", 85],
  ["OP11-066", 80],
  ["OP11-068", 75],
  ["P-090", 70],
  ["ST34-005", 65],
  ["OP11-065", 60],
  ["EB03-032", 55],
  ["OP11-081", 50],
  ["OP11-079", 45],
]);

const TARGET_PRIORITY = new Map([
  ["OP11-012", 100],
  ["ST31-001", 95],
  ["ST31-002", 90],
  ["OP14-015", 85],
  ["OP11-009", 80],
  ["ST31-003", 75],
]);

const COST_GUESSERS = new Set(["OP11-066", "OP11-071", "OP11-079", "OP11-081"]);

const LINLIN = "ST34-004";
const PUDDING = "EB03-035";
const CRACKER = "ST34-002";
const BRULEE = "ST34-003";
const BRULEE_TURNS = 5;
const TABLE_TOP = 120;

const PROTECTED_CARDS = new Set([
  "ST34-001",
  "ST34-002",
  "EB03-035",
  "OP11-066",
  "OP11-071",
  "ST34-004",
]);

function cardValue(cardNumber: string): number {
  return CARD_PRIORITY.get(cardNumber) ?? 0;
}

function chooseEffect(
  observation: GameObservation,
  effects: EffectAction[],
): PolicyDecision {
  const nonSkip = nonSkipEffects(effects);
  const kind = effects[0]?.effectKind;
  const unpaid = chooseCostWithNoTarget(effects);
  if (unpaid) return unpaid;

  if (kind === "katakuri-leader") {
    const apply = nonSkip.find((action) => action.optionId === "apply");
    const battle = observation.activeBattle;

    const defending =
      battle?.targetInstanceId === selfLeaderId(observation)
        ? battle
        : undefined;
    const defence = defending
      ? defending.targetPower + defending.counterPower
      : 0;
    const economicalDefense =
      defending !== undefined &&
      defending.attackPower >= defence &&
      defending.attackPower < defence + 1_000;
    const hasCharacterKatakuri = observation.self.board.some(
      (card) => card.cardNumber === "ST34-001",
    );
    const knowsTop = observation.self.knowledge.opponentDeckTop !== null;
    const hasReadyGuesser = observation.self.board.some(
      (card) => COST_GUESSERS.has(card.cardNumber) && !card.rested,
    );
    const surplusDon =
      observation.self.activeDon >
      Math.min(...observation.self.hand.map((card) => card.cost), 99);
    const choice =
      hasCharacterKatakuri ||
      economicalDefense ||
      (hasReadyGuesser && !knowsTop && surplusDon)
        ? apply
        : undefined;
    return decision(
      choice ?? effects.find((action) => action.optionId === "skip")!,
      choice
        ? hasCharacterKatakuri || economicalDefense
          ? "Use Katakuri when it ramps through Character Katakuri or saves the battle."
          : "Spend surplus DON!! to see the top card before a guesser resolves."
        : "Preserve the DON!! curve instead of paying for an unnecessary +1000.",
    );
  }

  // Matches both imperative st34-guess-cost (cost:N) and DSL guessDeckTopCost (cost-N) optionIds.
  const guessOptions = new Map(
    effects.flatMap((action) => {
      const match = /^cost[-:](\d+)$/.exec(action.optionId);
      return match ? ([[Number(match[1]), action]] as const) : [];
    }),
  );
  if (guessOptions.size > 0) {
    const known = observation.self.knowledge.opponentDeckTop;
    const preferredCost =
      known?.cost ??
      (observation.opponent.leader.cardNumber === ST31_LEADER ? 1 : 4);
    const guess = guessOptions.get(preferredCost);
    return decision(
      guess ?? effects[0]!,
      known
        ? `Name cost ${preferredCost}: the opponent's top card is already known to be ${known.name}.`
        : `Guess the opponent deck's highest-frequency cost (${preferredCost}).`,
    );
  }

  if (effects.some(isSearchResult)) {
    return decision(
      bestSearchResult(effects, cardValue) ?? effects[0]!,
      "Take the highest-value Big Mom Pirates search result.",
    );
  }

  const hand = new Map(
    observation.self.hand.map((card) => [card.instanceId, card]),
  );
  if (kind === "free-play") {
    const choice = [...nonSkip]
      .filter((action) => hand.has(action.optionId))
      .sort((left, right) => {
        const leftCard = hand.get(left.optionId);
        const rightCard = hand.get(right.optionId);
        return (
          cardValue(rightCard?.cardNumber ?? "") -
            cardValue(leftCard?.cardNumber ?? "") ||
          (rightCard?.cost ?? 0) - (leftCard?.cost ?? 0)
        );
      })[0];
    return decision(
      choice ?? effects[0]!,
      "Free-play the highest-value legal Character.",
    );
  }

  if (kind === "st34-discard") {
    const discard = [...nonSkip]
      .filter((action) => hand.has(action.optionId))
      .sort((left, right) => {
        const leftCard = hand.get(left.optionId);
        const rightCard = hand.get(right.optionId);
        return (
          cardValue(leftCard?.cardNumber ?? "") -
            cardValue(rightCard?.cardNumber ?? "") ||
          (leftCard?.counter ?? 0) - (rightCard?.counter ?? 0)
        );
      })[0];
    return decision(
      discard ?? effects[0]!,
      "Trash the lowest-value hand card.",
    );
  }

  if (kind === "st34-power-boost") {
    const leader = nonSkip.find(
      (action) => action.optionId === selfLeaderId(observation),
    );
    return decision(
      leader ?? nonSkip[0] ?? effects[0]!,
      "Put Flampe's temporary power on the best available Katakuri attacker.",
    );
  }

  const opponent = new Map(
    observation.opponent.board.map((card) => [card.instanceId, card]),
  );
  const target = [...nonSkip]
    .filter((action) => opponent.has(action.optionId))
    .sort((left, right) => {
      const leftCard = opponent.get(left.optionId);
      const rightCard = opponent.get(right.optionId);
      return (
        (TARGET_PRIORITY.get(rightCard?.cardNumber ?? "") ?? 0) -
          (TARGET_PRIORITY.get(leftCard?.cardNumber ?? "") ?? 0) ||
        (rightCard?.currentPower ?? 0) - (leftCard?.currentPower ?? 0) ||
        (rightCard?.cost ?? 0) - (leftCard?.cost ?? 0)
      );
    })[0];
  return decision(
    target ?? nonSkip[0] ?? effects[0]!,
    "Resolve the highest-value ST34 target or effect option.",
  );
}

export const ST34_PLAY_RULES: readonly Heuristic[] = [
  prefer("Develop the highest-value Big Mom Pirates card.")
    .as("develop-by-value")
    .by(WEIGHT.deck)
    .play((card) => cardValue(card.cardNumber) / TABLE_TOP),

  prefer(
    "Cast Charlotte Linlin, the deck's only finisher, whenever the ramp reaches ten.",
  )
    .as("linlin-finisher")
    .by(WEIGHT.deck)
    .play((card) => card.cardNumber === LINLIN),

  prefer(
    "Land the ramp bodies, whose 4-cost bodies this deck wants regardless.",
  )
    .as("ramp-bodies")
    .by(WEIGHT.subArchetype)
    .play((card) => [PUDDING, CRACKER].includes(card.cardNumber)),

  prefer("Dig with Brulee early, while there is still a curve to find.")
    .as("brulee-early")
    .when((t) => t.turn <= BRULEE_TURNS)
    .by(WEIGHT.archetype)
    .play((card) => card.cardNumber === BRULEE),
];

function chooseAttachment(
  observation: GameObservation,
  actions: readonly LegalAction[],
): Extract<LegalAction, { type: "attach-don" }> | undefined {
  const legalAttackers = new Set(
    actions
      .filter((action) => action.type === "attack")
      .map((action) => action.attackerInstanceId),
  );
  const board = new Map(
    observation.self.board.map((card) => [card.instanceId, card]),
  );
  const leaderPower = observation.opponent.leader.currentPower;
  return actions
    .filter(
      (action): action is Extract<LegalAction, { type: "attach-don" }> =>
        action.type === "attach-don" &&
        legalAttackers.has(action.targetInstanceId) &&
        action.targetInstanceId !== selfLeaderId(observation),
    )
    .filter((action) => {
      const power = board.get(action.targetInstanceId)?.currentPower ?? 0;
      return power < leaderPower || power === 6000 || power === 8000;
    })
    .sort(
      (left, right) =>
        (board.get(right.targetInstanceId)?.currentPower ?? 0) -
        (board.get(left.targetInstanceId)?.currentPower ?? 0),
    )[0];
}

function chooseAttack(
  observation: GameObservation,
  actions: readonly LegalAction[],
): LegalAction | undefined {
  const attacks = viableAttacks(observation, actions);
  const opponentLeader = opponentLeaderId(observation);
  const leaderPressure = attacks
    .filter((action) => action.targetInstanceId === opponentLeader)
    .sort(
      (left, right) =>
        attackerPower(observation, left) - attackerPower(observation, right),
    )[0];
  if (observation.opponent.lifeCount <= 2 && leaderPressure) {
    return leaderPressure;
  }
  const engineTarget = [...attacks]
    .filter((action) => action.targetInstanceId !== opponentLeader)
    .sort((left, right) => {
      const value = (action: typeof left) => {
        const target = observation.opponent.board.find(
          (card) => card.instanceId === action.targetInstanceId,
        );
        return TARGET_PRIORITY.get(target?.cardNumber ?? "") ?? 0;
      };
      return value(right) - value(left);
    })[0];
  return engineTarget ?? leaderPressure ?? attacks[0];
}

export function createSt34MulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st34-mulligan",
    keep: (observation) => {
      const hand = new Set(
        observation.self.hand.map((card) => card.cardNumber),
      );
      return (
        hand.has("ST34-003") ||
        hand.has("ST34-002") ||
        hand.has("EB03-035") ||
        hand.has("ST34-001")
      );
    },
    keepBecause: "Keep a functional ST34 ramp or search opener.",
    mulliganBecause: "Mulligan for Brulee, ramp, or Character Katakuri.",
  });
}

export function createSt34RulesPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== ST34_LEADER) return undefined;
    const actions = observation.legalActions;

    const effects = actions.filter(
      (action): action is EffectAction => action.type === "resolve-effect",
    );
    if (effects.length > 0) return chooseEffect(observation, effects);
    const trigger = chooseGenericTrigger(actions);
    if (trigger) return trigger;
    const block = chooseGenericBlock(observation, actions);
    if (block) return block;
    if (observation.phase === "counter") {
      return chooseGenericCounter(observation, actions, {
        protectedCards: PROTECTED_CARDS,
      });
    }
    if (observation.phase !== "main") return undefined;

    const play = actions.find((action) => action.type === "play-card");
    if (play) return decision(play, "Develop the best ST34 ramp or threat.");

    const knowsDeckTop = observation.self.knowledge.opponentDeckTop !== null;
    const activationPriority = knowsDeckTop
      ? ["OP11-066", "OP11-071", "OP11-081"]
      : ["OP11-066"];
    for (const sourceCardNumber of activationPriority) {
      const activation = actions.find(
        (action) =>
          action.type === "activate-main" &&
          action.sourceCardNumber === sourceCardNumber,
      );
      if (activation)
        return decision(
          activation,
          knowsDeckTop
            ? "Cash a cost guess whose answer is already known."
            : "Open with Oven: a wrong guess costs only its rest, and its reveal answers the next guess.",
        );
    }

    const leaderId = selfLeaderId(observation);
    const leaderAttack = actions.find(
      (action) =>
        action.type === "attack" &&
        action.attackerInstanceId === leaderId &&
        action.targetInstanceId === opponentLeaderId(observation),
    );

    const desiredLeaderPower = observation.opponent.leader.currentPower + 2_000;
    if (
      leaderAttack &&
      observation.self.leader.currentPower < desiredLeaderPower
    ) {
      const leaderAttachment = actions.find(
        (action) =>
          action.type === "attach-don" && action.targetInstanceId === leaderId,
      );
      if (leaderAttachment) {
        return decision(
          leaderAttachment,
          "Put DON!! on Katakuri before swinging, so the attack costs more than one Counter card.",
        );
      }
    }

    if (leaderAttack) {
      return decision(
        leaderAttack,
        "Attack with Katakuri after spending the turn's development DON!!.",
      );
    }

    const attachment = chooseAttachment(observation, actions);
    if (attachment)
      return decision(attachment, "Build an efficient 7000 or 9000 attack.");
    const attack = chooseAttack(observation, actions);
    if (attack) return decision(attack, "Use the best ST34 attack target.");
    return decision(pass(actions), "End the turn with no useful action left.");
  };
}
