import { heuristics, mustAct, never, type Heuristic } from "../heuristics.js";
import {
  decision,
  mustPreventCurrentLeaderHit,
  passOrNone,
  willSpendToSaveCharacter,
  type CounterPolicyOptions,
} from "../generic-policy.js";
import {
  counterCardsFromHand,
  incomingLeaderAttacks,
  incomingLeaderDamage,
} from "../combat.js";
import type { PolicyContext, PolicyModule } from "../policy-module.js";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";

const LEADER_COUNTER_BUDGET = 2;

const LAST_LIFE_COUNTER_BUDGET = 3;

export function leaderCounterBudget(life: number): number {
  return life === 1 ? LAST_LIFE_COUNTER_BUDGET : LEADER_COUNTER_BUDGET;
}

export function counterWindowCloses(
  observation: GameObservation,
  residual: number,
  leaderOnly = false,
): boolean {
  if (residual <= 0) return true;
  if (
    leaderOnly &&
    !observation.activeBattle?.targetInstanceId.endsWith("-leader")
  ) {
    return false;
  }
  if (!mustPreventCurrentLeaderHit(observation)) return false;
  const cards = counterCardsFromHand(
    observation.self.hand.map((card) => card.currentCounter),
    residual,
  );
  return cards <= leaderCounterBudget(observation.self.lifeCount);
}

export function createCounterEventReserveModule(): PolicyModule {
  return heuristics("counter-event-reserve", [
    never(
      "Keep DON!! active to pay for the [Counter] Event in hand rather than resting it for +1000 power.",
    )
      .when(
        (t) =>
          t.cheapestCounterEventInHand > 0 &&
          t.don <= t.cheapestCounterEventInHand &&
          t.donOnField >= 4 &&
          t.observation.phase === "main",
      )
      .attachDon(
        (action, t) =>
          !(
            t.canCompleteDonAbility(action.targetInstanceId) &&
            t.couldAttack(action.targetInstanceId)
          ),
      ),
  ]);
}

export function createCounterBudgetModule(): PolicyModule {
  return heuristics("counter-budget", [
    never(
      "Absorb this Leader hit rather than spend a Counter line worth more than the Life it saves.",
    )
      .when((t) => {
        const battle = t.observation.activeBattle;
        if (!battle?.targetInstanceId.endsWith("-leader")) return false;
        if (t.selfLife <= 0) return false;
        // Only gate opening a line; checking after counterPower > 0 would abandon a partially paid defence.
        if (battle.counterPower > 0) return false;
        return t.counterCardsInHand() > leaderCounterBudget(t.selfLife);
      })
      .counter(() => true),
  ]);
}

export function createCounterOverDyingBlockModule(): PolicyModule {
  return {
    id: "counter-over-dying-block",
    decide(context) {
      const observation = context.observation;
      const battle = observation.activeBattle;
      if (!battle || !battle.targetInstanceId.endsWith("-leader")) {
        return undefined;
      }
      if (observation.self.lifeCount <= 0) return undefined;
      const blocks = context.actions.filter(
        (action): action is Extract<typeof action, { type: "block" }> =>
          action.type === "block",
      );
      if (blocks.length === 0) return undefined;
      const declining = passOrNone(context.actions);
      if (!declining) return undefined;
      const power = new Map(
        observation.self.board.map((card) => [
          card.instanceId,
          card.currentPower,
        ]),
      );
      const anySurvives = blocks.some(
        (block) =>
          (power.get(block.blockerInstanceId) ?? 0) > battle.attackPower,
      );
      if (anySurvives) return undefined;
      if (battle.counterShortfall <= 0) return undefined;
      const cards = counterCardsFromHand(
        observation.self.hand.map((card) => card.currentCounter),
        battle.counterShortfall,
      );
      if (cards > leaderCounterBudget(observation.self.lifeCount)) {
        return undefined;
      }
      return decision(
        declining,
        "Keep the Blocker: it dies to this attack, and the hand holds the Counter power to stop it instead.",
      );
    },
  };
}

export function createFreeBlockModule(): PolicyModule {
  return {
    id: "free-block",
    decide(context) {
      const battle = context.observation.activeBattle;
      if (!battle || !battle.targetInstanceId.endsWith("-leader")) {
        return undefined;
      }
      if (incomingLeaderAttacks(context.observation) > 0) return undefined;
      const blocks = context.actions.filter(
        (action): action is Extract<typeof action, { type: "block" }> =>
          action.type === "block",
      );
      if (blocks.length === 0) return undefined;
      const power = new Map(
        context.observation.self.board.map((card) => [
          card.instanceId,
          card.currentPower,
        ]),
      );
      const free = blocks.find(
        (block) =>
          (power.get(block.blockerInstanceId) ?? 0) > battle.attackPower,
      );
      if (!free) return undefined;
      return decision(
        free,
        "Block for free: this Character's power already exceeds the attack and no further Leader attack can land this turn, so it survives, no Life is lost, and nothing is given up.",
      );
    },
  };
}

function cheapestBlockUnder(
  context: PolicyContext,
  options: CounterPolicyOptions,
  price: (
    body: GameObservation["self"]["board"][number],
    shortfall: number,
    passCards: number,
  ) => number | undefined,
):
  | { action: Extract<LegalAction, { type: "block" }>; cards: number }
  | undefined {
  const observation = context.observation;
  const battle = observation.activeBattle;
  if (!battle || !battle.targetInstanceId.endsWith("-leader")) return undefined;
  if (observation.self.lifeCount <= 0) return undefined;
  if (battle.counterShortfall <= 0) return undefined;
  if (
    !mustPreventCurrentLeaderHit(
      observation,
      options.refreshedBoardHorizonAtLife,
    )
  ) {
    return undefined;
  }
  const blocks = context.actions.filter(
    (action): action is Extract<LegalAction, { type: "block" }> =>
      action.type === "block",
  );
  if (blocks.length === 0) return undefined;
  const board = new Map(
    observation.self.board.map((card) => [card.instanceId, card]),
  );
  const counters = observation.self.hand.map((card) => card.currentCounter);
  const passCards = counterCardsFromHand(counters, battle.counterShortfall);
  // Over leaderCounterBudget, counter-budget vetoes countering on pass (spending Life, not cards); must match other windows' budget helper.
  if (passCards > leaderCounterBudget(observation.self.lifeCount)) {
    return undefined;
  }

  let best:
    | {
        action: Extract<LegalAction, { type: "block" }>;
        cards: number;
        power: number;
      }
    | undefined;
  for (const block of blocks) {
    const body = board.get(block.blockerInstanceId);
    // blockerInstanceId may name the Leader on a redirect (absent from board); skip non-Character targets.
    if (body === undefined) continue;
    const shortfall = battle.attackPower - body.currentPower + 1;
    if (shortfall <= 0) continue;
    const cards = price(body, shortfall, passCards);
    if (cards === undefined) continue;
    if (!(cards < passCards)) continue;
    if (
      best === undefined ||
      cards < best.cards ||
      (cards === best.cards && body.currentPower < best.power)
    ) {
      best = { action: block, cards, power: body.currentPower };
    }
  }
  return best === undefined
    ? undefined
    : { action: best.action, cards: best.cards };
}

export function createPayoffKoBlockModule(
  payoffOnKo: ReadonlySet<string>,
  options: CounterPolicyOptions = {},
): PolicyModule {
  return {
    id: "block-payoff-ko",
    decide(context) {
      const best = cheapestBlockUnder(context, options, (body) =>
        payoffOnKo.has(body.cardNumber) ? 0 : undefined,
      );
      if (best === undefined) return undefined;
      return decision(
        best.action,
        "Block with a body whose K.O. is its own payoff: the Leader keeps its Life, no Counter card is spent, and the clause the body fires on the way out is what blocking with it was for.",
      );
    },
  };
}

export function createBlockDiscountModule(
  options: CounterPolicyOptions = {},
): PolicyModule {
  return {
    id: "block-discount",
    decide(context) {
      const observation = context.observation;
      const counters = observation.self.hand.map((card) => card.currentCounter);
      const best = cheapestBlockUnder(
        context,
        options,
        (body, shortfall, passCards) => {
          if (!Number.isFinite(passCards)) return undefined;
          if (
            !willSpendToSaveCharacter(
              observation,
              body.cardNumber,
              shortfall,
              options,
            )
          ) {
            return undefined;
          }
          const cards = counterCardsFromHand(counters, shortfall);
          return Number.isFinite(cards) ? cards : undefined;
        },
      );
      if (best === undefined) return undefined;
      return decision(
        best.action,
        "Block to cut the Counter bill: this body outpowers the Leader, so stopping the attack in front of it costs fewer cards than stopping it in front of the Leader.",
      );
    },
  };
}

const SAVE_BUDGET = 2_000;
const SAVE_PRICED = new Set(["OP16-045", "OP16-048", "OP16-056"]);
const SAVE_REACHED = new Set(["OP16-042", "OP16-032"]);

function savedCharacter(t: {
  observation: GameObservation;
}): { cardNumber: string; shortfall: number } | undefined {
  const observation = t.observation;
  const battle = observation.activeBattle;
  if (observation.phase !== "counter" || !battle) return undefined;
  const body = observation.self.board.find(
    (card) => card.instanceId === battle.targetInstanceId,
  );
  if (!body) return undefined;
  if (observation.self.lifeCount <= incomingLeaderDamage(observation)) {
    return undefined;
  }
  const shortfall =
    battle.attackPower - battle.targetPower - battle.counterPower + 1;
  if (shortfall <= 0 || shortfall > SAVE_BUDGET) return undefined;
  return { cardNumber: body.cardNumber, shortfall };
}

const savePriced = (t: { observation: GameObservation }): boolean => {
  const save = savedCharacter(t);
  // Lower bound excludes <= 1000 saves already handled by generic policy so --disable scoring does not misattribute them.
  return (
    save !== undefined &&
    save.shortfall > 1_000 &&
    SAVE_PRICED.has(save.cardNumber)
  );
};

const saveReached = (t: { observation: GameObservation }): boolean => {
  const save = savedCharacter(t);
  return save !== undefined && SAVE_REACHED.has(save.cardNumber);
};

export const COUNTER_SAVE_RULES: readonly Heuristic[] = [
  mustAct(
    "Save this Character: it is worth more than the default one-card budget allows for it.",
  )
    .as("price")
    .when(savePriced)
    .insteadOfPass(savePriced),
  mustAct(
    "Save this Character: the deck's [Blocker] wall and its largest body are not replaceable bodies.",
  )
    .as("reach")
    .when(saveReached)
    .insteadOfPass(saveReached),
];

function deployedNextTurn(observation: GameObservation): ReadonlySet<string> {
  let budget = Math.min(
    10,
    observation.self.activeDon + observation.self.restedDon + 2,
  );
  const deployed = new Set<string>();
  for (const card of [...observation.self.hand].sort(
    (left, right) => right.cost - left.cost,
  )) {
    if (card.cost > budget) continue;
    budget -= card.cost;
    deployed.add(card.instanceId);
  }
  return deployed;
}

export function surplusCardClosesLeaderHit(
  observation: GameObservation,
): boolean {
  const battle = observation.activeBattle;
  if (!battle?.targetInstanceId.endsWith("-leader")) return false;
  const required =
    battle.attackPower - battle.targetPower - battle.counterPower + 1;
  if (required <= 0) return false;
  const deployed = deployedNextTurn(observation);
  return observation.legalActions.some(
    (action) =>
      action.type === "counter" &&
      (action.counterPower ?? 0) >= required &&
      !deployed.has(action.cardInstanceId),
  );
}
