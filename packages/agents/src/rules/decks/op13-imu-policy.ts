import type { GameObservation } from "@one-piece-sim/protocol";
import { isOptionCardIn, isOwnChoice, optionCard } from "../generic-policy.js";
import {
  heuristics,
  never,
  prefer,
  preferAmong,
  WEIGHT,
} from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { HandCard, Tactics } from "../tactics.js";

const IMU_LEADER = "OP13-079";
const EMPTY_THRONE = "OP13-099";
const FIVE_ELDERS = "OP13-082";

const FIVE_THOUSAND_ELDERS = new Set([
  "OP13-080",
  "OP13-083",
  "OP13-084",
  "OP13-089",
  "OP13-091",
]);

const THRONE_PLAYS = new Set([...FIVE_THOUSAND_ELDERS, FIVE_ELDERS]);

const SPENT_BODIES = new Set(["OP13-086", "OP13-087", "OP13-095"]);

const OPENERS = new Set(["OP13-086", "OP13-096", "OP13-083", "OP13-089"]);

function throneCanPlay(
  observation: GameObservation,
  t: Tactics,
  card: { cardNumber: string; cost: number },
): boolean {
  const stage = observation.self.stage;
  return (
    stage?.cardNumber === EMPTY_THRONE &&
    !stage.rested &&
    observation.self.activeDon >= 3 &&
    THRONE_PLAYS.has(card.cardNumber) &&
    card.cost <= t.fieldDon
  );
}

function throneTarget(observation: GameObservation, t: Tactics): boolean {
  return observation.self.hand.some((card) =>
    throneCanPlay(observation, t, card),
  );
}

export function createOp13ImuMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op13-imu-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a digger or a 4-cost Elder: the Stage is already in play, and the early turns are for finding Elders and filling the trash.",
    mulliganBecause:
      "Mulligan a hand with nothing to dig or develop before the Stage can play an Elder.",
  });
}

export function createOp13ImuThroneModule(): PolicyModule {
  return heuristics("op13-imu-throne", [
    never(
      "Do not pay for an Elder the Stage can play for three, or spend the three DON!! it needs.",
    )
      .by(WEIGHT.deck)
      .as("throne-first")
      .play((card: HandCard, t) => {
        const observation = t.observation;
        if (!throneTarget(observation, t)) return false;
        if (throneCanPlay(observation, t, card)) return true;
        return observation.self.activeDon - card.currentCost < 3;
      }),
    prefer("Use the Stage while it has an Elder to play.")
      .by(WEIGHT.deck)
      .as("throne-activate")
      .when((t) => throneTarget(t.observation, t))
      .activate((action) => action.sourceCardNumber === EMPTY_THRONE),
    prefer("Play the dearest Elder the Stage can reach.")
      .by(WEIGHT.deck)
      .as("throne-pick")
      .effect((action) => {
        if (!isOwnChoice(action, EMPTY_THRONE)) return false;
        if (action.option.kind !== "card") return false;
        return action.option.card.cost ?? 0;
      }),
  ]);
}

const KEEP_VALUE: ReadonlyMap<string, number> = new Map([
  [FIVE_ELDERS, 9],
  ["OP13-091", 7],
  ["OP13-084", 7],
  ["OP13-080", 6],
  ["OP13-083", 6],
  ["OP13-089", 6],
  ["PRB02-014", 5],
  ["OP13-098", 5],
  ["OP13-097", 4],
  ["OP13-096", 3],
  ["OP13-086", 3],
  ["OP13-095", 2],
  ["OP13-087", 2],
]);

export function createOp13ImuLeaderModule(): PolicyModule {
  return heuristics("op13-imu-leader", [
    never("Do not trash an Elder on the board to draw one card.")
      .by(WEIGHT.deck)
      .as("leader-gate")
      .activate((action, t) => {
        if (action.sourceCardNumber !== IMU_LEADER) return false;
        const self = t.observation.self;
        const spent = self.board.some((card) =>
          SPENT_BODIES.has(card.cardNumber),
        );
        const spare = self.hand.some(
          (card) => (KEEP_VALUE.get(card.cardNumber) ?? 0) <= 5,
        );
        return !spent && !spare;
      }),
    prefer("Pay the Leader's draw with a spent body, else the cheapest card.")
      .by(WEIGHT.deck)
      .as("leader-payment")
      .effect((action) => {
        if (!isOwnChoice(action, IMU_LEADER)) return false;
        if (action.option.kind !== "card") return false;
        const cardNumber = action.option.card.cardNumber;
        if (action.option.zone === "board") {
          return SPENT_BODIES.has(cardNumber) ? 20 : false;
        }
        return 10 - (KEEP_VALUE.get(cardNumber) ?? 0);
      }),
  ]);
}

// OP13-082 trashes your board before playing from trash, so board Elders count as in-trash.
function resetNames(observation: GameObservation): Set<string> {
  return new Set(
    [...observation.self.trash, ...observation.self.board]
      .map((card) => card.cardNumber)
      .filter((cardNumber) => FIVE_THOUSAND_ELDERS.has(cardNumber)),
  );
}

function resetPays(observation: GameObservation): boolean {
  const names = resetNames(observation).size;
  return names >= 3 && names >= observation.self.board.length;
}

function resetComing(observation: GameObservation, t: Tactics): boolean {
  const onBoard = observation.self.board.some(
    (card) => card.cardNumber === FIVE_ELDERS,
  );
  const throneReach = observation.self.hand.some(
    (card) =>
      card.cardNumber === FIVE_ELDERS && throneCanPlay(observation, t, card),
  );
  return (onBoard || throneReach) && resetPays(observation);
}

export function createOp13ImuResetGateModule(): PolicyModule {
  return heuristics("op13-imu-reset-gate", [
    never("Do not reset the board until the trash can rebuild a bigger one.")
      .by(WEIGHT.deck)
      .activate(
        (action, t) =>
          action.sourceCardNumber === FIVE_ELDERS && !resetPays(t.observation),
      ),
  ]);
}

export function createOp13ImuResetHoldModule(): PolicyModule {
  return heuristics("op13-imu-reset-hold", [
    never("Do not pay for a Character the reset is about to trash.")
      .by(WEIGHT.deck)
      .play((card, t) => {
        if (card.facts.category !== "character") return false;
        if (!resetComing(t.observation, t)) return false;
        const onBoard = t.observation.self.board.some(
          (body) => body.cardNumber === FIVE_ELDERS,
        );
        return onBoard || card.cardNumber !== FIVE_ELDERS;
      }),
  ]);
}

export function createOp13ImuThroneMarsModule(): PolicyModule {
  return heuristics("op13-imu-throne-mars", [
    prefer("Play Mars through the Stage while it has a target.")
      .by(WEIGHT.deck)
      .when((t) => t.observation.opponent.board.some((card) => card.cost <= 5))
      .effect((action, t) => {
        if (!isOwnChoice(action, EMPTY_THRONE)) return false;
        if (action.option.kind !== "card") return false;
        if (action.option.card.cardNumber !== "OP13-091") return false;
        const resetReachable = t.observation.self.hand.some(
          (card) => card.cardNumber === FIVE_ELDERS && card.cost <= t.fieldDon,
        );
        return resetReachable && resetPays(t.observation) ? false : 5;
      }),
  ]);
}

export function createOp13ImuDiscardModule(): PolicyModule {
  return heuristics("op13-imu-discard", [
    preferAmong("Pay a hand-trash cost with the card this deck least wants.")
      .by(WEIGHT.deck)
      .effect((action) => {
        if (action.sourceCardNumber === IMU_LEADER) return false;
        if (action.destination?.zone !== "trash") return false;
        if (action.destination.player !== "self") return false;
        if (!isOptionCardIn(action, "self", "hand")) return false;
        const option = optionCard(action);
        if (!option) return false;
        return 10 - (KEEP_VALUE.get(option.card.cardNumber) ?? 5);
      }),
  ]);
}

const REMOVAL_REACH: ReadonlyMap<string, number> = new Map([
  ["OP13-091", 5],
  ["OP13-095", 3],
]);

export function createOp13ImuIdleRemovalModule(): PolicyModule {
  return heuristics("op13-imu-idle-removal", [
    never("Do not trash a card for a K.O. with nothing in reach.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        const reach = REMOVAL_REACH.get(action.sourceCardNumber);
        if (reach === undefined) return false;
        if (action.option.kind !== "confirm") return false;
        return !t.observation.opponent.board.some((card) => card.cost <= reach);
      }),
  ]);
}
