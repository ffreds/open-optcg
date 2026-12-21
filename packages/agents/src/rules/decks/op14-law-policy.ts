import type { GameObservation } from "@one-piece-sim/protocol";
import { optionCard } from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const LAW_LEADER = "OP14-001";
const UROUGE = "OP14-002";
const CAVENDISH = "OP14-004";
const RUSH_LAW = "OP14-009";

type BoardCard = GameObservation["self"]["board"][number];

const LEADER_LINE = 5000;

const PAYOFF_LINE = 5000;

interface Swap {
  ready: string;
  idle: string;
  gain: number;
}

function bestSwap(board: readonly BoardCard[]): Swap | undefined {
  let best: Swap | undefined;
  for (const idle of board) {
    if (idle.couldAttack) continue;
    for (const ready of board) {
      if (ready.instanceId === idle.instanceId || ready.rested) continue;
      const borrowed = ready.currentPower - ready.power + idle.power;
      const rushes =
        ready.cardNumber === CAVENDISH &&
        ready.summoningSick === true &&
        borrowed >= PAYOFF_LINE;
      if (!ready.couldAttack && !rushes) continue;
      if (borrowed < LEADER_LINE) continue;
      let gain = rushes ? borrowed : idle.power - ready.power;
      if (
        ready.cardNumber === UROUGE &&
        ready.currentPower < PAYOFF_LINE &&
        borrowed >= PAYOFF_LINE
      ) {
        gain += PAYOFF_LINE;
      }
      if (gain > 0 && (!best || gain > best.gain)) {
        best = { ready: ready.instanceId, idle: idle.instanceId, gain };
      }
    }
  }
  return best;
}

const CHEAP_BODIES = new Set([
  "OP14-003",
  "OP14-005",
  "OP14-010",
  "OP14-013",
  "OP14-004",
  "OP14-011",
]);

export function createOp14LawMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op14-law-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => CHEAP_BODIES.has(card.cardNumber)),
    keepBecause:
      "Keep a Character of cost 2 or less: the Leader's swap needs two of your Characters on the board.",
    mulliganBecause:
      "Mulligan a hand with no Character of cost 2 or less: the Leader has nothing to swap for turns.",
  });
}

export function createOp14LawSwapModule(): PolicyModule {
  return heuristics("op14-law-swap", [
    never(
      "Hold the Leader's swap until a body that cannot attack can lend its power to one that can.",
    )
      .by(WEIGHT.deck)
      .as("swap-gate")
      .activate(
        (action, t) =>
          action.sourceCardNumber === LAW_LEADER &&
          bestSwap(t.observation.self.board) === undefined,
      ),
    prefer(
      "Swap the idle heavy hitter's base power onto the body that can still attack.",
    )
      .by(WEIGHT.deck)
      .as("swap-pair")
      .effect((action, t) => {
        if (action.sourceCardNumber !== LAW_LEADER) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self") return false;
        const swap = bestSwap(t.observation.self.board);
        if (!swap) return false;
        if (option.card.instanceId === swap.ready) return 2;
        if (option.card.instanceId === swap.idle) return 1;
        return false;
      }),
  ]);
}

export function createOp14LawGuardModule(): PolicyModule {
  return heuristics("op14-law-guard", [
    never("Do not trash two cards for Law's swap above one Life.")
      .by(WEIGHT.deck)
      .as("guard-life")
      .effect(
        (action, t) =>
          action.sourceCardNumber === RUSH_LAW &&
          action.option.kind === "confirm" &&
          action.option.choice === "apply" &&
          t.observation.self.lifeCount > 1,
      ),
    prefer("Lend the Leader the biggest base power on the board.")
      .by(WEIGHT.deck)
      .as("guard-target")
      .effect((action) => {
        if (action.sourceCardNumber !== RUSH_LAW) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "board") return false;
        return option.card.category === "character"
          ? 1 + (option.card.power ?? 0) / 1000
          : false;
      }),
  ]);
}
