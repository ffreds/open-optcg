import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  chooseGenericRules,
  decision,
  type AttackAction,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import { worthInHand } from "../format/shared.js";
import { tacticsFor } from "../tactics.js";

export function createOp17XebecRulesPolicy(): PolicyModule {
  return {
    id: "op17-xebec",
    decide: ({ observation }): PolicyDecision | undefined =>
      leaderEngineAttack(observation),
  };
}

function leaderEngineAttack(
  observation: GameObservation,
): PolicyDecision | undefined {
  if (observation.phase !== "main") return undefined;
  const leaderAttacks = observation.legalActions.filter(
    (action): action is AttackAction =>
      action.type === "attack" && action.attackerIsLeader === true,
  );
  if (leaderAttacks.length === 0) return undefined;
  if (chooseGenericRules(observation).action.type !== "pass") return undefined;
  return decision(
    chooseLeaderTarget(observation, leaderAttacks),
    "Swing the Leader rather than end the turn: [When Attacking] resolves on declaration, so the draw is paid whether or not the battle is won, and resting a Leader costs nothing.",
  );
}

function chooseLeaderTarget(
  observation: GameObservation,
  attacks: readonly AttackAction[],
): LegalAction {
  const winnable = attacks.filter(
    (attack) =>
      (attack.attackPower ?? 0) >=
      (attack.targetPower ?? Number.POSITIVE_INFINITY),
  );
  const opponentLeaderId = `${observation.viewer === "p1" ? "p2" : "p1"}-leader`;
  const character = winnable.find(
    (attack) => attack.targetInstanceId !== opponentLeaderId,
  );
  if (character) return character;
  const leader = attacks.find(
    (attack) => attack.targetInstanceId === opponentLeaderId,
  );
  return leader ?? attacks[0]!;
}

const XEBEC_PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "OP17-044",
  "OP17-054",
  "OP17-118",
  "OP17-048",
  "OP17-040",
  "OP17-042",
  "OP17-046",
  "OP17-049",
  "OP17-045",
  "OP17-052",
]);

export function createOp17XebecCounterPolicy(): PolicyModule {
  return {
    id: "op17-xebec-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: XEBEC_PROTECTED_CARDS,
            economicalCharacterDefense: false,
          })
        : undefined,
  };
}

const XEBEC_DEFENSIVE_PUMPS: ReadonlyMap<string, number> = new Map([
  ["OP17-057", 1_000],
  ["OP17-049", 1_000],
  ["OP17-040", 3_000],
  ["OP17-048", 3_000],
]);

// OP17-048 debuffs a Character for the whole turn, not just this battle, so it still has value during Leader attacks.

export function createOp17XebecDefensiveTriggerPolicy(): PolicyModule {
  return {
    id: "op17-xebec-defensive-trigger",
    decide: ({ observation }): PolicyDecision | undefined =>
      declineHopelessPump(observation),
  };
}

function declineHopelessPump(
  observation: GameObservation,
): PolicyDecision | undefined {
  const battle = observation.activeBattle;
  if (!battle) return undefined;
  const effects = observation.legalActions.filter(
    (action) => action.type === "resolve-effect",
  );
  if (effects.length !== 2) return undefined;
  const apply = effects.find(
    (action) =>
      action.option.kind === "confirm" && action.option.choice === "apply",
  );
  const skip = effects.find(
    (action) =>
      action.option.kind === "skip" ||
      (action.option.kind === "confirm" && action.option.choice === "done"),
  );
  if (!apply || !skip) return undefined;

  const pump = XEBEC_DEFENSIVE_PUMPS.get(apply.sourceCardNumber);
  if (pump === undefined) return undefined;

  const t = tacticsFor(observation);
  const demand = t.counterDemand(
    battle.attackPower,
    battle.targetPower + battle.counterPower,
  );
  if (demand === 0) {
    return decision(
      skip,
      "Decline the pump: this attack already fails, so the card it costs would buy nothing.",
    );
  }
  if (demand > pump) {
    return decision(
      skip,
      "Decline the pump: it cannot close this gap on its own, and a battle that needs the rest of the hand behind it costs more cards than the Life it saves.",
    );
  }
  return undefined;
}

const XEBEC_HAND_COSTS: ReadonlySet<string> = new Set([
  "OP17-039",
  "OP17-040",
  "OP17-044",
  "OP17-048",
  "OP17-049",
  "OP17-057",
]);

function trashRank(observation: GameObservation, cardNumber: string): number {
  const stageInPlay = observation.self.stage !== null;
  if (cardNumber === "OP17-057") return stageInPlay ? 0 : 4;
  if (cardNumber === "OP17-055" || cardNumber === "OP17-056") return 2;
  return 1;
}

export function createOp17XebecTrashPolicy(): PolicyModule {
  return {
    id: "op17-xebec-trash",
    decide: ({ observation }): PolicyDecision | undefined =>
      chooseTrashFuel(observation),
  };
}

function chooseTrashFuel(
  observation: GameObservation,
): PolicyDecision | undefined {
  const costs = observation.legalActions.filter(
    (action) =>
      action.type === "resolve-effect" &&
      XEBEC_HAND_COSTS.has(action.sourceCardNumber) &&
      action.option.kind === "card" &&
      action.option.owner === "self" &&
      action.option.zone === "hand",
  );
  if (costs.length < 2) return undefined;
  const best = costs.reduce((left, right) => {
    const l = trashRank(observation, cardNumberOf(left));
    const r = trashRank(observation, cardNumberOf(right));
    return r < l ? right : left;
  });
  return decision(
    best,
    "Pay the trash cost with the card the deck can most afford to lose: its Counter Events and an unplayed Fullalead are its only defence, since every Character in the list prints none.",
  );
}

function cardNumberOf(action: LegalAction): string {
  return action.type === "resolve-effect" && action.option.kind === "card"
    ? action.option.card.cardNumber
    : "";
}

const XEBEC_EARLY_BODY_COST = 3;

const XEBEC_HAND_DEFENCE: ReadonlySet<string> = new Set([
  "OP17-055",
  "OP17-056",
  "OP17-057",
]);

export function createOp17XebecMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op17-xebec-mulligan",
    keep: (observation) =>
      observation.self.hand.some(
        (card) =>
          observation.cardFacts[card.cardNumber]?.category === "character" &&
          card.cost <= XEBEC_EARLY_BODY_COST,
      ) &&
      observation.self.hand.some((card) =>
        XEBEC_HAND_DEFENCE.has(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with a Character the early turns can play and a card that can defend from hand: this list prints no Counter on any Character, so the Events and Fullalead are all of it.",
    mulliganBecause:
      "Mulligan: a hand of cheap cards is not an opening here unless one of them is a body, and unless something in it can answer an attack.",
  });
}

const XEBEC_LOCK_PRIORITY: ReadonlyMap<string, number> = new Map([
  ["OP17-044", 40],
  ["OP17-054", 30],
]);

export function createOp17XebecLockPolicy(): PolicyModule {
  return heuristics("op17-xebec-lock", [
    prefer(
      "Buy the turn rather than the body: a rested Captain John is the opponent's only legal attack target, and Stussy switches an attacker off, both for DON!! rather than for cards.",
    )
      .when((t) => t.facingLethal)
      .by(WEIGHT.deck)
      .play((card) => XEBEC_LOCK_PRIORITY.get(card.cardNumber) ?? card.cost),
  ]);
}

export function createOp17XebecLethalPumpPolicy(): PolicyModule {
  return {
    id: "op17-xebec-lethal-pump",
    decide: ({ observation }): PolicyDecision | undefined =>
      payForTheLastLife(observation),
  };
}

function payForTheLastLife(
  observation: GameObservation,
): PolicyDecision | undefined {
  const battle = observation.activeBattle;
  if (!battle) return undefined;
  const t = tacticsFor(observation);
  if (!t.leaderUnderAttack || !t.facingLethal) return undefined;
  const effects = observation.legalActions.filter(
    (action) => action.type === "resolve-effect",
  );
  if (effects.length !== 2) return undefined;
  const apply = effects.find(
    (action) =>
      action.option.kind === "confirm" && action.option.choice === "apply",
  );
  if (!apply || !XEBEC_DEFENSIVE_PUMPS.has(apply.sourceCardNumber)) {
    return undefined;
  }
  const demand = t.counterDemand(
    battle.attackPower,
    battle.targetPower + battle.counterPower,
  );
  if (demand === 0 || demand > boardPumpTotal(observation)) return undefined;
  return decision(
    apply,
    "Pay the pump: the swings still aimed at this Leader end the game, so there is no later battle to hold the card for, and these clauses stack across the same attack.",
  );
}

function boardPumpTotal(observation: GameObservation): number {
  const sources = [
    ...observation.self.board.map((card) => card.cardNumber),
    ...(observation.self.stage ? [observation.self.stage.cardNumber] : []),
  ];
  return sources.reduce(
    (total, cardNumber) => total + (XEBEC_DEFENSIVE_PUMPS.get(cardNumber) ?? 0),
    0,
  );
}

export function createOp17XebecKeepPayoffPolicy(): PolicyModule {
  return {
    id: "op17-xebec-keep-payoff",
    veto: ({ observation }, action): string | undefined => {
      if (
        action.type !== "resolve-effect" ||
        !XEBEC_HAND_COSTS.has(action.sourceCardNumber) ||
        action.option.kind !== "card" ||
        action.option.owner !== "self" ||
        action.option.zone !== "hand" ||
        action.option.card.cardNumber !== "OP17-118"
      ) {
        return undefined;
      }
      const copies = observation.self.hand.filter(
        (card) => card.cardNumber === "OP17-118",
      ).length;
      if (copies > 1) return undefined;
      return "Keep the last OP17-118: the spare copies are the engine's fuel, but this one is the deck's only way to put a board back, and it reaches the 10 DON!! to cast it in nine games out of ten.";
    },
  };
}

const XEBEC_DEPLOY_BUDGET = 9;

export function createOp17XebecDeployPolicy(): PolicyModule {
  return {
    id: "op17-xebec-deploy",
    decide: ({ observation }): PolicyDecision | undefined =>
      chooseDeploy(observation),
  };
}

function chooseDeploy(
  observation: GameObservation,
): PolicyDecision | undefined {
  const fromXebec = observation.legalActions.filter(
    (action) =>
      action.type === "resolve-effect" &&
      action.sourceCardNumber === "OP17-118",
  );
  if (fromXebec.length !== observation.legalActions.length) return undefined;
  const t = tacticsFor(observation);
  const candidates = fromXebec.flatMap((action) => {
    if (action.type !== "resolve-effect") return [];
    const option = action.option;
    if (option.kind !== "card") return [];
    if (option.zone !== "hand" || option.owner !== "self") return [];
    const card = t.hand.find(
      (held) => held.instanceId === option.card.instanceId,
    );
    return card ? [{ action, card }] : [];
  });
  if (candidates.length < 2) return undefined;

  let best: { action: LegalAction; score: number } | undefined;
  for (const first of candidates) {
    let partner = 0;
    for (const second of candidates) {
      if (second.card.instanceId === first.card.instanceId) continue;
      if (second.card.cardNumber === first.card.cardNumber) continue;
      if (first.card.cost + second.card.cost > XEBEC_DEPLOY_BUDGET) continue;
      partner = Math.max(partner, worthInHand(second.card));
    }
    const score = worthInHand(first.card) + partner;
    if (!best || score > best.score) best = { action: first.action, score };
  }
  if (!best) return undefined;
  return decision(
    best.action,
    "Deploy the best pair the 9 cost reaches, not the biggest single body: the budget is shared, so the largest card first often leaves room for nothing but a 2-drop.",
  );
}
