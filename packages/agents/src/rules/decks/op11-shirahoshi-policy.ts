import type { GameObservation } from "@one-piece-sim/protocol";
import { optionCard } from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const LEADER = "OP11-022";
const OTOHIME = "OP11-100";
const ZEUS = "OP11-106";

const LEADER_PLAYABLE = new Set([
  "OP11-028",
  "OP11-036",
  "OP11-103",
  "OP11-107",
  "OP11-026",
  "OP11-112",
]);

const donOnField = (observation: GameObservation): number =>
  observation.self.activeDon +
  observation.self.restedDon +
  observation.self.leader.attachedDon +
  observation.self.board.reduce((sum, card) => sum + card.attachedDon, 0);

const topLifeFaceUp = (observation: GameObservation): boolean =>
  observation.self.life[0]?.faceUp === true;

// Engine sets selectsNothing on activate-main when no card can land, including when top Life is already face-up.
function leaderLineOpen(observation: GameObservation): boolean {
  const offer = observation.legalActions.find(
    (action) =>
      action.type === "activate-main" && action.sourceCardNumber === LEADER,
  );
  if (!offer || (offer.type === "activate-main" && offer.selectsNothing)) {
    return false;
  }
  if (topLifeFaceUp(observation)) return false;
  const ceiling = donOnField(observation);
  return observation.self.hand.some(
    (card) => LEADER_PLAYABLE.has(card.cardNumber) && card.cost <= ceiling,
  );
}

export function createOp11ShirahoshiLeaderModule(): PolicyModule {
  return heuristics("op11-shirahoshi-leader", [
    never(
      "Activate the Leader before hard-casting: it plays a body for one DON!!.",
    )
      .as("leader-first")
      .play((_card, t) => leaderLineOpen(t.observation)),
    prefer("The Leader's activation is the deck's engine.")
      .by(WEIGHT.deck)
      .as("leader-over-other-activations")
      .when((t) => leaderLineOpen(t.observation))
      .activate((action) => action.sourceCardNumber === LEADER),
  ]);
}

export function createOp11ShirahoshiLeaderPickModule(): PolicyModule {
  return heuristics("op11-shirahoshi-leader-pick", [
    prefer("Play the largest body the Leader can reach.")
      .by(WEIGHT.deck)
      .effect((action) => {
        if (action.sourceCardNumber !== LEADER) return false;
        if (action.destination !== undefined) return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        return 1 + (option.card.cost ?? 0);
      }),
  ]);
}

export function createOp11ShirahoshiOtohimeModule(): PolicyModule {
  return heuristics("op11-shirahoshi-otohime", [
    never("Hold Otohime until the Leader has turned a Life card face-up.").play(
      (card, t) => card.cardNumber === OTOHIME && !topLifeFaceUp(t.observation),
    ),
  ]);
}

export function createOp11ShirahoshiZeusModule(): PolicyModule {
  return heuristics("op11-shirahoshi-zeus", [
    never("Do not pay a Life card to Zeus with nothing to K.O.").effect(
      (action, t) =>
        action.sourceCardNumber === ZEUS &&
        action.optionId === "apply" &&
        !t.observation.opponent.board.some((card) => card.currentCost <= 5),
    ),
  ]);
}

const OPENERS = new Set(["OP11-030", "OP11-036"]);

export function createOp11ShirahoshiMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op11-shirahoshi-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep OP11-030 Shirahoshi or Spotted Neptunian: each finds the {Neptunian} the Leader plays.",
    mulliganBecause:
      "Mulligan a hand with no Shirahoshi and no Spotted Neptunian: the Leader has nothing to dig for its play.",
  });
}

export function createOp11ShirahoshiLeaderDonModule(): PolicyModule {
  return heuristics("op11-shirahoshi-leader-don", [
    never("Do not give DON!! to a Leader that cannot attack.").attachDon(
      (action, t) =>
        !t.observation.self.board.some(
          (card) => card.instanceId === action.targetInstanceId,
        ),
    ),
  ]);
}
