import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  decision,
  mustPreventCurrentLeaderHit,
  willSpendToSaveCharacter,
  type PolicyDecision,
} from "../generic-policy.js";
import { counterWindowCloses } from "../format/defence.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { Tactics } from "../tactics.js";
import type { PolicyModule } from "../policy-module.js";
import { heuristics, never, prefer, preferAmong } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";

const LUCY_LEADER = "OP15-002";

const PITCH_STEP = 1_000;

const LUCY_STAGE = "OP15-057";

const STAGE_STEP = 2_000;

function pitchOptions(
  observation: GameObservation,
  source: string,
): LegalAction[] {
  return observation.legalActions.filter(
    (action) =>
      action.type === "resolve-effect" &&
      action.sourceCardNumber === source &&
      action.option.kind === "card" &&
      action.option.zone === "hand" &&
      action.option.owner === "self",
  );
}

function pitchDecline(observation: GameObservation): LegalAction | undefined {
  return observation.legalActions.find(
    (action) =>
      action.type === "resolve-effect" &&
      action.sourceCardNumber === LUCY_LEADER &&
      action.option.kind === "confirm",
  );
}

// Engine keeps picked cards in self.hand and defers power/shortfall updates until choose resolves, so count picks by remaining offers.
function alreadyPitched(observation: GameObservation): number {
  const eligible = observation.self.hand.filter((card) => {
    const facts = observation.cardFacts[card.cardNumber];
    return facts?.category === "event" || facts?.category === "stage";
  }).length;
  return Math.max(0, eligible - pitchOptions(observation, LUCY_LEADER).length);
}

function stageCredit(observation: GameObservation): number {
  const stage = observation.self.stage;
  if (!stage || stage.cardNumber !== LUCY_STAGE || stage.rested) return 0;
  const payable = observation.self.hand.some((card) => {
    const facts = observation.cardFacts[card.cardNumber];
    return facts?.category === "event" || facts?.category === "stage";
  });
  return payable ? STAGE_STEP : 0;
}

const COUNTER_CARD_ASSUMED = 2_000;

function uncounterablePitch(
  observation: GameObservation,
  paid: number,
): number | undefined {
  const battle = observation.activeBattle;
  if (!battle) return undefined;
  if (observation.opponent.lifeCount > 1) return undefined;
  const blockerReady = observation.opponent.board.some((card) => {
    if (card.rested) return false;
    const keywords = observation.cardFacts[card.cardNumber]?.rules.keywords;
    return keywords?.includes("Blocker") ?? false;
  });
  if (blockerReady) return undefined;
  const line =
    battle.targetPower +
    observation.opponent.handCount * COUNTER_CARD_ASSUMED +
    1;
  const shortfall = line - battle.attackPower;
  const needed = Math.max(0, Math.ceil(shortfall / PITCH_STEP));
  const reachable = paid + pitchOptions(observation, LUCY_LEADER).length;
  return needed <= reachable ? needed : undefined;
}

function pitchVerdict(observation: GameObservation): {
  readonly pay: boolean;
  readonly because: string;
} {
  const battle = observation.activeBattle;
  if (!battle) {
    return {
      pay: false,
      because: "No battle for the Leader's power to be in.",
    };
  }
  const leaderId = `${observation.viewer}-leader`;
  const paid = alreadyPitched(observation) * PITCH_STEP;

  if (battle.targetInstanceId === leaderId) {
    if (battle.counterShortfall === 0) {
      return {
        pay: false,
        because:
          "Keep the card: this attack already fails, so more power on the Leader changes nothing.",
      };
    }
    if (!mustPreventCurrentLeaderHit(observation)) {
      return {
        pay: false,
        because:
          "Take the hit: the Counter window would not spend a card on it either, and the Life card refills the hand the Leader pitches from.",
      };
    }
    if (paid + stageCredit(observation) >= battle.counterShortfall) {
      return {
        pay: false,
        because:
          "Stop: the cards already trashed carry the Leader past this attack.",
      };
    }
    const ownReach =
      paid +
      pitchOptions(observation, LUCY_LEADER).length * PITCH_STEP +
      stageCredit(observation);
    if (
      ownReach < battle.counterShortfall &&
      !counterWindowCloses(observation, battle.counterShortfall - ownReach)
    ) {
      return {
        pay: false,
        because:
          "Keep the cards: the Events cannot carry this attack on their own, and the Counter window will not pay for the rest -- so trashing one buys a smaller loss rather than a save.",
      };
    }
    return {
      pay: true,
      because:
        "Trash an Event for the 1000 this attack has to be survived by -- power the hand's Counter-less Events can buy no other way.",
    };
  }

  if (battle.attackerInstanceId !== leaderId) {
    return {
      pay: false,
      because: "Keep the card: the Leader is not in this battle.",
    };
  }
  if (battle.targetInstanceId.endsWith("-leader")) {
    const needed = uncounterablePitch(observation, paid / PITCH_STEP);
    if (needed === undefined) {
      return {
        pay: false,
        because:
          "Keep the card: this hit lands whatever the Leader's power is, and the Events are what the deck's turns are made of.",
      };
    }
    if (paid / PITCH_STEP >= needed) {
      return {
        pay: false,
        because:
          "Stop: the attack is already past everything their hand can Counter.",
      };
    }
    return {
      pay: true,
      because:
        "Trash an Event: on their last Life, the 1000 that puts this attack past their whole hand's Counter is the game.",
    };
  }
  const shortfall = battle.targetPower + 1 - (battle.attackPower + paid);
  if (shortfall <= 0) {
    return {
      pay: false,
      because: "Stop: the attack already beats this Character.",
    };
  }
  if (shortfall > pitchOptions(observation, LUCY_LEADER).length * PITCH_STEP) {
    return {
      pay: false,
      because:
        "Keep the cards: the whole hand still does not beat this Character.",
    };
  }
  return {
    pay: true,
    because: "Trash an Event for the 1000 that turns this attack into a K.O.",
  };
}

function pitchValue(
  observation: GameObservation,
  action: LegalAction,
): { counterEvent: number; cost: number } | undefined {
  if (action.type !== "resolve-effect") return undefined;
  if (action.option.kind !== "card") return undefined;
  const facts = observation.cardFacts[action.option.card.cardNumber];
  return {
    counterEvent: facts?.rules.hasCounterEvent ? 1 : 0,
    cost: action.option.card.cost ?? 0,
  };
}

export function createOp15LucyPitchPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUCY_LEADER) return undefined;
    const options = pitchOptions(observation, LUCY_LEADER);
    if (options.length === 0) return undefined;
    const decline = pitchDecline(observation);
    if (!decline) return undefined;
    if (options.length + 1 !== observation.legalActions.length)
      return undefined;

    const verdict = pitchVerdict(observation);
    if (!verdict.pay) return decision(decline, verdict.because);

    const priced = options
      .map((action) => ({ action, value: pitchValue(observation, action) }))
      .filter(
        (
          entry,
        ): entry is {
          action: LegalAction;
          value: { counterEvent: number; cost: number };
        } => entry.value !== undefined,
      );
    if (priced.length !== options.length) return undefined;
    const best = priced.reduce((left, right) =>
      right.value.counterEvent !== left.value.counterEvent
        ? right.value.counterEvent < left.value.counterEvent
          ? right
          : left
        : right.value.cost < left.value.cost
          ? right
          : left,
    );
    return decision(best.action, verdict.because);
  };
}

export function createOp15LucyStagePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUCY_LEADER) return undefined;
    const apply = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === LUCY_STAGE &&
        action.optionId === "apply",
    );
    const skip = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === LUCY_STAGE &&
        action.optionId === "skip",
    );
    if (apply && skip) {
      if (observation.legalActions.length !== 2) return undefined;
      const battle = observation.activeBattle;
      if (!battle) {
        return decision(skip, "No battle for the Stage's 2000 to be in.");
      }
      if (battle.counterShortfall === 0) {
        return decision(
          skip,
          "Keep the card: this attack already fails, so the Stage's 2000 changes nothing.",
        );
      }
      const leaderId = `${observation.viewer}-leader`;
      const defended =
        battle.targetInstanceId === leaderId
          ? mustPreventCurrentLeaderHit(observation)
          : willSpendToSaveCharacter(
              observation,
              observation.self.board.find(
                (card) => card.instanceId === battle.targetInstanceId,
              )?.cardNumber ?? "",
              battle.counterShortfall,
              { protectedCards: LUCY_PROTECTED_FROM_COUNTER },
            );
      if (!defended) {
        return decision(
          skip,
          battle.targetInstanceId === leaderId
            ? "Take the hit: the Counter window would not spend a card on it either, and the Life card refills the hand."
            : "Let the body go: it is not one the deck spends a card to keep.",
        );
      }
      if (
        battle.counterShortfall > STAGE_STEP &&
        !counterWindowCloses(observation, battle.counterShortfall - STAGE_STEP)
      ) {
        return decision(
          skip,
          "Keep the card: the Stage's 2000 does not carry this attack on its own, and the Counter window will not pay for the rest.",
        );
      }
      return decision(
        apply,
        "Rest the Stage for the 2000 that decides this battle -- one card, and the Stage refreshes before the next attack.",
      );
    }

    const options = pitchOptions(observation, LUCY_STAGE);
    if (options.length < 2) return undefined;
    if (options.length !== observation.legalActions.length) return undefined;
    const priced = options
      .map((action) => ({ action, value: pitchValue(observation, action) }))
      .filter(
        (
          entry,
        ): entry is {
          action: LegalAction;
          value: { counterEvent: number; cost: number };
        } => entry.value !== undefined,
      );
    if (priced.length !== options.length) return undefined;
    const best = priced.reduce((left, right) =>
      right.value.counterEvent !== left.value.counterEvent
        ? right.value.counterEvent < left.value.counterEvent
          ? right
          : left
        : right.value.cost < left.value.cost
          ? right
          : left,
    );
    return decision(
      best.action,
      "Pay the Stage with the Event the deck can most afford to lose.",
    );
  };
}

const FREE_EVENT_BODIES = ["OP15-014", "OP15-046"];

export function createOp15LucyFreeEventPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUCY_LEADER) return undefined;
    // Category check prevents hijacking nested chooses opened by a free Event (e.g. OP15-054), which keep the body's sourceCardNumber.
    const source = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        FREE_EVENT_BODIES.includes(action.sourceCardNumber) &&
        action.option.kind === "card" &&
        action.option.zone === "hand" &&
        action.option.card.category === "event",
    );
    if (!source || source.type !== "resolve-effect") return undefined;
    const body = source.sourceCardNumber;
    const options = pitchOptions(observation, body);
    if (
      options.some(
        (action) =>
          action.type !== "resolve-effect" ||
          action.option.kind !== "card" ||
          action.option.card.category !== "event",
      )
    )
      return undefined;
    const decline = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === body &&
        action.option.kind === "confirm",
    );
    if (!decline) return undefined;
    if (options.length + 1 !== observation.legalActions.length)
      return undefined;

    const theyHaveABody = observation.opponent.board.length > 0;
    interface Ranked {
      action: LegalAction;
      tier: number;
      cost: number;
    }
    const ranked: Ranked[] = [];
    for (const action of options) {
      if (action.type !== "resolve-effect") return undefined;
      if (action.option.kind !== "card") return undefined;
      const card = action.option.card;
      const rules = observation.cardFacts[card.cardNumber]?.rules;
      if (!rules) return undefined;
      const tier = rules.hasCounterEvent
        ? theyHaveABody
          ? 1
          : 0
        : rules.removalText && theyHaveABody
          ? 3
          : rules.advantageText
            ? 2
            : 0;
      ranked.push({ action, tier, cost: card.cost ?? 0 });
    }
    const best = ranked.reduce<Ranked | undefined>(
      (left, right) =>
        left === undefined ||
        right.tier > left.tier ||
        (right.tier === left.tier && right.cost > left.cost)
          ? right
          : left,
      undefined,
    );
    if (!best) return undefined;
    if (best.tier === 0) {
      return decision(
        decline,
        "Decline the free cast: the only Event it reaches is one the Counter window will spend in a battle.",
      );
    }
    return decision(
      best.action,
      best.tier === 3
        ? "Cast the removal Event this body exists to pay for, largest first."
        : best.tier === 2
          ? "Cast the Event that buys cards: there is no Character for the removal to point at."
          : "Cast the Counter Event into their body: free, it is still the Leader's draw, and the -3000 is what this turn's attacks run into.",
    );
  };
}

const LUCY_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP15-046",
  "OP15-014",
]);

export function createOp15LucyCounterPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUCY_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: LUCY_PROTECTED_FROM_COUNTER,
      counterEventBeatsCards: 2,
    });
  };
}

const LUCY_KEEPS = ["OP15-040", "OP15-053", "OP15-057"];

export function createOp15LucyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op15-lucy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        LUCY_KEEPS.includes(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with OP15-040, OP15-053 or OP15-057: all three cost 1, all three replace themselves, and two of them dig for the body the Events are cast off.",
    mulliganBecause:
      "Mulligan a hand with no 1-cost searcher and no Stage: the Events in it cannot be cast until a 4-cost body arrives to cast them.",
  });
}

export function createOp15LucyStageFirstModule(): PolicyModule {
  return heuristics("op15-lucy-stage-first", [
    prefer(
      "Play Dressrosa Kingdom before the bodies: it draws a card on the way in and turns every Counter-less Event in hand into +2000.",
    )
      .when((t) => t.observation.self.stage === null)
      .play((card) => (card.cardNumber === LUCY_STAGE ? 1 : 0)),
  ]);
}

function costToLose(
  observation: GameObservation,
  card: { cardNumber: string; cost: number | null },
): number {
  const facts = observation.cardFacts[card.cardNumber];
  const cost = card.cost ?? 0;
  if (facts?.category === "stage") {
    return observation.self.stage === null ? 12 : 1;
  }
  if (facts?.category === "event") {
    return facts.rules.hasCounterEvent ? 10 : cost;
  }
  if (FREE_EVENT_BODIES.includes(card.cardNumber)) return 30 + cost;
  return 15 + cost;
}

// Exclude Leader/Stage pitch sources: narrowing here can hide the card their decide policy chose and fall back to generic rules.
export function createOp15LucyHandPaymentModule(): PolicyModule {
  return heuristics("op15-lucy-hand-payment", [
    preferAmong(
      "Pay the cost with the card this hand can most afford to lose: a Counter-less Event before the Counter one, and the bodies that cast Events last.",
    ).effect((action, t) => {
      if (action.effectKind !== "mechanic-choice") return false;
      if (action.sourceCardNumber === LUCY_LEADER) return false;
      if (action.sourceCardNumber === LUCY_STAGE) return false;
      if (action.destination?.zone !== "trash") return false;
      if (action.destination.player !== "self") return false;
      if (action.option.kind !== "card") return false;
      if (action.option.owner !== "self" || action.option.zone !== "hand")
        return false;
      // Never zero: `rank-among` drops a candidate scored at nothing.
      return 100 - costToLose(t.observation, action.option.card);
    }),
    // Engine attributes OP15-054's free play to FREE_EVENT_BODIES when cast via one, so both sources must be matched.
    preferAmong(
      "Put the free-cast body down with the free play; a body that casts an Event is worth more on the field than a larger one that does not.",
    ).effect((action, t) => {
      if (!["OP15-054", ...FREE_EVENT_BODIES].includes(action.sourceCardNumber))
        return false;
      if (action.destination !== undefined) return false;
      if (action.option.kind !== "card") return false;
      if (action.option.owner !== "self" || action.option.zone !== "hand")
        return false;
      const facts = t.observation.cardFacts[action.option.card.cardNumber];
      if (facts?.category !== "character") return false;
      return costToLose(t.observation, action.option.card);
    }),
  ]);
}

// Match cost.trashesFromHand === 2, not sourceCardNumber: casting Fire Fist off OP15-046 attributes the offer to OP15-046.
export function createOp15LucyFireFistPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LUCY_LEADER) return undefined;
    if (observation.legalActions.length !== 2) return undefined;
    const apply = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "confirm" &&
        action.option.choice === "apply" &&
        action.cost?.trashesFromHand === 2 &&
        ["OP15-020", ...FREE_EVENT_BODIES].includes(action.sourceCardNumber),
    );
    const skip = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" && action.option.kind === "skip",
    );
    if (!apply || !skip) return undefined;
    const worthTwoCards = observation.opponent.board.some((card) => {
      if (card.currentPower > 0) return false;
      const facts = observation.cardFacts[card.cardNumber];
      return (
        (facts?.cost ?? 0) >= 4 ||
        (facts?.rules.keywords ?? []).includes("Blocker")
      );
    });
    if (!worthTwoCards) {
      return decision(
        skip,
        "Keep the two cards: nothing at 0 power is worth them, and the -8000 already holds the body it landed on for their turn.",
      );
    }
    return decision(
      apply,
      "Trash two cards to K.O. the body Fire Fist put at 0: a Blocker or a 4-cost is worth more than two +1000s.",
    );
  };
}

const LUCY_MEMENTO = "OP15-054";

const MEMENTO_PLAY_COST = 4;

function mementoLineOpen(t: Tactics): boolean {
  const castable = t.observation.legalActions.some(
    (action) =>
      action.type === "activate-main" &&
      action.sourceCardNumber === LUCY_MEMENTO,
  );
  if (!castable) return false;
  return t.hand.some((card) => {
    const facts = t.observation.cardFacts[card.cardNumber];
    return facts?.category === "character" && card.cost <= MEMENTO_PLAY_COST;
  });
}

export function createOp15LucyMementoLineModule(): PolicyModule {
  return heuristics("op15-lucy-memento-line", [
    never(
      "Hold the body: OP15-054 plays it for the same DON!!, and draws two on the way.",
    )
      .when(mementoLineOpen)
      .play((card, t) => {
        const facts = t.observation.cardFacts[card.cardNumber];
        return (
          facts?.category === "character" && card.cost <= MEMENTO_PLAY_COST
        );
      }),
    prefer(
      "Cast OP15-054 ahead of the other Events: its play half is the turn's body.",
    )
      .when(mementoLineOpen)
      .activate((action) => action.sourceCardNumber === LUCY_MEMENTO),
  ]);
}

const PRESS_LIFE = 1;

const PRESS_ATTACKS = 2;

const PRESS_OVER = 1_000;

function reachShortfalls(t: Tactics): number[] {
  const leaderId = `${t.observation.viewer}-leader`;
  const units = [
    { id: leaderId, power: t.selfLeaderPower },
    ...t.observation.self.board.map((card) => ({
      id: card.instanceId,
      power: card.currentPower,
    })),
  ];
  return units
    .filter((unit) => t.couldAttack(unit.id))
    .map((unit) =>
      Math.max(0, Math.ceil((t.opponentLeaderPower - unit.power) / 1_000)),
    )
    .sort((left, right) => left - right);
}

function pressNeed(t: Tactics): number | undefined {
  if (t.observation.phase !== "main") return undefined;
  if (t.opponentLife > PRESS_LIFE) return undefined;
  const activeDon = t.observation.self.activeDon;
  if (activeDon === 0) return undefined;
  const shortfalls = reachShortfalls(t);
  if (shortfalls.length < PRESS_ATTACKS) return undefined;
  const needed = shortfalls
    .slice(0, PRESS_ATTACKS)
    .reduce((sum, shortfall) => sum + shortfall, 0);
  return needed <= activeDon ? needed : undefined;
}

function pressOpen(t: Tactics): boolean {
  return pressNeed(t) !== undefined;
}

export function createOp15LucyPressModule(): PolicyModule {
  return heuristics("op15-lucy-press", [
    never(
      "Hold the board: on their last Life every DON!! is an attack they have to Counter.",
    )
      .when(pressOpen)
      .play(() => true),
    never(
      "Hold the Event: its DON!! is an attack they have to Counter, and in hand it is +1000 on the way in.",
    )
      .when(pressOpen)
      .activate((action, t) =>
        t.hand.some((card) => card.instanceId === action.sourceInstanceId),
      ),
    prefer(
      "Give the DON!! to the attacker nearest to reaching their Leader, so the turn makes another attack rather than a larger one.",
    )
      .when(pressOpen)
      .attachDon((action, t) => {
        const target = action.targetInstanceId;
        if (!t.couldAttack(target)) return false;
        const power =
          target === `${t.observation.viewer}-leader`
            ? t.selfLeaderPower
            : t.ownCurrentPower(target);
        if (power === undefined) return false;
        const shortfall = t.opponentLeaderPower + PRESS_OVER - power;
        if (shortfall <= 0) return 1;
        if (shortfall > 1_000 * t.observation.self.activeDon) return false;
        return 100 - shortfall / 1_000;
      }),
  ]);
}
