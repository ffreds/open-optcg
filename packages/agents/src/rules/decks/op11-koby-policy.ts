import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  optionCard,
  type EffectAction,
  type PolicyDecision,
} from "../generic-policy.js";
import { never, preferAmong, WEIGHT, type Heuristic } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const OPENERS = new Set([
  "EB03-008",
  "EB04-047",
  "EB03-041",
  "PRB02-001",
  "OP11-004",
  "OP11-099",
]);

export function createOp11KobyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op11-koby-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a 3- or 4-cost {SWORD} body that attacks a Character the turn it lands, or a 1-cost searcher that finds one.",
    mulliganBecause:
      "Mulligan a hand with no early {SWORD} body and no searcher: the Leader's aura has nothing to send at a Character until the top end.",
  });
}

const HIBARI = "EB03-008";
const ARAMAKI = "OP11-082";
const KUJYAKU_SEARCHER = "OP11-004";
const HELMEPPO_REPLAY = "OP11-092";
const DOLL = "OP11-008";

const ATTACK_ACTIVE_GRANTS = new Set([HIBARI, ARAMAKI]);

const ownAttacker = (observation: GameObservation, instanceId: string) =>
  observation.self.board.find(
    (card) => card.instanceId === instanceId && card.couldAttack,
  );

function grantTargetScore(
  action: EffectAction,
  observation: GameObservation,
): number | false {
  const option = optionCard(action);
  if (option?.owner !== "self") return false;
  if (option.zone === "leader")
    return observation.self.leader.couldAttack ? 1 : -1;
  if (option.zone !== "board") return false;
  const attacker = ownAttacker(observation, option.card.instanceId);
  return attacker ? 10 + attacker.currentPower / 1000 : -1;
}

function keepValue(cardNumber: string): number {
  switch (cardNumber) {
    case "OP11-096":
      return 1;
    case "OP11-099":
    case "OP11-097":
      return 2;
    case KUJYAKU_SEARCHER:
    case "OP11-013":
      return 3;
    case ARAMAKI:
    case "OP13-007":
      return 4;
    case "EB04-047":
    case "PRB02-001":
      return 5;
    case "OP13-020":
    case "EB04-003":
      return 6;
    case HIBARI:
    case DOLL:
    case "EB04-044":
      return 7;
    case HELMEPPO_REPLAY:
    case "EB03-041":
      return 8;
    default:
      return 5;
  }
}

export const KOBY_RULES: readonly Heuristic[] = [
  preferAmong(
    "Hand the right to attack active Characters to a Character whose attack is still to come: the Leader's swing belongs on the opposing Leader.",
  )
    .by(WEIGHT.deck)
    .as("grant-target")
    .effect((action, t) => {
      if (!ATTACK_ACTIVE_GRANTS.has(action.sourceCardNumber)) return false;
      if (action.destination !== undefined) return false;
      return grantTargetScore(action, t.observation);
    }),
  preferAmong("Pay a hand cost with the card the plan needs least.")
    .by(WEIGHT.deck)
    .as("discard-order")
    .effect((action) => {
      if (action.destination?.zone !== "trash") return false;
      const option = optionCard(action);
      if (option?.owner !== "self" || option.zone !== "hand") return false;
      return 10 - keepValue(option.card.cardNumber);
    }),
  preferAmong(
    "Put Kujyaku's +1000 on a Character that still attacks this turn.",
  )
    .by(WEIGHT.deck)
    .as("boost-target")
    .effect((action, t) => {
      if (action.sourceCardNumber !== KUJYAKU_SEARCHER) return false;
      if (!action.modifiesPower || action.modifiesPower.amount <= 0)
        return false;
      const option = optionCard(action);
      if (option?.owner !== "self" || option.zone !== "board") return false;
      const attacker = ownAttacker(t.observation, option.card.instanceId);
      return attacker ? 10 + attacker.currentPower / 1000 : -1;
    }),
  never(
    "Keep Aramaki on the board when no other Character still has an attack to aim at an active one.",
  )
    .as("aramaki-gate")
    .activate((action, t) => {
      if (action.sourceCardNumber !== ARAMAKI) return false;
      return !t.observation.self.board.some(
        (card) =>
          card.instanceId !== action.sourceInstanceId && card.couldAttack,
      );
    }),
];

const DEFEND: ReadonlyMap<string, number> = new Map([
  ["EB03-041", 2000],
  [HELMEPPO_REPLAY, 2000],
  [DOLL, 0],
  ["EB04-044", 0],
  ["PRB02-001", 0],
]);

export function createOp11KobyCounterPolicy(): PolicyModule {
  return {
    id: "op11-koby-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: new Set(DEFEND.keys()),
            characterDefensePower: (cardNumber) => DEFEND.get(cardNumber) ?? 0,
          })
        : undefined,
  };
}
