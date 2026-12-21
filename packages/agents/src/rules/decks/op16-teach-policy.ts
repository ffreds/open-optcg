import type { LegalAction } from "@one-piece-sim/protocol";
import { avoid, heuristics, prefer, WEIGHT } from "../heuristics.js";
import type { PolicyModule } from "../policy-module.js";
import type { HandCard, Tactics } from "../tactics.js";

const PAYOFF_ON_KO = new Set(["OP16-103", "OP16-106", "OP16-109", "OP16-110"]);

const SEARCHERS = new Set(["OP09-096", "OP09-099"]);

const triggerCards = (t: Tactics): readonly HandCard[] =>
  t.hand.filter((card) => card.facts.hasTrigger);

const PLAN_CARDS = new Set(["OP16-116", "OP09-093", "OP16-119", "EB04-059"]);

const keepValue = (card: {
  cardNumber: string;
  counter: number | null;
  cost: number | null;
}): number =>
  (PLAN_CARDS.has(card.cardNumber) ? 20 : 0) +
  (card.counter ?? 0) / 1000 +
  (card.cost ?? 0) / 10;

const HAND_COST_SOURCES = new Set(["OP16-080", "OP09-099", "OP16-108"]);

function scoreHandCost(action: LegalAction): number | undefined {
  if (
    action.type !== "resolve-effect" ||
    !HAND_COST_SOURCES.has(action.sourceCardNumber) ||
    action.option.kind !== "card" ||
    action.option.owner !== "self" ||
    action.option.zone !== "hand"
  ) {
    return undefined;
  }
  return 30 - keepValue(action.option.card);
}

const REDIRECT_PAYS_FOR_ITSELF = 8;
const REDIRECT_WORTH_A_CARD = 4;

interface RedirectTarget {
  instanceId: string;
  cardNumber: string;
  currentPower: number;
  isLeader: boolean;
}

function targetValue(
  target: RedirectTarget,
  battle: NonNullable<Tactics["observation"]["activeBattle"]>,
  selfLife: number,
): number {
  const dies = battle.attackPower >= target.currentPower;
  if (target.isLeader) return selfLife >= 2 ? REDIRECT_WORTH_A_CARD : 1;
  if (PAYOFF_ON_KO.has(target.cardNumber))
    return dies ? REDIRECT_PAYS_FOR_ITSELF : 3;
  return dies ? 0 : 5;
}

function redirectCandidates(t: Tactics): RedirectTarget[] {
  return [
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
}

function scoreRedirect(action: LegalAction, t: Tactics): number | undefined {
  if (
    action.type !== "resolve-effect" ||
    action.sourceCardNumber !== "OP16-080"
  ) {
    return undefined;
  }
  const battle = t.observation.activeBattle;
  if (!battle) return undefined;

  if (action.option.kind === "skip" || action.option.kind === "confirm") {
    const paying = action.option.kind === "confirm";
    const connects = battle.attackPower >= battle.targetPower;
    const candidates = redirectCandidates(t);
    const current = candidates.find(
      (target) => target.instanceId === battle.targetInstanceId,
    );
    const staying = current ? targetValue(current, battle, t.selfLife) : 0;
    const best = candidates
      .filter((target) => target.instanceId !== battle.targetInstanceId)
      .reduce(
        (top, target) => Math.max(top, targetValue(target, battle, t.selfLife)),
        0,
      );
    const affordable =
      best >= REDIRECT_PAYS_FOR_ITSELF ||
      triggerCards(t).length >= 2 ||
      t.facingLethal;
    const worthIt =
      connects && affordable && best >= REDIRECT_WORTH_A_CARD && best > staying;
    return paying === worthIt ? 1 : 0;
  }

  if (action.option.kind !== "card") return undefined;
  const { card, zone } = action.option;

  if (zone === "hand") return undefined;

  return targetValue(
    {
      instanceId: card.instanceId,
      cardNumber: card.cardNumber,
      currentPower: action.option.currentPower ?? 0,
      isLeader: zone === "leader",
    },
    battle,
    t.selfLife,
  );
}

export function createOp16TeachRulesPolicy(): PolicyModule {
  return heuristics("op16-teach", [
    prefer(
      "Redirect only attacks that connect, and land them on a body whose [On K.O.] pays for itself.",
    )
      .as("redirect")
      .by(WEIGHT.deck)
      .action((action, t) => scoreRedirect(action, t) ?? false),

    prefer("Pay a hand cost with the least valuable card, never a plan card.")
      .as("hand-cost")
      .by(WEIGHT.deck)
      .action((action) => scoreHandCost(action) ?? false),

    avoid("Hold a Trigger card back rather than spend the redirect reserve.")
      .as("trigger-reserve")
      .when((t) => triggerCards(t).length <= 2 && !t.lethalInRange)
      .by(30)
      .play((card) => card.facts.hasTrigger),

    prefer("Build the redirect targets before the big bodies.")
      .as("early-payoff-bodies")
      .when((t) => t.turn <= 5)
      .by(35)
      .play((card) => PAYOFF_ON_KO.has(card.cardNumber)),

    prefer(
      "Land Fullalead early: it is the only repeatable search in the deck.",
    )
      .as("stage-first")
      .when((t) => t.turn <= 6)
      .by(40)
      .play((card) => card.cardNumber === "OP09-099"),

    prefer("Spend a spare DON!! on the cheap search rather than hold it.")
      .as("cheap-search")
      .when((t) => t.hand.length <= 6)
      .by(12)
      .play((card) => SEARCHERS.has(card.cardNumber)),

    avoid("Do not cast Black Rope Dragon Twister from an equal or wider board.")
      .as("twister-gate")
      .when(
        (t) =>
          t.observation.self.board.length >=
          t.observation.opponent.board.length,
      )
      .by(60)
      .play((card) => card.cardNumber === "EB04-059"),

    avoid("Hold Zehahahahaha! until 10 DON!! and a Teach in hand make it free.")
      .as("zehaha-gate")
      .when(
        (t) =>
          t.donOnField < 10 ||
          !t.hand.some((card) => card.facts.name === "Marshall.D.Teach"),
      )
      .by(60)
      .play((card) => card.cardNumber === "OP16-116"),

    prefer("Activate the 10-cost Teach on the turn it lands, always.")
      .as("teach-activation")
      .by(WEIGHT.deck)
      .activate((action) => action.sourceCardNumber === "OP09-093"),

    prefer("Stack Life while it is the binding constraint.")
      .as("life-stack")
      .when((t) => t.selfLife <= 2)
      .by(30)
      .play((card) => ["OP16-108", "OP16-119"].includes(card.cardNumber)),

    prefer("Play Burgess once the trash has made him a wall.")
      .as("burgess-timing")
      .when((t) => t.trash.length >= 8)
      .by(20)
      .play((card) => card.cardNumber === "OP09-086"),

    prefer("Develop the largest body the DON!! can pay for.")
      .as("develop-biggest")
      .play((card) => card.facts.power / 1000),
  ]);
}
