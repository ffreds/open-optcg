import { isSearchResult, optionCardNumberOf } from "../generic-policy.js";
import {
  heuristics,
  never,
  prefer,
  preferAmong,
  type Heuristic,
} from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import { opponentLeaderId, type Tactics } from "../tactics.js";

const EVENT_SEARCHERS = new Set(["OP12-006", "OP12-014"]);

const EVENTS = new Set(["OP12-016", "OP12-017", "OP12-018", "OP12-019"]);

export function createOp12RayleighMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op12-rayleigh-mulligan",
    keep: (observation) => {
      const hand = observation.self.hand;
      const events = hand.filter((card) => EVENTS.has(card.cardNumber)).length;
      return (
        events >= 2 || hand.some((card) => EVENT_SEARCHERS.has(card.cardNumber))
      );
    },
    keepBecause:
      "Keep two Events or a Shakuyaku or Hancock: the Leader's reveal is online, or one search away.",
    mulliganBecause:
      "Mulligan a hand with fewer than two Events and no searcher: the Leader and half the Characters cannot pay their clause.",
  });
}

const CLOSING_LIFE = 2;

export function createOp12RayleighReserveModule(): PolicyModule {
  return heuristics("op12-rayleigh-reserve", [
    never(
      "Do not cast a Haki Event's [Main] while it is one of the two Events the reveal clauses need.",
    ).activate((action, t) => {
      if (!EVENTS.has(action.sourceCardNumber)) return false;
      if (t.observation.opponent.lifeCount <= CLOSING_LIFE) return false;
      const events = t.observation.self.hand.filter((card) =>
        EVENTS.has(card.cardNumber),
      ).length;
      return events - 1 < 2;
    }),
  ]);
}

const HANCOCK = "OP12-014";

export function createOp12RayleighHancockModule(): PolicyModule {
  return heuristics("op12-rayleigh-hancock", [
    never("Do not trash a Boa Hancock that can still attack.").activate(
      (action, t) =>
        action.sourceCardNumber === HANCOCK &&
        t.observation.self.board.some(
          (card) =>
            card.instanceId === action.sourceInstanceId && card.couldAttack,
        ),
    ),
  ]);
}

const COUNTER_EVENTS = new Set(["OP12-016", "OP12-019"]);

export function createOp12RayleighCounterEventsModule(): PolicyModule {
  return heuristics("op12-rayleigh-counter-events", [
    never(
      "Hold OP12-016 and OP12-019 for their +2000 [Counter] until the opponent is at 0 Life.",
    ).activate(
      (action, t) =>
        COUNTER_EVENTS.has(action.sourceCardNumber) &&
        t.observation.opponent.lifeCount > 0,
    ),
  ]);
}

function hasLeaderHit(attackerInstanceId: string, t: Tactics): boolean {
  return t.leaderAttacks.some(
    (other) => other.attackerInstanceId === attackerInstanceId,
  );
}

// Uses never above threat-removal's priority; threat-removal is a prefer that hides unscored candidates, so a competing prefer would tie.
export const OP12_RAYLEIGH_PRESS_RULES: readonly Heuristic[] = [
  never(
    "At closing Life, an attacker with a Leader hit takes it rather than a Character.",
  )
    .as("closing")
    .when(
      (t) =>
        t.observation.phase === "main" &&
        t.opponentLife > 0 &&
        t.opponentLife <= CLOSING_LIFE,
    )
    .attack(
      (attack, t) =>
        attack.targetInstanceId !== opponentLeaderId(t.observation) &&
        hasLeaderHit(attack.attackerInstanceId, t),
    ),
];

const SEARCHERS = new Set(["OP12-006", "OP12-014", "OP12-017"]);

const STOCKED_ORDER = [
  "OP12-015",
  "OP12-009",
  "OP12-018",
  "OP12-016",
  "OP12-019",
  "OP12-017",
];

const SHORT_ORDER = [
  "OP12-018",
  "OP12-016",
  "OP12-019",
  "OP12-017",
  "OP12-015",
  "OP12-009",
];

export function createOp12RayleighSearchModule(): PolicyModule {
  return heuristics("op12-rayleigh-search", [
    preferAmong(
      "Search an Event while the hand is short of the reveal's two, and Luffy once it is not.",
    ).effect((action, t) => {
      if (!SEARCHERS.has(action.sourceCardNumber) || !isSearchResult(action)) {
        return false;
      }
      const events = t.observation.self.hand.filter((card) =>
        EVENTS.has(card.cardNumber),
      ).length;
      const order = events < 2 ? SHORT_ORDER : STOCKED_ORDER;
      const rank = order.indexOf(optionCardNumberOf(action));
      return rank < 0 ? 1 : order.length + 1 - rank;
    }),
  ]);
}

export function createOp12RayleighReachModule(): PolicyModule {
  return heuristics("op12-rayleigh-reach", [
    prefer(
      "Bring an attacker up to the opposing Leader when the DON!! left cover the whole gap.",
    )
      .when((t) => t.observation.phase === "main")
      .attachDon((action, t) => {
        if (!t.canAttack(action.targetInstanceId)) return false;
        const power = t.ownCurrentPower(action.targetInstanceId);
        if (power === undefined) return false;
        const gap = t.opponentLeaderPower - power;
        if (gap <= 0) return false;
        const needed = Math.ceil(gap / 1_000);
        return needed <= t.don ? 11 - needed : false;
      }),
  ]);
}
