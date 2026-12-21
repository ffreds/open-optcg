import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import {
  createBlockDiscountModule,
  createPayoffKoBlockModule,
} from "../format/defence.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { selfLeaderId } from "../tactics.js";
import { createMulliganModule } from "../mulligan.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { PolicyModule } from "../policy-module.js";
import type { HandCard, Tactics } from "../tactics.js";

const KRIEG_LEADER = "OP15-001";
const JANGO = "OP15-026";
const HIGUMA = "OP15-015";
const GIFT_ENGINES = ["OP15-003", "OP15-017", "OP15-023"];

const KRIEG_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP15-017",
  "OP15-025",
]);

const KRIEG_PAYOFF_ON_KO: ReadonlySet<string> = new Set(["OP15-011"]);

const KRIEG_COUNTER_OPTIONS = {
  protectedCards: KRIEG_PROTECTED_FROM_COUNTER,
} as const;

export function createOp15KriegPayoffKoBlockModule(): PolicyModule {
  return createPayoffKoBlockModule(KRIEG_PAYOFF_ON_KO, KRIEG_COUNTER_OPTIONS);
}

export function createOp15KriegBlockDiscountModule(): PolicyModule {
  return createBlockDiscountModule(KRIEG_COUNTER_OPTIONS);
}

export function createOp15KriegCounterPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== KRIEG_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(
      observation,
      observation.legalActions,
      KRIEG_COUNTER_OPTIONS,
    );
  };
}

export function createOp15KriegJangoModule(): PolicyModule {
  return heuristics("op15-krieg-jango", [
    never(
      "Do not trash Jango for a gift no Character can be rested by: nothing on their board carries a DON!! yet.",
    )
      .when((t) =>
        t.observation.opponent.board.every((card) => card.attachedDon === 0),
      )
      .activate((action) => action.sourceCardNumber === JANGO),
  ]);
}

function nothingToGive(t: Tactics): boolean {
  return t.observation.opponent.restedDon === 0;
}

export function createOp15KriegDeadGiftModule(): PolicyModule {
  return heuristics("op15-krieg-dead-gift", [
    never(
      "Do not play Higuma into an [On Play] that finds nothing: their cost area holds no rested DON!! to give and no Character of theirs carries one to shrink. Held, it is a 2000 Counter; played, it is the deck's only 1000 body.",
    )
      .when((t) => {
        const opponent = t.observation.opponent;
        if (opponent.board.length === 0) return true;
        return (
          nothingToGive(t) &&
          opponent.board.every((card) => card.attachedDon === 0)
        );
      })
      .play((card) => card.cardNumber === HIGUMA),

    never(
      "Do not trash Jango for a gift their cost area cannot pay: with no rested DON!! of theirs to move, the activation spends the body and hands over nothing.",
    )
      .when(nothingToGive)
      .activate((action) => action.sourceCardNumber === JANGO),
  ]);
}

function topPlayBand(t: Tactics): number {
  return Math.max(
    ...t.observation.legalActions
      .filter((action) => action.type === "play-card")
      .map(
        (action) =>
          t.hand.find((card) => card.instanceId === action.cardInstanceId)
            ?.cost ?? -1,
      ),
  );
}

function playedInTopBand(
  action: LegalAction,
  t: Tactics,
): HandCard | undefined {
  if (action.type !== "play-card") return undefined;
  const card = t.hand.find((held) => held.instanceId === action.cardInstanceId);
  return card && card.cost === topPlayBand(t) ? card : undefined;
}

export function createOp15KriegJangoFirstModule(): PolicyModule {
  return heuristics("op15-krieg-jango-first", [
    prefer(
      "Lead with Jango: at this cost it is the only body that replaces itself, and what it digs for is the gift engine the rest of the plan needs.",
    )
      .by(WEIGHT.deck)
      .action((action, t) => playedInTopBand(action, t)?.cardNumber === JANGO),
  ]);
}

// Must read t.hand, not t.affordablePlays: prior play-card vetoes in heuristics strip legalActions and silently empty affordablePlays.
function dearestPlay(t: Tactics): number {
  const pool = t.observation.self.activeDon;
  return Math.max(
    0,
    ...t.hand
      .filter(
        (card) => card.facts.category !== "event" && card.currentCost <= pool,
      )
      .map((card) => card.currentCost),
  );
}

export function createOp15KriegAuraModule(): PolicyModule {
  return heuristics("op15-krieg-aura", [
    never(
      "Switch the Leader's -2000 on before developing: the DON!! under it is the deck's defence on their turn.",
    )
      .by(WEIGHT.deck)
      .when((t) => {
        const observation = t.observation;
        if (observation.phase !== "main") return false;
        if (observation.turnPlayer !== observation.viewer) return false;
        if (observation.self.leader.attachedDon > 0) return false;
        const leaderId = selfLeaderId(observation);
        const attaches = observation.legalActions.some(
          (action) =>
            action.type === "attach-don" &&
            action.targetInstanceId === leaderId,
        );
        if (!attaches) return false;
        return observation.self.activeDon - 1 >= dearestPlay(t);
      })
      .action((action, t) => {
        if (action.type === "play-card") return true;
        if (action.type !== "activate-main") return false;
        const held = t.hand.find(
          (card) => card.instanceId === action.sourceInstanceId,
        );
        if (held === undefined || held.cost === 0) return false;
        return t.observation.self.activeDon - held.cost - 1 < dearestPlay(t);
      }),
  ]);
}

export function createOp15KriegMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op15-krieg-mulligan",
    keep: (observation) =>
      observation.self.hand.some(
        (card) =>
          card.cardNumber === JANGO || GIFT_ENGINES.includes(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with OP15-026 Jango or one of the [Activate: Main] gift engines: the engine is what every other card in this deck is looking for.",
    mulliganBecause:
      "Mulligan a hand with no Jango and no gift engine: a hand of 1-cost bodies can act on turn one and has nothing to give DON!! with afterwards.",
  });
}
