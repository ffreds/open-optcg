import type { GameObservation } from "@one-piece-sim/protocol";
import { heuristics, never, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const ONE_DROPS = new Set(["OP14-042", "OP14-050", "OP14-051"]);

const CURVE_BODIES = new Set(["OP14-043", "OP14-045", "OP14-047", "OP14-056"]);

export function createOp14JinbeMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op14-jinbe-mulligan",
    keep: (observation) => {
      const hand = observation.self.hand;
      return (
        hand.some((card) => ONE_DROPS.has(card.cardNumber)) &&
        hand.some((card) => CURVE_BODIES.has(card.cardNumber))
      );
    },
    keepBecause:
      "Keep a 1-cost Fish-Man and a 3- or 4-cost body: the Leader's gift needs a cheap attacker on the board from the second turn.",
    mulliganBecause:
      "Mulligan a hand missing a 1-cost Fish-Man or a 3- or 4-cost body: the Leader has nothing to give its DON!! to.",
  });
}

const JINBE_LEADER = "OP14-040";
const KUROOBI = "OP14-045";
const BIG_JINBE = "OP14-049";
const WADATSUMI = "OP14-056";

const NOT_FISH_MAN = new Set(["OP14-046"]);

const GIFT_MARGIN = 2000;

type BoardCard = GameObservation["self"]["board"][number];

// couldAttack reflects state before this activation's discard, which itself enables Rush or attacks on Kuroobi, Jinbe, and Wadatsumi.
function swingsAfterDiscard(card: BoardCard): boolean {
  if (NOT_FISH_MAN.has(card.cardNumber)) return false;
  if (card.couldAttack) return true;
  if (card.rested) return false;
  if (card.cardNumber === KUROOBI || card.cardNumber === BIG_JINBE) {
    return card.summoningSick === true;
  }
  return card.cardNumber === WADATSUMI && card.summoningSick !== true;
}

export const OP14_JINBE_PITCH_ORDER: readonly (readonly string[])[] = [
  ["OP14-057"],
  ["OP14-050", "OP14-051"],
  ["OP14-042"],
  [KUROOBI],
  ["OP14-043", "OP14-047"],
  ["OP14-055"],
  [WADATSUMI],
  ["OP14-046"],
  ["OP14-058"],
  ["OP14-054"],
  [BIG_JINBE],
];

const HAND_FLOOR = 5;

const KEEPERS = new Set(["OP14-058", "OP14-054", BIG_JINBE]);

function handHoldsOnlyKeepers(hand: GameObservation["self"]["hand"]): boolean {
  return hand.every((card) => KEEPERS.has(card.cardNumber));
}

export function createOp14JinbeLeaderModule(): PolicyModule {
  return heuristics("op14-jinbe-leader", [
    never(
      "Trash a card for the Leader's gift only with a rested DON!! to give and a Fish-Man that can still attack and is not yet past the opposing Leader.",
    )
      .by(WEIGHT.deck)
      .as("gift-gate")
      .activate((action, t) => {
        if (action.sourceCardNumber !== JINBE_LEADER) return false;
        const self = t.observation.self;
        if (t.observation.turn <= 2 || self.restedDon === 0) return true;
        const target = t.observation.opponent.leader.currentPower;
        const ceiling =
          handHoldsOnlyKeepers(self.hand) || self.hand.length <= HAND_FLOOR
            ? target
            : target + GIFT_MARGIN;
        const leaderWants =
          self.leader.couldAttack && self.leader.currentPower < ceiling;
        const bodyWants = self.board.some(
          (card) => swingsAfterDiscard(card) && card.currentPower < ceiling,
        );
        return !leaderWants && !bodyWants;
      }),
  ]);
}

const BOUNCERS = new Set([BIG_JINBE, "OP14-058"]);

export function createOp14JinbeBounceModule(): PolicyModule {
  return heuristics("op14-jinbe-bounce", [
    never("Do not return your own Character to hand.")
      .by(WEIGHT.deck)
      .as("own-bounce")
      .effect(
        (action) =>
          BOUNCERS.has(action.sourceCardNumber) &&
          action.option.kind === "mode" &&
          action.option.mode === "own",
      ),
  ]);
}
