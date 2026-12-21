import type { PolicyModule } from "../policy-module.js";
import { heuristics, never, preferAmong, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import { optionCard, optionCurrentPower } from "../generic-policy.js";
import { selfLeaderId } from "../tactics.js";
import type { Tactics } from "../tactics.js";

const YAMATO_SEARCHER = "ST28-005";

const YAMATO_LEADER = "OP06-022";

const RUSH_MOMONOSUKE = "ST28-004";

const THRESHOLD = 3;

const BOARD_WIDTH_TO_PRESS = 3;

const OTAMA = "PRB02-016";

const GIFT_POWER = 2_000;

const SEARCHER_DON_TEXT_POWER = 3_000;

export function createOp06YamatoMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op06-yamato-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => card.cardNumber === YAMATO_SEARCHER),
    keepBecause:
      "Keep a hand with ST28-005: it plays on turn 1 and digs five deep for a {Land of Wano} card, which is the only search in the list.",
    mulliganBecause:
      "Mulligan a hand with no ST28-005: the other cheap cards are a Counter Event and a 0-power Otama, neither of which does anything on turn 1.",
  });
}

// Score every candidate including skip: preferAmong only suppresses scored options and leaves unscored ones in offer order.
export function createOp06YamatoGiftModule(): PolicyModule {
  return heuristics("op06-yamato-gift", [
    preferAmong(
      "Give the Leader's rested DON!! where they buy an attack: a just-played ST28-004 that returns them for [Rush], then the body they lift to the opposing Leader's power, then the largest attacker left, then a [DON!! x2] text that stays on through the opponent's turn.",
    )
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== YAMATO_LEADER) return false;
        const option = optionCard(action);
        if (!option) return -1;
        const body = t.observation.self.board.find(
          (card) => card.instanceId === option.card.instanceId,
        );
        if (!body) return -1;
        return giftRecipientScore(
          body.cardNumber,
          option.card.instanceId,
          optionCurrentPower(action),
          t,
        );
      }),
  ]);
}

function giftRecipientScore(
  cardNumber: string,
  instanceId: string,
  power: number,
  t: Tactics,
): number {
  const board = t.observation.self.board.find(
    (card) => card.instanceId === instanceId,
  );
  const canSwing = t.couldAttack(instanceId);
  if (cardNumber === RUSH_MOMONOSUKE && !canSwing && board?.rested === false) {
    return 1_000;
  }
  const gift =
    GIFT_POWER +
    (cardNumber === YAMATO_SEARCHER && t.needsDonForAbility(instanceId)
      ? SEARCHER_DON_TEXT_POWER
      : 0);
  if (canSwing) {
    const lifts =
      power < t.opponentLeaderPower && power + gift >= t.opponentLeaderPower;
    return (lifts ? 500 : 100) + power / 1_000;
  }
  if (t.needsDonForAbility(instanceId)) return 50;
  return 1;
}

export function createOp06YamatoRushModule(): PolicyModule {
  return heuristics("op06-yamato-rush", [
    never(
      "ST28-004 can already attack this turn, so [Rush] buys nothing and returning two given DON!! is 2000 power off the board for 1000 back.",
    ).activate(
      (action, t) =>
        action.sourceCardNumber === RUSH_MOMONOSUKE &&
        t.couldAttack(action.sourceInstanceId),
    ),
  ]);
}

export function createOp06YamatoOtamaModule(): PolicyModule {
  return heuristics("op06-yamato-otama", [
    never(
      "Otama would spend a Life card at 3 or more Life: that card is a Trigger the plan is waiting to flip, and the deck is not yet at the 2 Life where ST28-004 pays for being low.",
    ).activate(
      (action, t) => action.sourceCardNumber === OTAMA && t.selfLife >= 3,
    ),
  ]);
}

// Generic ladder runs plays before attach-don and never compares across action types, so loading the Leader requires vetoing the play.
export function createOp06YamatoLoadLeaderModule(): PolicyModule {
  return heuristics("op06-yamato-load-leader", [
    never(
      "The DON!! this play would spend is what pushes the Leader across a Counter threshold, and a [Double Attack] swing buys that card against two Life cards rather than one.",
    )
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.opponentLife <= THRESHOLD &&
          t.couldAttack(selfLeaderId(t.observation)) &&
          t.observation.self.board.length >= BOARD_WIDTH_TO_PRESS &&
          t.race.role === "beatdown",
      )
      .play((card, t) => {
        const leaderPower = t.selfLeaderPower;
        const loaded = t.cardsToSurviveLeaderHit(leaderPower + t.don * 1_000);
        const afterPlay = t.cardsToSurviveLeaderHit(
          leaderPower + Math.max(t.don - card.cost, 0) * 1_000,
        );
        return loaded > afterPlay;
      }),
  ]);
}
