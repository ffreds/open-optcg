import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  decision,
  isOptionCardIn,
  opponentLeaderId,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import {
  avoid,
  heuristics,
  never,
  prefer,
  WEIGHT,
  type Heuristic,
} from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { Tactics } from "../tactics.js";

const KAIDO_LEADER = "OP17-058";
const KING = "EB04-031";
const QUEEN_RAMP = "EB04-032";
const RAMP_BODIES = ["OP17-073", "OP17-074", "OP17-060"];
const BULK_RAMP_EVENT = "OP17-078";
const RETURN_PAYOFF = "OP17-062";
const DISCARD_BODY = "OP17-075";
const ATTACK_RAMP = "OP17-068";
const REFUND_KAIDO = "OP17-062";
const BLACK_MARIA = "OP08-074";
const MAMARAGAN = "OP15-078";
const LINLIN = "ST34-004";
const DON_CAP = 10;

const PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "OP17-062",
  "OP17-063",
  "OP17-061",
  "OP17-069",
  LINLIN,
]);

const OPENING_ENGINE = [QUEEN_RAMP, DISCARD_BODY, ATTACK_RAMP, ...RAMP_BODIES];

export function createOp17KaidoRulesPolicy(): PolicyModule {
  return heuristics("op17-kaido", [
    never("Convert Queen's DON!! only with DON!! this turn cannot spend.")
      .as("queen-ramp-with-spare-don")
      .when(
        (t) =>
          t.cheapestAffordablePlay > 0 && t.don - 2 < t.cheapestAffordablePlay,
      )
      .activate((action) => action.sourceCardNumber === QUEEN_RAMP),

    prefer("Ramp first among the Main phase's activations.")
      .as("ramp-activation-order")
      .by(WEIGHT.deck)
      .activate((action) => {
        if (action.sourceCardNumber === KING) return 3;
        if (action.sourceCardNumber === QUEEN_RAMP) return 2;
        if (action.sourceCardNumber === BULK_RAMP_EVENT) return 1;
        return false;
      }),

    avoid("A second [King] switches the first one's ramp off.")
      .as("no-second-king")
      .by(WEIGHT.deck)
      .when((t) => t.copiesOnBoard(KING) >= 1)
      .play((card) => card.cardNumber === KING),

    never("Do not power up while a ramp activation is unspent.")
      .as("ramp-before-power")
      .when((t) => t.activationOffered(KING) || t.activationOffered(QUEEN_RAMP))
      .attachDon(() => true),
  ]);
}

export function createOp17KaidoEconomyPolicy(): PolicyModule {
  return heuristics("op17-kaido-economy", [
    never("Two DON!! off the field is more than one card out of a full hand.")
      .as("drake-don-is-the-plan")
      .when((t) => t.fieldDon < DON_CAP && t.opponentHandCount > 1)
      .effect(
        (action) =>
          action.sourceCardNumber === DISCARD_BODY &&
          (action.cost?.returnsDon ?? 0) > 0,
      ),

    never("Two cards for two DON!! only with cards to spare and room to ramp.")
      .as("sasaki-cards-are-counter")
      .when((t) => t.fieldDon >= DON_CAP || t.hand.length < 4)
      .effect(
        (action) =>
          action.sourceCardNumber === ATTACK_RAMP &&
          (action.cost?.trashesFromHand ?? 0) > 0,
      ),

    prefer("Pay a hand cost with the brick, not with the Counter.")
      .as("hand-costs-paid-with-bricks")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (!HAND_COST_CLAUSES.has(action.sourceCardNumber)) return false;
        if (!isOptionCardIn(action, "self", "hand")) return false;
        return discardValue(action, t);
      }),
  ]);
}

const HAND_COST_CLAUSES: ReadonlySet<string> = new Set([
  QUEEN_RAMP,
  ATTACK_RAMP,
  BULK_RAMP_EVENT,
  "OP17-073",
  LINLIN,
]);

function discardValue(
  action: Extract<LegalAction, { type: "resolve-effect" }>,
  t: Tactics,
): number {
  const option = optionCard(action);
  if (!option) return 0;
  const { cardNumber } = option.card;
  const cost = option.card.cost ?? 0;
  const counter = option.card.counter ?? 0;
  let score = 0;
  if (cost > t.don) score += 40;
  score += cost;
  score -= counter / 100;
  if (cardNumber === KING && t.copiesOnBoard(KING) === 0) score -= 60;
  if (cardNumber === REFUND_KAIDO && t.donOnField >= 8) score -= 40;
  return score;
}

const PAYOFF_KEEP_ORDER: ReadonlyMap<string, number> = new Map([
  [REFUND_KAIDO, 4],
  ["OP17-063", 3],
  [LINLIN, 3],
  ["OP17-061", 2],
  ["OP17-069", 1],
]);

const REFRESHED_BOARD_HORIZON_AT_LIFE = 5;

const LEADER_DEBUFF = 2_000;

function debuffDecidesTheBattle(observation: GameObservation): boolean {
  const battle = observation.activeBattle;
  if (!battle) return false;
  const lands = (attack: number, defence: number): boolean => attack >= defence;
  const defence = battle.targetPower + battle.counterPower;
  if (observation.turnPlayer !== observation.viewer) {
    if (battle.attackerInstanceId === opponentLeaderId(observation))
      return false;
    return lands(battle.attackPower, defence);
  }
  if (battle.targetInstanceId === opponentLeaderId(observation)) return false;
  return (
    !lands(battle.attackPower, defence) &&
    lands(battle.attackPower, defence - LEADER_DEBUFF)
  );
}

export function createOp17KaidoMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op17-kaido-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        OPENING_ENGINE.includes(card.cardNumber),
      ),
    keepBecause: "Keep a hand with a ramp piece to reach King on curve.",
    mulliganBecause: "Mulligan a hand with no way to ramp.",
  });
}

export function createOp17KaidoDefensePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== KAIDO_LEADER) return undefined;
    const actions = observation.legalActions;

    const leaderOffer = actions.filter(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === KAIDO_LEADER &&
        (action.optionId === "apply" || action.optionId === "skip"),
    );
    if (leaderOffer.length === 2) {
      const pay = debuffDecidesTheBattle(observation);
      return decision(
        leaderOffer.find(
          (action) =>
            action.type === "resolve-effect" &&
            action.optionId === (pay ? "apply" : "skip"),
        )!,
        pay
          ? "Spend the Leader's DON!! on the 2000 that decides this battle."
          : "Keep the DON!! on the field: -2000 changes nothing here.",
      );
    }

    if (observation.phase === "counter") {
      return chooseGenericCounter(observation, actions, {
        protectedCards: PROTECTED_CARDS,
      });
    }
    return undefined;
  };
}

function oneCardStopsIt(
  observation: GameObservation,
  actions: readonly LegalAction[],
): boolean {
  const battle = observation.activeBattle;
  if (!battle) return false;
  const required =
    battle.attackPower - battle.targetPower - battle.counterPower + 1;
  return actions.some(
    (action) =>
      action.type === "counter" && (action.counterPower ?? 0) >= required,
  );
}

export function createOp17KaidoCounterHorizonPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== KAIDO_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    const actions = observation.legalActions;
    const answersTheDebuff = actions.some(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === KAIDO_LEADER,
    );
    if (answersTheDebuff) return undefined;
    if (!oneCardStopsIt(observation, actions)) return undefined;
    const atFieldDefault = chooseGenericCounter(observation, actions, {
      protectedCards: PROTECTED_CARDS,
    });
    const widened = chooseGenericCounter(observation, actions, {
      protectedCards: PROTECTED_CARDS,
      refreshedBoardHorizonAtLife: REFRESHED_BOARD_HORIZON_AT_LIFE,
    });
    if (widened.action.actionId === atFieldDefault.action.actionId)
      return undefined;
    return widened;
  };
}

export const KAIDO_EFFECT_RULES: readonly Heuristic[] = [
  prefer("Free-play King while its ramp still pays, else the biggest body.")
    .as("lead-performers-picks-king")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (action.sourceCardNumber !== "OP17-061") return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const card = optionCard(action)?.card;
      if (!card) return false;
      const rampPays = t.fieldDon < DON_CAP && t.copiesOnBoard(KING) === 0;
      if (card.cardNumber === KING) return rampPays ? 100 : 1;
      return (card.cost ?? 0) + 2;
    }),

  avoid("Trash the brick the deck will miss least on its payoff turn.")
    .as("payoff-outlives-the-brick-band")
    .by(WEIGHT.deck)
    .effect((action) => {
      if (!HAND_COST_CLAUSES.has(action.sourceCardNumber)) return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const cardNumber = optionCard(action)?.card.cardNumber;
      return cardNumber ? (PAYOFF_KEEP_ORDER.get(cardNumber) ?? false) : false;
    }),
];

export const KAIDO_FIELD_LIST_RULES: readonly Heuristic[] = [
  never("Black Maria's DON!! go back at the end of the turn; not from ahead.")
    .as("black-maria-only-from-behind")
    .when((t) => t.fieldDon > t.opponentFieldDon)
    .activate((action) => action.sourceCardNumber === BLACK_MARIA),

  never("Keep Mamaragan's two DON!! while the ramp still needs them.")
    .as("mamaragan-don-floor")
    .when((t) => !fieldSurvivesReturning(t.observation, 2))
    .activate((action) => action.sourceCardNumber === MAMARAGAN),
];

const DON_FLOOR = 6;

function fieldSurvivesReturning(
  observation: GameObservation,
  returned: number,
): boolean {
  if (
    observation.self.board.some((card) => card.cardNumber === RETURN_PAYOFF)
  ) {
    return true;
  }
  const field = observation.self.activeDon + observation.self.restedDon;
  return (
    field - returned + Math.min(2, observation.self.donDeckCount + returned) >=
    DON_FLOOR
  );
}

export function createOp17KaidoLeaderFloorPolicy(): PolicyModule {
  return heuristics("op17-kaido-leader-floor", [
    never(
      "Keep the DON!! while the ramp still needs it more than the battle does.",
    )
      .as("leader-debuff-don-floor")
      .when((t) => !fieldSurvivesReturning(t.observation, 1))
      .effect(
        (action) =>
          action.sourceCardNumber === KAIDO_LEADER &&
          action.optionId === "apply",
      ),
  ]);
}
