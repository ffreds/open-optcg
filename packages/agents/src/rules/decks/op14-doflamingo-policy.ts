import type { LegalAction } from "@one-piece-sim/protocol";
import { heuristics, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";

const OPENERS = new Set(["OP14-067", "OP10-065", "OP10-078"]);

const DON_BODIES = new Set(["OP14-063", "OP14-072", "OP14-074", "OP14-071"]);

export function createOp14DoflamingoMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op14-doflamingo-mulligan",
    keep: (observation) => {
      const hand = observation.self.hand;
      return (
        hand.some((card) => OPENERS.has(card.cardNumber)) &&
        hand.some((card) => DON_BODIES.has(card.cardNumber))
      );
    },
    keepBecause:
      "Keep a 1-cost digger and a body that adds DON!!: the Leader spends a DON!! on every redirect, and the curve has to give it back.",
    mulliganBecause:
      "Mulligan a hand missing a 1-cost digger or a body that adds DON!!: the Leader's redirect runs the DON!! count down with nothing to refill it.",
  });
}

const LEADER = "OP14-060";

const PAYOFF_ON_KO = new Set(["OP14-067", "OP14-074", "OP14-072", "OP14-063"]);

const SURVIVES = 5;
const PAYOFF_DIES = 4;

interface RedirectTarget {
  cardNumber: string;
  currentPower: number;
  isLeader: boolean;
}

function targetValue(
  target: RedirectTarget,
  attackPower: number,
  selfLife: number,
): number {
  if (target.isLeader) {
    if (attackPower < target.currentPower) return SURVIVES;
    return selfLife >= 2 ? 2 : selfLife === 1 ? 0 : -10;
  }
  if (attackPower < target.currentPower) return SURVIVES;
  return PAYOFF_ON_KO.has(target.cardNumber) ? PAYOFF_DIES : 0;
}

function scoreRedirect(action: LegalAction, t: Tactics): number | undefined {
  if (action.type !== "resolve-effect" || action.sourceCardNumber !== LEADER) {
    return undefined;
  }
  const battle = t.observation.activeBattle;
  if (!battle) return undefined;

  if (action.option.kind === "skip" || action.option.kind === "confirm") {
    const paying = action.option.kind === "confirm";
    const candidates: (RedirectTarget & { instanceId: string })[] = [
      {
        instanceId: `${t.observation.viewer}-leader`,
        cardNumber: t.observation.self.leader.cardNumber,
        currentPower: t.observation.self.leader.currentPower,
        isLeader: true,
      },
      ...t.observation.self.board.map((card) => ({
        instanceId: card.instanceId,
        cardNumber: card.cardNumber,
        currentPower: card.currentPower,
        isLeader: false,
      })),
    ];
    const current = candidates.find(
      (target) => target.instanceId === battle.targetInstanceId,
    );
    const staying = current
      ? targetValue(current, battle.attackPower, t.selfLife)
      : 0;
    const best = candidates
      .filter((target) => target.instanceId !== battle.targetInstanceId)
      .reduce(
        (top, target) =>
          Math.max(top, targetValue(target, battle.attackPower, t.selfLife)),
        -Infinity,
      );
    const connects = battle.attackPower >= battle.targetPower;
    const worthIt =
      connects && best > staying && (best >= PAYOFF_DIES || staying < 0);
    return paying === worthIt ? 1 : 0;
  }

  if (action.option.kind !== "card") return undefined;
  const { card, zone } = action.option;
  return (
    10 +
    targetValue(
      {
        cardNumber: card.cardNumber,
        currentPower: action.option.currentPower ?? 0,
        isLeader: zone === "leader",
      },
      battle.attackPower,
      t.selfLife,
    )
  );
}

export function createOp14DoflamingoRedirectModule(): PolicyModule {
  return heuristics("op14-doflamingo-redirect", [
    prefer(
      "Redirect only attacks that connect, onto a body the attack cannot beat or one whose [On K.O.] pays the DON!! back.",
    )
      .by(WEIGHT.deck)
      .action((action, t) => scoreRedirect(action, t) ?? false),
  ]);
}

export const OP14_DOFLAMINGO_TRASH_ORDER: readonly (readonly string[])[] = [
  ["OP10-078", "OP10-065"],
  ["OP14-067"],
  ["OP14-061"],
  ["OP14-063", "OP14-072"],
  ["OP14-071", "OP14-068", "OP14-073"],
  ["OP14-074"],
  ["OP14-076"],
  ["OP10-071"],
  ["OP14-069"],
];

const FINISHER = "OP14-069";

function finisherMode(action: LegalAction, t: Tactics): number | undefined {
  if (
    action.type !== "resolve-effect" ||
    action.sourceCardNumber !== FINISHER ||
    action.option.kind !== "mode"
  ) {
    return undefined;
  }
  const board = t.observation.opponent.board;
  const lockable = board.filter((card) => card.currentCost <= 7).length;
  const koable = board.filter((card) => card.currentCost <= 8).length;
  const lock = lockable >= 3 || (koable === 0 && lockable > 0);
  return (action.option.mode === "lock") === lock ? 1 : 0;
}

export function createOp14DoflamingoFinisherModule(): PolicyModule {
  return heuristics("op14-doflamingo-finisher", [
    prefer(
      "Lock three attackers with OP14-069 rather than K.O. one; K.O. otherwise.",
    )
      .by(WEIGHT.deck)
      .action((action, t) => finisherMode(action, t) ?? false),
  ]);
}
