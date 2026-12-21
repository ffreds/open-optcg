import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  attackerPower,
  chooseGenericBlock,
  chooseGenericCounter,
  chooseGenericTrigger,
  decision,
  opponentLeaderId,
  pass,
  selfLeaderId,
  viableAttacks,
  type AttackAction,
  type PolicyDecision,
} from "../generic-policy.js";
import {
  cardNumberForPlay,
  chooseSt32Effect,
  opponentThreatValue,
  ST32_KEEPABLE_OPENERS,
  ST32_PROTECTED_CARDS,
  type PlayAction,
} from "./st32-cards.js";
import type { RulesPolicy } from "../policy-chain.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import { tacticsFor } from "../tactics.js";

const ST32_LEADER = "OP12-020";

export function createSt32MulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st32-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        ST32_KEEPABLE_OPENERS.has(card.cardNumber),
      ),
    keepBecause: "Keep a functional ST32 opener.",
    mulliganBecause: "Mulligan for an ST32 engine piece.",
  });
}

const ZORO_RESTAND_DON = 3;

export function createSt32RulesPolicy(): RulesPolicy {
  return (observation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== ST32_LEADER) return undefined;
    const actions = observation.legalActions;
    if (actions.length === 1)
      return decision(actions[0]!, "Only one legal action is available.");

    const effects = actions.filter(
      (action): action is Extract<LegalAction, { type: "resolve-effect" }> =>
        action.type === "resolve-effect",
    );
    if (effects.length > 0) return chooseSt32Effect(observation, effects);

    const trigger = chooseGenericTrigger(actions);
    if (trigger) return trigger;
    const block = chooseGenericBlock(observation, actions);
    if (block) return block;
    if (observation.phase === "counter") {
      return chooseGenericCounter(observation, actions, {
        protectedCards: ST32_PROTECTED_CARDS,
      });
    }
    if (observation.phase !== "main") return undefined;

    const leaderId = selfLeaderId(observation);

    const zoroRestand = actions.find(
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === ST32_LEADER &&
        action.sourceInstanceId === leaderId,
    );
    if (zoroRestand)
      return decision(zoroRestand, "Use Zoro's earned once-per-turn restand.");

    if (observation.self.leader.attachedDon >= ZORO_RESTAND_DON) {
      const leaderAttack = chooseSt32Attack(observation, actions, leaderId);
      if (leaderAttack) return leaderAttack;
    }

    // ST32_PLAY_RULES already narrowed legalActions before this decide ladder runs, so the first play-card is the best play.
    const play = actions.find(
      (action): action is PlayAction => action.type === "play-card",
    );
    if (play) {
      return decision(
        play,
        `Develop ${cardNumberForPlay(observation, play) ?? "the best line"} before spending DON!! on power.`,
      );
    }

    const repeatableActivation = actions.find(
      (action) =>
        action.type === "activate-main" &&
        ["OP12-026", "OP12-028"].includes(action.sourceCardNumber) &&
        action.targetInstanceId !== "none",
    );
    if (repeatableActivation) {
      return decision(
        repeatableActivation,
        "Convert rested DON!! into Leader DON!! now that this turn's costs are paid.",
      );
    }

    const leaderAttached = observation.self.leader.attachedDon;
    if (
      leaderAttached < ZORO_RESTAND_DON &&
      leaderAttached + observation.self.activeDon >= ZORO_RESTAND_DON
    ) {
      const leaderAttachment = actions.find(
        (action) =>
          action.type === "attach-don" && action.targetInstanceId === leaderId,
      );
      if (leaderAttachment)
        return decision(
          leaderAttachment,
          "Spend leftover DON!! toward the Leader's three-DON!! restand.",
        );
    }

    const leaderAttack = chooseSt32Attack(observation, actions, leaderId);
    if (leaderAttack) return leaderAttack;

    const eventRestand = actions.find(
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP12-039",
    );
    if (eventRestand && observation.self.leader.rested) {
      return decision(
        eventRestand,
        "Spend the Event restand only after the Leader's first attack.",
      );
    }

    const worthwhile = bestThresholdAttachment(observation, actions);
    if (worthwhile && worthwhile.gain > 0)
      return decision(
        worthwhile.action,
        "Attach DON!! where it forces another Counter card out of the defender.",
      );

    const characterAttack = chooseSt32Attack(observation, actions);
    if (characterAttack) return characterAttack;

    const activation = actions.find(
      (action) =>
        action.type === "activate-main" && action.targetInstanceId !== "none",
    );
    if (activation)
      return decision(activation, "Use the remaining ST32 activation.");

    const attachment = bestThresholdAttachment(observation, actions);
    if (attachment)
      return decision(
        attachment.action,
        "Convert the last DON!! into attack power for an ST32 attacker.",
      );

    return decision(
      pass(actions),
      "No remaining action improves development, pressure, or defense.",
    );
  };
}

function bestThresholdAttachment(
  observation: GameObservation,
  actions: readonly LegalAction[],
): { action: LegalAction; gain: number } | undefined {
  const t = tacticsFor(observation);
  const gain = (
    action: Extract<LegalAction, { type: "attach-don" }>,
  ): number => {
    if (!t.canAttack(action.targetInstanceId)) return -1;
    const power = t.ownCurrentPower(action.targetInstanceId);
    if (power === undefined) return -1;
    return (
      t.cardsToSurviveLeaderHit(power + 1_000) -
      t.cardsToSurviveLeaderHit(power)
    );
  };
  return actions
    .filter(
      (action): action is Extract<LegalAction, { type: "attach-don" }> =>
        action.type === "attach-don",
    )
    .map((action) => ({ action, gain: gain(action) }))
    .sort((left, right) => right.gain - left.gain)[0];
}

// Restand triggers on attack declaration (even losses); using it bars <=7-cost Character attacks, so offered targets prove it is unspent.
function chooseSt32Attack(
  observation: GameObservation,
  actions: readonly LegalAction[],
  onlyAttacker?: string,
): PolicyDecision | undefined {
  const scoped = onlyAttacker
    ? actions.filter(
        (action) =>
          action.type !== "attack" ||
          action.attackerInstanceId === onlyAttacker,
      )
    : actions;
  const attacks = viableAttacks(observation, scoped);
  const leaderId = selfLeaderId(observation);
  const opponentLeader = opponentLeaderId(observation);
  const restandReachable =
    observation.self.leader.attachedDon >= ZORO_RESTAND_DON;

  const characterValue = new Map(
    observation.opponent.board.map((card) => [
      card.instanceId,
      opponentThreatValue(card),
    ]),
  );
  const opponentCost = new Map(
    observation.opponent.board.map((card) => [card.instanceId, card.cost]),
  );
  const everyLeaderCharacterAttack = scoped.filter(
    (action): action is AttackAction =>
      action.type === "attack" &&
      action.attackerInstanceId === leaderId &&
      action.targetInstanceId !== opponentLeader,
  );
  const restandUnspent = everyLeaderCharacterAttack.some(
    (action) => (opponentCost.get(action.targetInstanceId) ?? 0) <= 7,
  );
  if (restandReachable && restandUnspent) {
    const winnable = attacks.filter((action) =>
      everyLeaderCharacterAttack.includes(action),
    );
    const earnsRestand = (
      winnable.length > 0 ? winnable : everyLeaderCharacterAttack
    ).sort(
      (left, right) =>
        (characterValue.get(right.targetInstanceId) ?? 0) -
        (characterValue.get(left.targetInstanceId) ?? 0),
    )[0];
    if (earnsRestand)
      return decision(
        earnsRestand,
        winnable.length > 0
          ? "Battle the most valuable Character to earn Zoro's restand."
          : "Battle a Character to earn Zoro's restand, which is paid on declaration rather than on winning.",
      );
  }
  if (attacks.length === 0) return undefined;

  const leaderPressure = attacks
    .filter((action) => action.targetInstanceId === opponentLeader)
    .sort(
      (left, right) =>
        attackerPower(observation, left) - attackerPower(observation, right),
    )[0];
  if (leaderPressure) {
    return decision(
      leaderPressure,
      "Use the smallest attack that still connects, keeping the larger ones back.",
    );
  }
  const bestTrade = [...attacks].sort(
    (left, right) =>
      (characterValue.get(right.targetInstanceId) ?? 0) -
      (characterValue.get(left.targetInstanceId) ?? 0),
  )[0];
  if (!bestTrade) return undefined;
  return decision(bestTrade, "Take the most valuable remaining trade.");
}
