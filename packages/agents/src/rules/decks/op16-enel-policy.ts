import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  decision,
  type PolicyDecision,
  selfLeaderId,
} from "../generic-policy.js";
import { avoid, heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";

const DON_CEILING = 6;

const EARLY_BODY_COST = 3;

export function createOp16EnelRulesPolicy(): PolicyModule {
  return heuristics("op16-enel", [
    prefer("Deploy a 1-cost Skypiea vassal to draw and hold the board.")
      .when((t) => t.turn <= 5)
      .by(25)
      .play((card) =>
        ["OP15-061", "OP15-066", "OP15-067"].includes(card.cardNumber),
      ),

    prefer("Land a 6-cost Enel while it is removal-proof and 10000 power.")
      .when((t) => t.donOnField <= DON_CEILING)
      .by(35)
      .play((card) => ["OP15-060", "OP15-118"].includes(card.cardNumber)),

    prefer("Keep a Blocker up when the Life total is the thing under threat.")
      .when((t) => t.selfLife <= 3 || t.opponentArchetype === "aggro")
      .by(20)
      .play((card) => card.facts.keywords.includes("Blocker")),

    never("Do not trade a card for a Blocker the Life total does not need.")
      .when((t) => t.selfLife >= 4 || t.observation.self.hand.length <= 3)
      .activate((action) => action.sourceCardNumber === "OP15-060"),

    never("Do not spend an Event on a board this deck can already beat.")
      .when(
        (t) =>
          !t.observation.opponent.board.some(
            (card) =>
              card.blocker ||
              card.cost >= 4 ||
              card.currentPower >= t.selfLeaderPower,
          ),
      )
      .activate(
        (action, t) => t.facts(action.sourceCardNumber)?.category === "event",
      ),

    prefer("Develop the largest body the DON!! can pay for.").play(
      (card) => card.facts.power / 1000,
    ),
  ]);
}

// returnDonToDeck drains cost area before given DON!!; activate-main runs before attack, so vetoing defers the Event until after the swing.
export function createOp16EnelGiftGuardModule(): PolicyModule {
  return heuristics("op16-enel-gift-guard", [
    never(
      "Do not pay a DON!! −N cost out of DON!! that is buying an attack this turn.",
    ).activate((action, t) => {
      const returns = action.cost?.returnsDon ?? 0;
      if (returns === 0) return false;
      const self = t.observation.self;
      if (self.activeDon + self.restedDon >= returns) return false;
      const armedLeader =
        self.leader.attachedDon > 0 &&
        t.couldAttack(selfLeaderId(t.observation));
      return (
        armedLeader ||
        self.board.some(
          (card) => card.attachedDon > 0 && t.couldAttack(card.instanceId),
        )
      );
    }),
  ]);
}

export function createOp16EnelDonPostureModule(): PolicyModule {
  return heuristics("op16-enel-don-posture", [
    never(
      "Do not pay a DON!! −N cost out of given DON!! that would be active next turn.",
    ).activate((action, t) => {
      const returns = action.cost?.returnsDon ?? 0;
      if (returns === 0) return false;
      const self = t.observation.self;
      if (self.activeDon + self.restedDon >= returns) return false;
      return (
        self.leader.attachedDon > 0 ||
        self.board.some((card) => card.attachedDon > 0)
      );
    }),
  ]);
}

// Penalize non-[Double Attack] targets; boosting [Double Attack] targets would lift activate-main above DON!! -N Events.
export function createOp16EnelDoubleAttackGiftModule(): PolicyModule {
  const doubleAttackSwinger = (
    t: Tactics,
  ): ((instanceId: string) => boolean) => {
    const swingers = new Set(
      t.observation.self.board
        .filter(
          (card) =>
            card.effectiveKeywords.includes("Double Attack") &&
            t.couldAttack(card.instanceId),
        )
        .map((card) => card.instanceId),
    );
    return (instanceId) => swingers.has(instanceId);
  };
  return heuristics("op16-enel-double-attack-gift", [
    avoid(
      "Do not give the rested DON!! to a body without [Double Attack] while one that has it can still swing: the same power takes two Life instead of one.",
    )
      .by(WEIGHT.deck)
      .activate((action, t) => {
        if (!action.donGift || action.targetInstanceId === undefined) {
          return false;
        }
        const isDoubleAttackSwinger = doubleAttackSwinger(t);
        if (isDoubleAttackSwinger(action.targetInstanceId)) return false;
        return t.observation.self.board.some((card) =>
          isDoubleAttackSwinger(card.instanceId),
        );
      }),
  ]);
}

export function createOp16EnelDoubleAttackDonModule(): PolicyModule {
  return heuristics("op16-enel-double-attack-don", [
    prefer(
      "Attach the DON!! to a [Double Attack] body it lifts into the opposing Leader: the same DON!! buys two Life there.",
    )
      .by(WEIGHT.deck)
      .attachDon((action, t) => {
        const target = t.observation.self.board.find(
          (card) => card.instanceId === action.targetInstanceId,
        );
        if (
          !target ||
          !target.effectiveKeywords.includes("Double Attack") ||
          !t.couldAttack(target.instanceId)
        ) {
          return false;
        }
        const power = target.currentPower;
        const needed = t.opponentLeaderPower;
        if (power >= needed) return false;
        return power + t.don * 1_000 >= needed;
      }),
  ]);
}

const COUNTER_RESERVE = 3;

export function createOp16EnelCounterReserveModule(): PolicyModule {
  return heuristics("op16-enel-counter-reserve", [
    never("Hold the last Counter Events for the finisher's turn.").activate(
      (action, t) => {
        const facts = t.facts(action.sourceCardNumber);
        if (facts?.category !== "event" || !facts.hasCounterEvent) return false;
        const reserve = t.hand.filter(
          (card) => card.facts.hasCounterEvent,
        ).length;
        return reserve <= COUNTER_RESERVE;
      },
    ),
  ]);
}

const FINISHER = "OP15-118";
const HOLLY = "OP15-071";

function protectedBodies(observation: GameObservation): Set<string> {
  const protectedCards = new Set([FINISHER, HOLLY]);
  for (const card of observation.self.board) {
    if (observation.cardFacts[card.cardNumber]?.keywords.includes("Blocker")) {
      protectedCards.add(card.cardNumber);
    }
  }
  return protectedCards;
}

export function createOp16EnelDefensePolicy(): (
  observation: GameObservation,
) => PolicyDecision | undefined {
  return (observation) => {
    if (observation.self.leader.cardNumber !== "OP15-058") return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      counterEventBeatsCards: 2,
      protectedCards: protectedBodies(observation),
      economicalCharacterDefense: false,
    });
  };
}

export function createOp16EnelMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op16-enel-mulligan",
    keep: (observation) =>
      observation.self.hand.some(
        (card) =>
          observation.cardFacts[card.cardNumber]?.category === "character" &&
          card.cost <= EARLY_BODY_COST,
      ),
    keepBecause:
      "Keep a hand with a Character the first two turns can pay for, so the Leader has something to give DON!! to.",
    mulliganBecause:
      "Mulligan a hand of Events: with no Character on the board the Leader's activation is not offered at all.",
  });
}

export function createOp16EnelBlockPolicy(): (
  observation: GameObservation,
) => PolicyDecision | undefined {
  return (observation) => {
    if (observation.self.leader.cardNumber !== "OP15-058") return undefined;
    if (observation.phase !== "block") return undefined;
    const battle = observation.activeBattle;
    if (!battle) return undefined;
    if (battle.targetInstanceId.endsWith("-leader")) return undefined;
    const defended = observation.self.board.find(
      (card) => card.instanceId === battle.targetInstanceId,
    );
    if (!defended || !protectedBodies(observation).has(defended.cardNumber)) {
      return undefined;
    }
    const power = new Map(
      observation.self.board.map((card) => [
        card.instanceId,
        card.currentPower,
      ]),
    );
    const free = observation.legalActions
      .filter(
        (action): action is Extract<LegalAction, { type: "block" }> =>
          action.type === "block" &&
          (power.get(action.blockerInstanceId) ?? 0) > battle.attackPower,
      )
      .sort(
        (left, right) =>
          (power.get(left.blockerInstanceId) ?? 0) -
          (power.get(right.blockerInstanceId) ?? 0),
      )[0];
    if (!free) return undefined;
    return decision(
      free,
      "Block with a Blocker that outpowers the attack to save one of the deck's own bodies: it survives, no Life is lost, and the rest it costs is refunded at the next Refresh Phase.",
    );
  };
}
