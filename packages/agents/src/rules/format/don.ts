import {
  heuristics,
  never,
  prefer,
  preferAmong,
  WEIGHT,
  type Heuristic,
} from "../heuristics.js";
import { optionCard, targetPower } from "../generic-policy.js";
import type { PolicyModule } from "../policy-module.js";
import { selfLeaderId, type Tactics } from "../tactics.js";
import { isWorthRemoving } from "./shared.js";
import type { LegalAction } from "@one-piece-sim/protocol";
import { cards } from "@one-piece-sim/cards";
import {
  getOnPlayMechanicProgram,
  mechanicProgramsByClause,
  programBuffsOwnPowerForTheTurn,
} from "@one-piece-sim/engine-core";

const RAMP_TURNS = 6;

const DON_POWER = 1_000;

const DON_DRAWN_PER_TURN = 2;

export function createDonReservationModule(): PolicyModule {
  return heuristics("don-reservation", [
    never(
      "Develop before powering up: this DON!! is the last one that can pay for a play.",
    )
      .when(
        (t) =>
          t.attachmentBlocksAllDevelopment &&
          t.opponentLife > 1 &&
          t.turn <= RAMP_TURNS &&
          t.observation.phase === "main",
      )
      // Exempts Leader board-wide [DON!! xN] auras to prevent mutual-veto deadlock with aura-before-bodies (both vetoing falls through to attack).
      .attachDon((action, t) => {
        const leaderId = selfLeaderId(t.observation);
        if (action.targetInstanceId !== leaderId) return true;
        if (
          !t.facts(t.observation.self.leader.cardNumber)?.rules
            .buffsAllCharacters
        )
          return true;
        return !(t.canCompleteDonAbility(leaderId) && t.couldAttack(leaderId));
      }),
  ]);
}

function attachmentShortfall(
  action: Extract<LegalAction, { type: "attach-don" }>,
  t: Tactics,
): number | undefined {
  const target = action.targetInstanceId;
  if (target === selfLeaderId(t.observation)) return undefined;
  if (t.canCompleteDonAbility(target)) return undefined;
  const power = t.ownCurrentPower(target);
  if (power === undefined) return undefined;
  const attacks = t.actions.filter(
    (candidate) =>
      candidate.type === "attack" && candidate.attackerInstanceId === target,
  );
  if (attacks.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(
    ...attacks.map((attack) =>
      attack.type === "attack"
        ? targetPower(t.observation, attack) - power
        : Number.POSITIVE_INFINITY,
    ),
  );
}

export function createDeadAttachmentModule(): PolicyModule {
  return heuristics("dead-attachment", [
    never(
      "This DON!! expires at end of turn and buys no battle: the Character it would go on cannot win an attack this turn, even with every DON!! still in the cost area.",
    )
      .when((t) => t.observation.phase === "main")
      .attachDon((action, t) => {
        const shortfall = attachmentShortfall(action, t);
        if (shortfall === undefined) return false;
        return shortfall > 1_000 * t.observation.self.activeDon;
      }),
  ]);
}
const FIRST_ATTACK_TURN = 3;

export function createPreCombatAttachmentModule(): PolicyModule {
  return heuristics("pre-combat-attachment", [
    never(
      "Neither player can battle before turn 3, and a given DON!! is +1000 only during your own turn: this buys nothing and leaves the DON!! under the card while the opponent attacks.",
    )
      .when((t) => t.observation.phase === "main" && t.turn < FIRST_ATTACK_TURN)
      .attachDon((action, t) => {
        if (action.targetInstanceId !== selfLeaderId(t.observation))
          return false;
        return !(
          t.canCompleteDonAbility(action.targetInstanceId) &&
          t.couldAttack(action.targetInstanceId)
        );
      }),
  ]);
}

const DEAD_OPENING_PLAYS: ReadonlySet<string> = new Set(
  [...(mechanicProgramsByClause().get("[On Play]") ?? [])].filter(
    (cardNumber) => {
      const program = getOnPlayMechanicProgram(cardNumber);
      if (program === undefined) return false;
      if (!programBuffsOwnPowerForTheTurn(program)) return false;
      return cards.get(cardNumber)?.power === 0;
    },
  ),
);

export function createDeadOpeningPlayModule(): PolicyModule {
  return heuristics("dead-opening-play", [
    never(
      "Neither player can battle before turn 3, so this card's [On Play] power boost expires unread -- and its 0-power body wins no battle afterwards. Held, it is still a Counter card and still that boost on a turn with a battle in it.",
    )
      .when((t) => t.observation.phase === "main" && t.turn < FIRST_ATTACK_TURN)
      .play((card) => DEAD_OPENING_PLAYS.has(card.cardNumber)),
  ]);
}

export function createDonThresholdModule(): PolicyModule {
  return heuristics("don-threshold", [donThresholdRule()]);
}

export function donThresholdRule(
  weight: number = WEIGHT.format,
  name?: string,
): Heuristic {
  const rule = prefer(
    "Attach DON!! where it crosses a Counter threshold rather than into one.",
  ).by(weight);
  return (name === undefined ? rule : rule.as(name))
    .when((t) => t.observation.phase === "main")
    .attachDon((action, t) => {
      if (t.canCompleteDonAbility(action.targetInstanceId)) return 4;
      if (!t.canAttack(action.targetInstanceId)) return false;
      const power = t.ownCurrentPower(action.targetInstanceId);
      if (power === undefined) return false;
      const gained =
        t.cardsToSurviveLeaderHit(power + 1_000) -
        t.cardsToSurviveLeaderHit(power);
      return gained > 0 ? gained : false;
    });
}

export function createAuraAttachmentModule(): PolicyModule {
  return heuristics("aura-attachment", [
    never(
      "Switch the Leader's board-wide aura on before spending the turn on a body: the turn can afford both.",
    )
      .by(WEIGHT.format)
      .when((t) => {
        const observation = t.observation;
        if (observation.phase !== "main") return false;
        if (observation.turnPlayer !== observation.viewer) return false;
        const leaderId = selfLeaderId(observation);
        if (!t.canCompleteDonAbility(leaderId)) return false;
        if (
          !t.facts(observation.self.leader.cardNumber)?.rules.buffsAllCharacters
        )
          return false;
        if (observation.self.board.length === 0) return false;
        const attaches = observation.legalActions.some(
          (action) =>
            action.type === "attach-don" &&
            action.targetInstanceId === leaderId,
        );
        if (!attaches) return false;
        // chooseGenericRules runs activate-main before attach-don (with no DON!! cost on the action), so vetoing plays triggers the activation.
        const activates = observation.legalActions.some(
          (action) => action.type === "activate-main",
        );
        if (activates) return false;
        const affordable = t.affordablePlays
          .map((action) => t.playedCard(action)?.cost ?? 0)
          .sort((left, right) => right - left);
        const dearest = affordable[0] ?? 0;
        return observation.self.activeDon - 1 >= dearest;
      })
      .play(() => true),
  ]);
}

function restedDonGiftTarget(
  action: LegalAction,
  t: Tactics,
):
  | {
      instanceId: string;
      power: number;
      gift: number;
      canStillSwing: boolean;
      giftIsWholeAction: boolean;
    }
  | undefined {
  const gifted =
    action.type === "resolve-effect" && action.donGift
      ? (() => {
          const option = optionCard(action);
          if (!option || option.owner !== "self") return undefined;
          return {
            instanceId: option.card.instanceId,
            power: option.currentPower ?? option.card.power ?? 0,
            gift: action.donGift.count * 1_000,
            giftIsWholeAction: true,
          };
        })()
      : action.type === "activate-main" &&
          action.donGift &&
          action.targetInstanceId !== undefined
        ? {
            instanceId: action.targetInstanceId,
            power:
              t.observation.self.board.find(
                (card) => card.instanceId === action.targetInstanceId,
              )?.currentPower ?? 0,
            gift: action.donGift.count * 1_000,
            giftIsWholeAction: action.ramps === undefined,
          }
        : undefined;
  if (!gifted) return undefined;
  const { instanceId, power, gift, giftIsWholeAction } = gifted;
  if (instanceId === t.observation.activeBattle?.attackerInstanceId) {
    return { instanceId, power, gift, canStillSwing: true, giftIsWholeAction };
  }
  if (
    instanceId !== selfLeaderId(t.observation) &&
    !t.observation.self.board.some((card) => card.instanceId === instanceId)
  ) {
    return undefined;
  }
  return {
    instanceId,
    power,
    gift,
    canStillSwing: t.couldAttack(instanceId),
    giftIsWholeAction,
  };
}

// Use needsDonForAbility, not canCompleteDonAbility: gifts move rested DON!!, whereas canCompleteDonAbility checks the active DON!! pool.
function givenDonBuysNothing(t: Tactics): boolean {
  return [
    selfLeaderId(t.observation),
    ...t.observation.self.board.map((card) => card.instanceId),
  ].every(
    (instanceId) =>
      !t.couldAttack(instanceId) && !t.needsDonForAbility(instanceId),
  );
}

const CANNOT_SWING = 1;

const CAN_SWING = 10;

export function createDeadGiftActivationModule(): PolicyModule {
  return heuristics("dead-gift-activation", [
    never(
      "Do not pay for a rested DON!! nothing on this board can spend: the gift is all this activation buys, and no card can attack or switch on a [DON!! xN] ability this turn.",
    ).activate((action, t) => {
      if (!action.donGift) return false;
      if (action.targetInstanceId !== undefined) return false;
      if (action.ramps !== undefined) return false;
      if (action.donGift.priced !== true) return false;
      return givenDonBuysNothing(t);
    }),
  ]);
}

export function createRestedDonGiftModule(): PolicyModule {
  return heuristics("rested-don-gift", [
    never(
      "This DON!! expires at end of turn and the card it would go on cannot attack again, so the gift buys no power at all.",
    ).action((action, t) => {
      const target = restedDonGiftTarget(action, t);
      // giftIsWholeAction avoids vetoing OP15-058's ramp: on a non-empty board there is no untargeted variant to fall back to.
      return target?.giftIsWholeAction === true && !target.canStillSwing;
    }),

    preferAmong(
      "Give the rested DON!! where it still buys a swing: an attack it makes viable first, then the battle already declared.",
    )
      .by(WEIGHT.format)
      .action((action, t) => {
        const target = restedDonGiftTarget(action, t);
        if (!target) return false;
        // Return CANNOT_SWING instead of false: preferAmong leaves unscored candidates eligible, so generic fallback could pick them first.
        if (!target.canStillSwing) return CANNOT_SWING;
        const opponentLeaderPower = t.observation.opponent.leader.currentPower;
        const unlocksAnAttack =
          target.power < opponentLeaderPower &&
          target.power + target.gift >= opponentLeaderPower;
        const attacking =
          target.instanceId === t.observation.activeBattle?.attackerInstanceId;
        return (
          CAN_SWING +
          (unlocksAnAttack ? 100 : 0) +
          (attacking ? 10 : 0) +
          target.power / 1_000
        );
      }),
  ]);
}

export function createInertActivationModule(): PolicyModule {
  return heuristics("inert-activation", [
    never(
      "Every selection this activation makes would find nothing: the cost is paid and the card is spent for no effect.",
    ).activate((action) => action.selectsNothing === true),
  ]);
}

export function createDeadRampModule(): PolicyModule {
  return heuristics("dead-ramp", [
    never(
      "The DON!! deck is empty, so this clause adds no DON!! at all and accepting only pays its cost.",
    ).effect((action, t) => {
      if (action.ramps === undefined || action.cost === undefined) {
        return false;
      }
      // DON!! -N costs return DON!! to the deck before the effect resolves, refilling an empty deck; resting DON!! does not.
      return (
        t.observation.self.donDeckCount + (action.cost.returnsDon ?? 0) === 0
      );
    }),
  ]);
}

export function createCappedRampModule(): PolicyModule {
  return heuristics("capped-ramp", [
    never(
      "Next turn's DON!! draw empties the DON!! deck anyway, so this rested DON!! is already coming and accepting only pays its cost.",
    ).effect((action, t) => {
      if (action.ramps === undefined || action.cost === undefined) return false;
      if (action.ramps.active > 0 || action.ramps.rested === 0) return false;
      // DON!! -N costs return DON!! to the deck before the effect resolves, so the add draws from the refilled count.
      const donDeck =
        t.observation.self.donDeckCount + (action.cost.returnsDon ?? 0);
      return donDeck > 0 && donDeck <= DON_DRAWN_PER_TURN;
    }),
  ]);
}

export function createDeadRampTriggerModule(): PolicyModule {
  return heuristics("dead-ramp-trigger", [
    never(
      "The DON!! deck is empty, so this Trigger adds no DON!! at all and activating it trashes the card that declining keeps in hand.",
    ).trigger((action, t) => {
      if (action.optionId === "skip") return false;
      if (action.ramps === undefined) return false;
      return t.observation.self.donDeckCount === 0;
    }),
  ]);
}

const MAX_KO_REACH = 2;

function donToArmAKo(instanceId: string, t: Tactics): number | undefined {
  const power = t.ownCurrentPower(instanceId);
  if (power === undefined) return undefined;
  let best: number | undefined;
  for (const target of t.observation.opponent.board) {
    if (!isWorthRemoving(target, t)) continue;
    const shortfall = target.currentPower - power;
    if (shortfall <= 0) return undefined;
    const needed = Math.ceil(shortfall / DON_POWER);
    if (needed > MAX_KO_REACH || needed > t.don) continue;
    if (best === undefined || needed < best) best = needed;
  }
  return best;
}

export function createKoReachAttachmentModule(): PolicyModule {
  return heuristics("ko-reach-attachment", [
    prefer(
      "Attach the DON!! to the Character closest to K.O.ing a rested opposing body: a thousand that completes a K.O. beats a thousand on a Leader swing that already connects.",
    )
      .when((t) => t.observation.phase === "main")
      .attachDon((action, t) => {
        if (action.targetInstanceId === selfLeaderId(t.observation))
          return false;
        if (!t.couldAttack(action.targetInstanceId)) return false;
        const needed = donToArmAKo(action.targetInstanceId, t);
        if (needed === undefined) return false;
        return MAX_KO_REACH + 1 - needed;
      }),
  ]);
}
