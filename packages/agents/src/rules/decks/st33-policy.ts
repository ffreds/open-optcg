import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  attackerPower,
  bestSearchResult,
  chooseGenericBlock,
  chooseGenericCounter,
  chooseGenericTrigger,
  decision,
  isOptionCardIn,
  isSearchResult,
  nonSkipEffects,
  opponentLeaderId,
  optionCard,
  type PolicyDecision,
  selfLeaderId,
  viableAttacks,
} from "../generic-policy.js";
import { WEIGHT, prefer, type Heuristic } from "../heuristics.js";
import type { RulesPolicy } from "../policy-chain.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const ST33_LEADER = "OP12-040";
const ZEPHYR = "OP12-046";
const ICE_TIME = "EB04-028";
const GARP = "ST33-005";
const BORSALINO = "ST33-004";
const SMOKER = "ST33-003";
const BLUEGRASS = "EB04-026";

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;

const CARD_PRIORITY = new Map([
  ["ST33-005", 100],
  ["OP12-043", 90],
  ["OP12-056", 85],
  ["ST33-004", 80],
  ["EB04-022", 75],
  ["OP06-043", 72],
  ["ST33-002", 70],
  ["OP12-044", 68],
  ["OP12-047", 65],
  ["OP06-050", 60],
  ["EB04-026", 55],
  ["ST33-001", 50],
  ["OP12-050", 45],
  ["OP16-056", 40],
  ["OP12-051", 35],
]);

export const ST33_PLAY_RULES: readonly Heuristic[] = [
  prefer("Develop the highest-priority ST33 Character.")
    .as("develop-by-value")
    .play((card) => (CARD_PRIORITY.get(card.cardNumber) ?? 0) / 100),

  prefer("Land Garp while its free play has a body to bring with it.")
    .as("garp-follow-up")
    .by(WEIGHT.deck)
    .play(
      (card, t) =>
        card.cardNumber === GARP &&
        t.hand.some(
          (held) =>
            held.instanceId !== card.instanceId &&
            held.cardNumber !== GARP &&
            held.facts.category === "character" &&
            held.facts.power <= 8_000 &&
            held.facts.colors.includes("Blue") &&
            held.facts.types.some((type) => type.includes("Navy")),
        ),
    ),

  prefer(
    "Take Borsalino at its discount, which is most turns this deck functions.",
  )
    .as("borsalino-discount")
    .by(WEIGHT.deck)
    .play(
      (card) => card.cardNumber === BORSALINO && card.currentCost < card.cost,
    ),

  prefer("Land a bottoming effect while there are cheap bodies in its range.")
    .as("bottoming-target")
    .by(WEIGHT.subArchetype)
    .play((card, t) => {
      const ceiling =
        card.cardNumber === SMOKER ? 2 : card.cardNumber === BLUEGRASS ? 1 : 0;
      if (ceiling === 0) return false;
      const inRange = t.observation.opponent.board.filter(
        (target) => target.currentCost <= ceiling,
      ).length;
      return inRange === 0 ? false : Math.min(inRange, ceiling);
    }),
];

const ST33_PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "ST33-004",
  "OP12-050",
  "ST33-001",
  "OP12-043",
  "EB04-026",
]);

const PROTECTED_SAVE_CEILING = 4_000;

const TARGET_PRIORITY = new Map([
  ["OP11-012", 100],
  ["ST31-001", 90],
  ["ST31-002", 85],
  ["ST31-003", 80],
  ["OP14-015", 75],
  ["OP11-009", 70],
]);

const FREE_PLAY_KINDS = new Set([
  "free-play",
  "free-play-rested",
  "return-own-for-free-play",
]);

function handKeepValue(card: {
  cardNumber: string;
  counter: number;
  cost: number;
}): number {
  return (
    card.counter * 10 + (CARD_PRIORITY.get(card.cardNumber) ?? 0) + card.cost
  );
}

function chooseEffect(
  observation: GameObservation,
  effects: EffectAction[],
): PolicyDecision {
  const nonSkip = nonSkipEffects(effects);
  const kind = effects[0]?.effectKind;

  if (kind !== undefined && FREE_PLAY_KINDS.has(kind)) {
    const freePlay = [...nonSkip]
      .map((action) => ({ action, card: optionCard(action)?.card }))
      .filter((entry) => entry.card !== undefined)
      .sort(
        (left, right) =>
          (right.card!.cost ?? 0) - (left.card!.cost ?? 0) ||
          (CARD_PRIORITY.get(right.card!.cardNumber) ?? 0) -
            (CARD_PRIORITY.get(left.card!.cardNumber) ?? 0),
      )[0];
    if (freePlay)
      return decision(
        freePlay.action,
        "Free-play the strongest ST33 Navy target.",
      );
  }

  if (effects.some(isSearchResult)) {
    const search = bestSearchResult(
      effects,
      (cardNumber) => CARD_PRIORITY.get(cardNumber) ?? 0,
    );
    if (search)
      return decision(search, "Take the highest-priority Navy search result.");
  }

  const discard = [...nonSkip]
    .map((action) => ({ action, card: optionCard(action)?.card }))
    .filter(
      (entry) =>
        entry.card !== undefined &&
        isOptionCardIn(entry.action, "self", "hand"),
    )
    .sort(
      (left, right) =>
        handKeepValue({
          cardNumber: left.card!.cardNumber,
          counter: left.card!.counter ?? 0,
          cost: left.card!.cost ?? 0,
        }) -
        handKeepValue({
          cardNumber: right.card!.cardNumber,
          counter: right.card!.counter ?? 0,
          cost: right.card!.cost ?? 0,
        }),
    )[0];
  if (discard)
    return decision(
      discard.action,
      "Give up the least valuable card, because the Leader draws it back.",
    );

  const target = [...nonSkip]
    .filter((action) => isOptionCardIn(action, "opponent", "board"))
    .map((action) => ({ action, option: optionCard(action)! }))
    .sort(
      (left, right) =>
        (TARGET_PRIORITY.get(right.option.card.cardNumber) ?? 0) -
          (TARGET_PRIORITY.get(left.option.card.cardNumber) ?? 0) ||
        (right.option.card.cost ?? 0) - (left.option.card.cost ?? 0) ||
        (right.option.currentPower ?? right.option.card.power ?? 0) -
          (left.option.currentPower ?? left.option.card.power ?? 0),
    )[0];
  if (target)
    return decision(
      target.action,
      "Target the most important opposing Character.",
    );

  return decision(
    nonSkip[0] ?? effects[0]!,
    "Resolve the highest-value ST33 effect option.",
  );
}

function chooseTempoActivation(
  observation: GameObservation,
  actions: readonly LegalAction[],
): LegalAction | undefined {
  const activations = actions.filter(
    (action) => action.type === "activate-main",
  );
  const opponentIds = new Set(
    observation.opponent.board.map((card) => card.instanceId),
  );
  const selfBoard = new Map(
    observation.self.board.map((card) => [card.instanceId, card]),
  );
  const opponentBoard = new Map(
    observation.opponent.board.map((card) => [card.instanceId, card]),
  );
  const zephyr = activations
    .filter(
      (action) =>
        action.sourceCardNumber === ZEPHYR &&
        selfBoard.get(action.sourceInstanceId)?.rested === true &&
        action.targetInstanceId !== undefined &&
        opponentIds.has(action.targetInstanceId),
    )
    .sort((left, right) => {
      const leftTarget = opponentBoard.get(left.targetInstanceId ?? "");
      const rightTarget = opponentBoard.get(right.targetInstanceId ?? "");
      return (
        (TARGET_PRIORITY.get(rightTarget?.cardNumber ?? "") ?? 0) -
          (TARGET_PRIORITY.get(leftTarget?.cardNumber ?? "") ?? 0) ||
        (rightTarget?.cost ?? 0) - (leftTarget?.cost ?? 0)
      );
    })[0];
  if (zephyr) return zephyr;

  const usefulIceTimeTargets = observation.opponent.board.filter(
    (card) => card.currentPower <= 10_000,
  );
  return usefulIceTimeTargets.length >= 2
    ? activations.find((action) => action.sourceCardNumber === ICE_TIME)
    : undefined;
}

function chooseAttachment(
  observation: GameObservation,
  actions: readonly LegalAction[],
): LegalAction | undefined {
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
        legalAttackers.has(action.targetInstanceId),
    )
    .filter((action) => {
      const power = board.get(action.targetInstanceId)?.currentPower ?? 0;
      return power < leaderPower || power === 6000 || power === 8000;
    })
    .sort((left, right) => {
      const leftCard = board.get(left.targetInstanceId);
      const rightCard = board.get(right.targetInstanceId);
      return (
        (rightCard?.currentPower ?? 0) - (leftCard?.currentPower ?? 0) ||
        (CARD_PRIORITY.get(rightCard?.cardNumber ?? "") ?? 0) -
          (CARD_PRIORITY.get(leftCard?.cardNumber ?? "") ?? 0)
      );
    })[0];
}

function chooseAttack(
  observation: GameObservation,
  actions: readonly LegalAction[],
): LegalAction | undefined {
  const attacks = viableAttacks(observation, actions);
  const leaderId = opponentLeaderId(observation);
  const opponentLife = observation.opponent.lifeCount;
  const valuableCharacterAttack = attacks
    .filter((action) => action.targetInstanceId !== leaderId)
    .sort((left, right) => {
      const leftTarget = observation.opponent.board.find(
        (card) => card.instanceId === left.targetInstanceId,
      );
      const rightTarget = observation.opponent.board.find(
        (card) => card.instanceId === right.targetInstanceId,
      );
      return (
        (TARGET_PRIORITY.get(rightTarget?.cardNumber ?? "") ?? 0) -
          (TARGET_PRIORITY.get(leftTarget?.cardNumber ?? "") ?? 0) ||
        (rightTarget?.cost ?? 0) - (leftTarget?.cost ?? 0)
      );
    })[0];
  if (opponentLife > 2 && valuableCharacterAttack)
    return valuableCharacterAttack;
  return attacks
    .filter((action) => action.targetInstanceId === leaderId)
    .sort(
      (left, right) =>
        attackerPower(observation, left) - attackerPower(observation, right),
    )[0];
}

export function createSt33MulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st33-mulligan",
    keep: (observation) => {
      const hand = new Set(
        observation.self.hand.map((card) => card.cardNumber),
      );
      return (
        hand.has("OP12-047") ||
        hand.has("ST33-001") ||
        hand.has("EB04-026") ||
        hand.has("ST33-003") ||
        hand.has("ST33-002")
      );
    },
    keepBecause: "Keep a functional ST33 opener.",
    mulliganBecause: "Mulligan for an ST33 engine.",
  });
}

export function createSt33RulesPolicy(): RulesPolicy {
  return (observation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== ST33_LEADER) return undefined;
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
        protectedCards: ST33_PROTECTED_CARDS,
        characterDefensePower: () => PROTECTED_SAVE_CEILING,
        counterEventBeatsCards: 2,
      });
    }
    if (observation.phase !== "main") return undefined;

    const leaderId = selfLeaderId(observation);

    const leaderAttack = actions.find(
      (action) =>
        action.type === "attack" && action.attackerInstanceId === leaderId,
    );
    if (leaderAttack) return decision(leaderAttack, "Attack with Kuzan.");

    const activation = chooseTempoActivation(observation, actions);
    if (activation)
      return decision(
        activation,
        "Use ST33 tempo on a worthwhile opposing target.",
      );

    const play = actions.find((action) => action.type === "play-card");
    if (play)
      return decision(play, "Develop the best available ST33 Character.");

    const attachment = chooseAttachment(observation, actions);
    if (attachment)
      return decision(attachment, "Build an efficient ST33 attack threshold.");
    const characterAttack = chooseAttack(observation, actions);
    if (characterAttack)
      return decision(
        characterAttack,
        "Use the best ST33 attack target and size.",
      );
    return undefined;
  };
}
