import type { GameObservation } from "@one-piece-sim/protocol";
import { optionCard } from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const LEADER = "OP07-097";

const OPENERS = new Set(["OP07-111", "EB02-056", "OP07-114", "OP09-117"]);

export function createOp07VegapunkMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op07-vegapunk-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep Lilith, the Vegapunk body or a digging Event: each finds the next {Egghead} card for the Leader to play.",
    mulliganBecause:
      "Mulligan a hand with no Lilith, no Vegapunk body and no digging Event: the Leader plays one body and then has nothing to find the next.",
  });
}

const LEADER_TARGETS = new Set([
  "OP07-111",
  "OP07-100",
  "OP07-107",
  "EB02-056",
  "OP07-101",
  "OP07-105",
  "OP07-109",
  "OP07-098",
  "OP08-106",
  "OP08-112",
  "OP07-114",
  "OP07-115",
  "OP07-117",
]);

function bankValue(cardNumber: string): number {
  switch (cardNumber) {
    case "OP07-101":
    case "OP07-098":
    case "OP07-105":
      return 5;
    case "OP07-100":
    case "OP07-115":
      return 4;
    case "OP07-111":
      return 3;
    case "OP08-106":
    case "OP08-112":
    case "OP07-109":
    case "OP07-107":
    case "OP07-117":
      return 2;
    default:
      return 1;
  }
}

interface LeaderPlan {
  cardNumber: string;
  mode: "play" | "life";
}

// Called at both card pick and play/life choice; selected card stays in hand and action omits it, so both reads must agree.
function leaderPlan(observation: GameObservation): LeaderPlan | undefined {
  let best: { cardNumber: string; value: number } | undefined;
  for (const card of observation.self.hand) {
    if (!LEADER_TARGETS.has(card.cardNumber)) continue;
    const value = bankValue(card.cardNumber);
    if (!best || value > best.value)
      best = { cardNumber: card.cardNumber, value };
  }
  return best ? { cardNumber: best.cardNumber, mode: "life" } : undefined;
}

const leaderOffered = (observation: GameObservation): boolean =>
  observation.legalActions.some(
    (action) =>
      action.type === "activate-main" && action.sourceCardNumber === LEADER,
  );

export function createOp07VegapunkLeaderFirstModule(): PolicyModule {
  return heuristics("op07-vegapunk-leader-first", [
    never("Activate the Leader before hard-casting: the plays spend its DON!!.")
      .as("leader-first")
      .play((_card, t) => leaderOffered(t.observation)),
    prefer("The Leader's activation is the deck's engine.")
      .by(WEIGHT.deck)
      .as("leader-over-other-activations")
      .when((t) => leaderOffered(t.observation))
      .activate((action) => action.sourceCardNumber === LEADER),
  ]);
}

export function createOp07VegapunkLeaderPickModule(): PolicyModule {
  return heuristics("op07-vegapunk-leader-pick", [
    prefer("The Leader takes the card its plan names.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== LEADER) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        const plan = leaderPlan(t.observation);
        return option.card.cardNumber === plan?.cardNumber
          ? 10
          : bankValue(option.card.cardNumber);
      }),
  ]);
}

export function createOp07VegapunkLeaderModeModule(): PolicyModule {
  return heuristics("op07-vegapunk-leader-mode", [
    prefer("Bank the Leader's card face-up on Life.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== LEADER) return false;
        if (action.option.kind !== "mode") return false;
        const plan = leaderPlan(t.observation);
        if (!plan) return false;
        return action.option.mode === plan.mode ? 2 : -1;
      }),
  ]);
}

export function createOp07VegapunkStageModule(): PolicyModule {
  return heuristics("op07-vegapunk-stage", [
    prefer("Set active the rested body that defends best.")
      .by(WEIGHT.deck)
      .effect((action) => {
        if (action.sourceCardNumber !== "OP07-117") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "board") return false;
        if (!option.rested) return -1;
        const blocker = BLOCKERS.has(option.card.cardNumber) ? 100 : 0;
        return 1 + blocker + (option.currentPower ?? 0) / 1000;
      }),
  ]);
}

const BLOCKERS = new Set(["OP07-101", "EB02-056"]);

const SELF_PLAYING = new Set([
  "OP07-111",
  "OP07-100",
  "OP07-101",
  "OP07-105",
  "OP07-098",
]);

function hitTurnsOverABody(observation: GameObservation): boolean {
  const battle = observation.activeBattle;
  if (!battle?.targetInstanceId.endsWith("-leader")) return false;
  if (observation.self.lifeCount < 2) return false;
  const top = observation.self.life[0];
  return (
    top?.faceUp === true &&
    top.cardNumber !== undefined &&
    SELF_PLAYING.has(top.cardNumber)
  );
}

export function createOp07VegapunkTakeTheTriggerModule(): PolicyModule {
  return heuristics("op07-vegapunk-take-the-trigger", [
    never("Take the hit: the banked Life card it turns over plays a body.")
      .when((t) => hitTurnsOverABody(t.observation))
      .block(() => true),
  ]);
}

const SEARCHERS = new Set(["OP07-111", "OP07-114", "OP09-117", "EB02-056"]);

export function createOp07VegapunkSearchModule(): PolicyModule {
  return heuristics("op07-vegapunk-search", [
    prefer("Find the card worth most banked on Life.")
      .by(WEIGHT.deck)
      .effect((action) => {
        if (!SEARCHERS.has(action.sourceCardNumber)) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "deck") return false;
        return bankValue(option.card.cardNumber);
      }),
  ]);
}
