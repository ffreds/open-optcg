import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  decision,
  type PolicyDecision,
} from "../generic-policy.js";
import type { PolicyModule } from "../policy-module.js";
import type { RulesPolicy } from "../policy-chain.js";
import { createMulliganModule } from "../mulligan.js";
import { CHARACTER_AREA_LIMIT } from "../tactics.js";

const NEWGATE_LEADER = "OP17-001";

const LEADER_BOOST = 4_000;

const NEWGATE_SEARCHERS = ["OP17-019", "OP16-021"];

export function createOp17NewgateMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op17-newgate-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        NEWGATE_SEARCHERS.includes(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with OP17-019 or OP16-021: both cost 1, both play on turn 1, and both dig for the {Whitebeard Pirates} cards the Leader will be trashing one of every turn.",
    mulliganBecause:
      "Mulligan a hand with no OP17-019 and no OP16-021: the deck's cheapest Character costs 3, and its only other cheap card is a [Counter] Event that is never a play.",
  });
}

function boostVerdict(observation: GameObservation): {
  readonly pay: boolean;
  readonly because: string;
} {
  const battle = observation.activeBattle;
  if (!battle) {
    return { pay: false, because: "No battle to spend the Leader's 4000 in." };
  }
  if (battle.counterShortfall === 0) {
    return {
      pay: false,
      because:
        "Keep the card: this attack fails as the board stands, so +4000 changes nothing.",
    };
  }
  const counterInHand = observation.self.hand.reduce(
    (total, card) => total + card.currentCounter,
    0,
  );
  if (battle.counterShortfall > LEADER_BOOST + counterInHand) {
    return {
      pay: false,
      because:
        "Keep the card: +4000 and the whole hand still lose this battle, so paying buys a smaller loss rather than a save.",
    };
  }
  return {
    pay: true,
    because: "Trash a card for the 4000 that decides this battle.",
  };
}

function costPaymentValue(
  observation: GameObservation,
  action: LegalAction,
): { power: number; counter: number } | undefined {
  if (action.type !== "resolve-effect") return undefined;
  if (action.sourceCardNumber !== NEWGATE_LEADER) return undefined;
  const option = action.option;
  if (option.kind !== "card") return undefined;
  if (option.zone !== "hand" || option.owner !== "self") return undefined;
  const held = observation.self.hand.find(
    (card) => card.instanceId === option.card.instanceId,
  );
  if (!held) return undefined;
  return { power: option.card.power ?? 0, counter: held.currentCounter };
}

export function createOp17NewgateCostPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== NEWGATE_LEADER) return undefined;
    const priced = observation.legalActions
      .map((action) => ({
        action,
        value: costPaymentValue(observation, action),
      }))
      .filter(
        (
          entry,
        ): entry is {
          action: LegalAction;
          value: { power: number; counter: number };
        } => entry.value !== undefined,
      );
    if (priced.length !== observation.legalActions.length) return undefined;
    if (priced.length < 2) return undefined;
    const best = priced.reduce((left, right) =>
      right.value.power !== left.value.power
        ? right.value.power < left.value.power
          ? right
          : left
        : right.value.counter < left.value.counter
          ? right
          : left,
    );
    return decision(
      best.action,
      "Pay the Leader's cost with the smallest body in hand.",
    );
  };
}

const NEWGATE_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP17-005",
  "OP17-007",
  "OP17-008",
]);

export function createOp17NewgateCounterPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== NEWGATE_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: NEWGATE_PROTECTED_FROM_COUNTER,
    });
  };
}

const ODEN = "OP17-007";

const IZO = "OP17-003";

export function createOp17NewgateOdenPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== NEWGATE_LEADER) return undefined;
    const fromOden = observation.legalActions.filter(
      (action) =>
        action.type === "resolve-effect" && action.sourceCardNumber === ODEN,
    );
    if (fromOden.length !== observation.legalActions.length) return undefined;
    if (fromOden.length < 2) return undefined;
    const candidates = fromOden.flatMap((action) => {
      if (action.type !== "resolve-effect") return [];
      const option = action.option;
      if (option.kind !== "card") return [];
      if (option.zone !== "hand" || option.owner !== "self") return [];
      return [{ action, card: option.card }];
    });
    if (candidates.length === 0) return undefined;
    const best = candidates.reduce((left, right) => {
      const byPower = (right.card.power ?? 0) - (left.card.power ?? 0);
      if (byPower !== 0) return byPower > 0 ? right : left;
      if (right.card.cardNumber === IZO && left.card.cardNumber !== IZO) {
        return right;
      }
      return left;
    });
    if (observation.self.board.length >= CHARACTER_AREA_LIMIT) {
      const weakest = observation.self.board.reduce((low, card) =>
        card.currentPower < low.currentPower ? card : low,
      );
      if ((best.card.power ?? 0) <= weakest.currentPower) {
        const decline = fromOden.find(
          (action) =>
            action.type === "resolve-effect" && action.option.kind !== "card",
        );
        if (decline) {
          return decision(
            decline,
            "Decline Oden's free play: the board is full and the best body in hand does not beat the one the swap would cost.",
          );
        }
      }
    }
    return decision(
      best.action,
      best.card.cardNumber === IZO
        ? "Deploy Izo off Oden: [Rush: Character] makes the free body an attack this turn, and its [On Play] shrinks a rested attacker."
        : "Deploy the largest body Oden can reach, not the first card in hand.",
    );
  };
}

export function createOp17NewgateDefensePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== NEWGATE_LEADER) return undefined;
    const offer = observation.legalActions.filter(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === NEWGATE_LEADER &&
        (action.optionId === "apply" || action.optionId === "skip"),
    );
    if (offer.length !== 2) return undefined;
    const verdict = boostVerdict(observation);
    return decision(
      offer.find(
        (action) =>
          action.type === "resolve-effect" &&
          action.optionId === (verdict.pay ? "apply" : "skip"),
      )!,
      verdict.because,
    );
  };
}
