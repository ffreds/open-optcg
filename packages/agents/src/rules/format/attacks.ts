import {
  heuristics,
  mustAct,
  never,
  prefer,
  preferAmong,
  WEIGHT,
  type Heuristic,
} from "../heuristics.js";
import {
  chooseGenericRules,
  decision,
  opponentLeaderId,
  type AttackAction,
} from "../generic-policy.js";
import { ownAttackerLeaderDamage } from "../combat.js";
import type { PolicyContext, PolicyModule } from "../policy-module.js";
import { selfLeaderId, type Tactics } from "../tactics.js";
import type { GameObservation } from "@one-piece-sim/protocol";
import {
  getOnKoMechanicProgram,
  mechanicProgramEffects,
  mechanicProgramsByClause,
} from "@one-piece-sim/engine-core";
import { clauseParts } from "@one-piece-sim/cards";
import { blockStillAvailable, isWorthRemoving } from "./shared.js";

const CLAUSE_SWING_CARDS: ReadonlySet<string> = new Set(
  [...(mechanicProgramsByClause().get("[When Attacking]") ?? [])].filter(
    (cardNumber) =>
      clauseParts(cardNumber, "[When Attacking]")?.cost === undefined,
  ),
);

// Checks legal attach-don/activate-main actions, not just active DON!!, because some Leaders (e.g. ST31) boost power with rested DON!!.
export function createNoHopelessAttackModule(): PolicyModule {
  return heuristics("no-hopeless-attack", [
    never("This attack cannot win its battle, so it only rests the attacker.")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          !t.actions.some(
            (action) =>
              action.type === "attach-don" || action.type === "activate-main",
          ),
      )
      .attack((attack, t) => {
        if (attack.attackerInstanceId === selfLeaderId(t.observation)) {
          return false;
        }
        const attacker = t.observation.self.board.find(
          (card) => card.instanceId === attack.attackerInstanceId,
        );
        if (
          attacker &&
          t
            .facts(attacker.cardNumber)
            ?.rules.clauses.includes("[When Attacking]")
        ) {
          return false;
        }
        return !t.viableAttacks.some(
          (viable) => viable.actionId === attack.actionId,
        );
      }),
  ]);
}

function isRemovalAttack(attack: AttackAction, t: Tactics): boolean {
  const target = t.observation.opponent.board.find(
    (card) => card.instanceId === attack.targetInstanceId,
  );
  if (!target || !isWorthRemoving(target, t)) return false;
  return t.viableAttacks.some((viable) => viable.actionId === attack.actionId);
}

export function createThreatRemovalModule(): PolicyModule {
  return heuristics("threat-removal", [
    prefer(
      "Remove a rested opposing Blocker or engine before pressing the Leader.",
    )
      .when(
        (t) =>
          t.observation.phase === "main" &&
          // lethalInRange is false at 0 Life (requires > 0), so check opponentLife > 0 explicitly
          !t.lethalInRange &&
          t.opponentLife > 0 &&
          t.observation.opponent.board.some((card) => isWorthRemoving(card, t)),
      )
      .attack((attack, t) => {
        if (!isRemovalAttack(attack, t)) return false;
        if (
          ownAttackerLeaderDamage(t.observation, attack.attackerInstanceId) < 2
        )
          return true;
        const pressesLeaderInstead = t.leaderAttacks.some(
          (other) => other.attackerInstanceId === attack.attackerInstanceId,
        );
        if (!pressesLeaderInstead) return true;
        const substitute = t.viableAttacks.some(
          (other) =>
            other.attackerInstanceId !== attack.attackerInstanceId &&
            ownAttackerLeaderDamage(t.observation, other.attackerInstanceId) <
              2 &&
            isRemovalAttack(other, t),
        );
        return !substitute;
      }),
  ]);
}

const SELF_REPLACING_KO_CARDS: ReadonlySet<string> = new Set(
  [...(mechanicProgramsByClause().get("[On K.O.]") ?? [])].filter(
    (cardNumber) => {
      const program = getOnKoMechanicProgram(cardNumber, "battle");
      return (
        program !== undefined &&
        mechanicProgramEffects(program, "play").some(
          (play) =>
            play.rested !== true &&
            (play.player === undefined || play.player === "self"),
        )
      );
    },
  ),
);

function koReplacesItself(
  card: GameObservation["opponent"]["board"][number],
): boolean {
  if (card.negated === true) return false;
  return SELF_REPLACING_KO_CARDS.has(card.cardNumber);
}

export function createKoPayoffTargetModule(): PolicyModule {
  return heuristics("ko-payoff-target", [
    never(
      "K.O.ing this body only replaces it, and this attacker can hit the Leader instead.",
    )
      .when(
        (t) =>
          t.observation.phase === "main" &&
          !t.lethalInRange &&
          t.opponentLife > 0,
      )
      .attack((attack, t) => {
        const target = t.observation.opponent.board.find(
          (card) => card.instanceId === attack.targetInstanceId,
        );
        if (!target || !koReplacesItself(target)) return false;
        if (
          !t.viableAttacks.some((viable) => viable.actionId === attack.actionId)
        ) {
          return false;
        }
        return t.leaderAttacks.some(
          (other) => other.attackerInstanceId === attack.attackerInstanceId,
        );
      }),
  ]);
}

// blockStillAvailable evaluates next turn, conservatively counting blockers rest-locked this turn only as absorbers
function lifeTheRemainingSwingsTake(t: Tactics): number {
  const damages = t.leaderAttacks
    .map((attack) =>
      ownAttackerLeaderDamage(t.observation, attack.attackerInstanceId),
    )
    .sort((left, right) => right - left);
  const absorbed = t.observation.opponent.board.filter((card) =>
    blockStillAvailable(card, t.observation.turn),
  ).length;
  return damages.slice(absorbed).reduce((total, damage) => total + damage, 0);
}

const PRESS_MARGIN = 1;

export function createPressThroughBlockersModule(): PolicyModule {
  return heuristics("press-through-blockers", [
    never(
      "Every remaining swing at the Leader empties their Life this turn, so a K.O. on a Character gives up the press.",
    )
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.opponentLife > 0 &&
          lifeTheRemainingSwingsTake(t) >= t.opponentLife + PRESS_MARGIN,
      )
      .attack((attack, t) => {
        if (attack.targetInstanceId === opponentLeaderId(t.observation)) {
          return false;
        }
        return t.leaderAttacks.some(
          (other) => other.attackerInstanceId === attack.attackerInstanceId,
        );
      }),
  ]);
}

const ATTACK_ORDER_EXCLUDED_LEADERS: ReadonlySet<string> = new Set([
  "OP12-020",
]);

export function createAttackOrderModule(): PolicyModule {
  const module = heuristics("attack-order", [
    preferAmong(
      "Lead with the smallest attack that still connects, so the defender's Counter cards are spent before the large one arrives.",
    )
      .by(WEIGHT.format)
      .when((t) => t.observation.phase === "main")
      .attack((action, t) => {
        if (action.targetInstanceId !== opponentLeaderId(t.observation)) {
          return false;
        }
        if (
          !t.viableAttacks.some((viable) => viable.actionId === action.actionId)
        ) {
          return false;
        }
        if (action.attackPower === undefined) return false;
        return -action.attackPower / 1_000;
      }),
  ]);
  return {
    ...module,
    applies: (context) =>
      !ATTACK_ORDER_EXCLUDED_LEADERS.has(context.selfLeader) &&
      (module.applies?.(context) ?? true),
  };
}

function clauseSwings(context: PolicyContext): AttackAction[] {
  const observation = context.observation;
  const opponentLeader = opponentLeaderId(observation);
  return context.actions.filter((action): action is AttackAction => {
    if (action.type !== "attack") return false;
    if (action.targetInstanceId !== opponentLeader) return false;
    const body = observation.self.board.find(
      (card) => card.instanceId === action.attackerInstanceId,
    );
    return (
      body !== undefined &&
      !body.blocker &&
      CLAUSE_SWING_CARDS.has(body.cardNumber)
    );
  });
}

export function createClauseSwingModule(): PolicyModule {
  return {
    id: "clause-swing",
    decide(context) {
      if (context.observation.phase !== "main") return undefined;
      const swings = clauseSwings(context);
      if (swings.length === 0) return undefined;
      if (chooseGenericRules(context.observation).action.type !== "pass") {
        return undefined;
      }
      const smallest = [...swings].sort(
        (left, right) => (left.attackPower ?? 0) - (right.attackPower ?? 0),
      )[0]!;
      return decision(
        smallest,
        "Declare the attack for its [When Attacking] clause rather than end the turn: the clause resolves on declaration, so it is collected whether or not the battle can be won.",
      );
    },
  };
}

export const LETHAL_CLOSE_RULES: readonly Heuristic[] = [
  mustAct(
    "The opponent holds no Life and an attack on their Leader is still reachable this turn.",
  )
    .as("do-not-pass")
    .when(closingKillIsReachable)
    .insteadOfPass(closingKillIsReachable),
];

export function createLethalCloseModule(): PolicyModule {
  return heuristics("lethal-close", LETHAL_CLOSE_RULES);
}

function closingAttacks(t: Tactics): AttackAction[] {
  if (t.observation.phase !== "main" || t.opponentLife !== 0) return [];
  const leaderId = opponentLeaderId(t.observation);
  return t.actions.filter(
    (action): action is AttackAction =>
      action.type === "attack" && action.targetInstanceId === leaderId,
  );
}

function closingDon(attack: AttackAction): number {
  return attack.donToWinBattle ?? 0;
}

function closingKillIsReachable(t: Tactics): boolean {
  const needs = closingAttacks(t)
    .map((attack) => closingDon(attack))
    .sort((left, right) => left - right);
  let budget = t.don;
  let hits = 0;
  for (const need of needs) {
    if (need > budget) break;
    budget -= need;
    hits += 1;
  }
  return hits > t.opponentBlockers;
}
