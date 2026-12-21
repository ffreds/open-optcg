import type { GameObservation } from "@one-piece-sim/protocol";
import {
  isOwnChoice,
  optionCard,
  type EffectAction,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const VIVI_LEADER = "EB03-001";
const NAMI = "EB03-006";
const HINA = "EB03-025";
const MARGUERITE = "EB03-027";
const BLOCKER_VIVI = "EB03-024";
const DIGGER_VIVI = "OP13-012";

type BoardCard = GameObservation["self"]["board"][number];

function wantsRush(card: BoardCard): boolean {
  return card.summoningSick === true;
}

const ATTACKS_OPEN = (turn: number) => turn > 2;

const EARLY_PLAYS = new Set([DIGGER_VIVI, "OP13-007", "OP10-011"]);

const BIG_BODIES = new Set([
  NAMI,
  BLOCKER_VIVI,
  HINA,
  "OP13-011",
  "OP13-054",
  "EB03-026",
  MARGUERITE,
  "OP09-009",
  "OP06-007",
]);

export function createEb03ViviMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "eb03-vivi-mulligan",
    keep: (observation) => {
      const hand = observation.self.hand;
      return (
        hand.some((card) => EARLY_PLAYS.has(card.cardNumber)) &&
        hand.some((card) => BIG_BODIES.has(card.cardNumber))
      );
    },
    keepBecause:
      "Keep an early play and a 5-cost or bigger body: the Leader's [Rush] needs a fresh body with an [On Play] to hand it to.",
    mulliganBecause:
      "Mulligan a hand missing an early play or a 5-cost body: the Leader has nothing to give [Rush] to.",
  });
}

export function createEb03ViviLeaderModule(): PolicyModule {
  return heuristics("eb03-vivi-leader", [
    never(
      "Keep the Leader's attack until a Character played this turn is there to take [Rush].",
    )
      .by(WEIGHT.deck)
      .as("rush-gate")
      .activate((action, t) => {
        if (action.sourceCardNumber !== VIVI_LEADER) return false;
        if (!ATTACKS_OPEN(t.observation.turn)) return true;
        return !t.observation.self.board.some(wantsRush);
      }),
    never("Do not give DON!! to a Leader that has rested for its ability.")
      .by(WEIGHT.deck)
      .as("rested-leader-don")
      .attachDon(
        (action, t) =>
          action.targetInstanceId.endsWith("-leader") &&
          t.observation.self.leader.rested,
      ),
    prefer("Give [Rush] to the largest Character played this turn.")
      .by(WEIGHT.deck)
      .as("rush-target")
      .effect((action, t) => {
        if (!isOwnChoice(action, VIVI_LEADER)) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "board") return false;
        const card = t.observation.self.board.find(
          (candidate) => candidate.instanceId === option.card.instanceId,
        );
        if (!card || !wantsRush(card)) return false;
        return card.currentPower / 1000;
      }),
    prefer(
      "Shrink the rested Character the biggest attacker can then beat, else a [Blocker].",
    )
      .by(WEIGHT.deck)
      .as("shrink-target")
      .effect((action, t) => {
        if (!isOwnChoice(action, VIVI_LEADER)) return false;
        const option = optionCard(action);
        if (option?.owner !== "opponent" || option.zone !== "board") {
          return false;
        }
        const target = t.observation.opponent.board.find(
          (candidate) => candidate.instanceId === option.card.instanceId,
        );
        if (!target) return false;
        const reach = Math.max(
          0,
          ...t.observation.self.board
            .filter((card) => card.couldAttack || wantsRush(card))
            .map((card) => card.currentPower),
        );
        const shrunk = target.currentPower - 2000;
        if (target.rested && shrunk <= reach) {
          return 20 + target.currentCost;
        }
        if (target.blocker && !target.rested) return 10 + target.currentCost;
        return 1 + target.currentCost / 10;
      }),
  ]);
}

export function createEb03ViviBounceModule(): PolicyModule {
  const bounces = (action: EffectAction) =>
    isOwnChoice(action, MARGUERITE) || isOwnChoice(action, HINA);
  return heuristics("eb03-vivi-bounce", [
    never("Do not return your own Character to hand.")
      .by(WEIGHT.deck)
      .as("own-bounce")
      .effect((action) => {
        if (!bounces(action)) return false;
        const option = optionCard(action);
        return option?.owner === "self" && option.zone === "board";
      }),
    prefer("Return the opposing Character that cost the most to play.")
      .by(WEIGHT.deck)
      .as("bounce-target")
      .effect((action) => {
        if (!bounces(action)) return false;
        const option = optionCard(action);
        if (option?.owner !== "opponent" || option.zone !== "board") {
          return false;
        }
        return 1 + (option.card.cost ?? 0);
      }),
    never("Do not trash a card for Hina with no 6000 Character to return.")
      .by(WEIGHT.deck)
      .as("hina-cost")
      .effect((action, t) => {
        if (action.sourceCardNumber !== HINA) return false;
        if (action.option.kind !== "confirm") return false;
        if (action.option.choice !== "apply") return false;
        return !t.observation.opponent.board.some(
          (card) => card.power === 6000,
        );
      }),
  ]);
}

const ALABASTA_VALUE: ReadonlyMap<string, number> = new Map([
  [NAMI, 4],
  [BLOCKER_VIVI, 3],
  ["OP10-011", 2],
  ["OP13-011", 1],
]);

export function createEb03ViviSearchModule(): PolicyModule {
  return heuristics("eb03-vivi-search", [
    prefer("Dig Nami first, then the [Blocker] Vivi, Chopper, and Cobra.")
      .by(WEIGHT.deck)
      .as("dig-order")
      .effect((action) => {
        if (!isOwnChoice(action, DIGGER_VIVI)) return false;
        const option = optionCard(action);
        if (!option) return false;
        return ALABASTA_VALUE.get(option.card.cardNumber) ?? false;
      }),
    prefer(
      "Play the biggest body EB03-024 Vivi reaches: Nami, then Cobra or Chopper.",
    )
      .by(WEIGHT.deck)
      .as("free-play")
      .effect((action) => {
        if (!isOwnChoice(action, BLOCKER_VIVI)) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        return 1 + (option.card.power ?? 0) / 1000;
      }),
  ]);
}

export const EB03_VIVI_DISCARD_ORDER: readonly (readonly string[])[] = [
  ["OP13-012"],
  ["OP13-007"],
  ["EB03-011"],
  ["OP10-011", "OP13-054"],
  ["EB03-024", "EB03-025", "OP13-011"],
  ["EB03-027", "OP09-009"],
  ["EB03-006", "EB03-026"],
  ["OP06-007"],
];
