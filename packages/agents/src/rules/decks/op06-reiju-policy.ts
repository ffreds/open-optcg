import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  isOptionCardIn,
  isSearchResult,
  optionCard,
} from "../generic-policy.js";
import { never, preferAmong, WEIGHT, type Heuristic } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";

const OPENERS = new Set([
  "OP06-068",
  "OP06-064",
  "OP06-060",
  "OP10-063",
  "OP06-079",
]);

export function createOp06ReijuMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op06-reiju-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a small {GERMA 66} sibling, or a cheap {GERMA} searcher that finds one: the sibling's DON!! −1 is what turns the Leader's draw on.",
    mulliganBecause:
      "Mulligan a hand with no small {GERMA 66} sibling and no cheap searcher: nothing in it returns a DON!! for the Leader to draw off.",
  });
}

const BLACK_MARIA = "OP08-074";
const PORCHE = "OP07-072";
const JUDGE = "OP06-062";
const STAGE = "OP06-079";
const SORA = "OP06-063";
const BIG_NIJI = "OP06-065";

const SIBLINGS = new Set(["OP06-060", "OP06-064", "OP06-068"]);

const PARITY_PAYOFFS = new Set([
  "OP06-061",
  BIG_NIJI,
  "OP06-069",
  SORA,
  "OP07-066",
]);

const DISCARD_ORDER: Readonly<Record<string, number>> = {
  "OP06-061": 6,
  [BIG_NIJI]: 5,
  "OP11-045": 5,
  "OP06-069": 4,
  "OP06-078": 2,
  "OP06-047": 2,
  [SORA]: 1,
  "OP07-066": 1,
  [BLACK_MARIA]: 1,
  [PORCHE]: 1,
  "OP10-063": 1,
  "OP11-047": 1,
  "OP06-068": -1,
  "OP06-064": -1,
  "OP06-060": -1,
  [JUDGE]: -2,
};

const NAMESAKES: Readonly<Record<string, readonly string[]>> = {
  "OP06-060": ["OP06-061"],
  "OP06-064": [BIG_NIJI, "OP11-045"],
  "OP06-068": ["OP06-069"],
};

function completesPair(
  cardNumber: string,
  observation: GameObservation,
): boolean {
  const self = observation.self;
  const held = (numbers: readonly string[]) =>
    [...self.board, ...self.hand].some((card) =>
      numbers.includes(card.cardNumber),
    );
  const reachable = (numbers: readonly string[]) =>
    [...self.hand, ...self.trash].some((card) =>
      numbers.includes(card.cardNumber),
    );
  for (const [sibling, namesakes] of Object.entries(NAMESAKES)) {
    if (namesakes.includes(cardNumber)) {
      return held([sibling]) && !reachable(namesakes);
    }
    if (cardNumber === sibling) {
      return reachable(namesakes) && !held([sibling]);
    }
  }
  return false;
}

const SIBLING_OF: Readonly<Record<string, string>> = {
  "OP06-061": "OP06-060",
  [BIG_NIJI]: "OP06-064",
  "OP06-069": "OP06-068",
};

function siblingHeld(observation: GameObservation, sibling: string): boolean {
  return [...observation.self.board, ...observation.self.hand].some(
    (card) => card.cardNumber === sibling,
  );
}

const HAND_COST_SOURCES = new Set([STAGE, SORA, JUDGE]);

function discardScore(cardNumber: string, observation: GameObservation) {
  if (cardNumber === STAGE) return observation.self.stage ? 6 : -1;
  return DISCARD_ORDER[cardNumber] ?? 1;
}

function live(action: LegalAction): boolean {
  return !(action.type === "activate-main" && action.selectsNothing === true);
}

function returnPrecedes(t: Tactics, cost: number): boolean {
  const self = t.observation.self;
  const afterReturn = self.activeDon - (self.restedDon > 0 ? 0 : 1);
  return t.actions.some((action) => {
    if (!live(action)) return false;
    if (action.type === "activate-main") {
      return (
        (SIBLINGS.has(action.sourceCardNumber) ||
          action.sourceCardNumber === JUDGE) &&
        afterReturn >= cost
      );
    }
    if (action.type === "play-card") {
      return (
        t.playedCard(action)?.cardNumber === PORCHE &&
        self.activeDon - 3 >= cost
      );
    }
    return false;
  });
}

export const OP06_REIJU_RULES: readonly Heuristic[] = [
  never("Return a DON!! before the parity payoff, so its [On Play] works.")
    .as("parity-before-payoff")
    .when((t) => t.fieldDon - t.opponentFieldDon === 1)
    .play(
      (card, t) =>
        PARITY_PAYOFFS.has(card.cardNumber) && returnPrecedes(t, card.cost),
    ),

  never(
    "Activate Black Maria after the plays and activations her DON!! would switch off.",
  )
    .as("black-maria-last")
    .activate(
      (action, t) =>
        action.sourceCardNumber === BLACK_MARIA &&
        t.actions.some(
          (other) =>
            live(other) &&
            (other.type === "play-card" ||
              (other.type === "activate-main" &&
                other.sourceCardNumber !== BLACK_MARIA)),
        ),
    ),

  never("Do not take Niji's K.O. with nothing for it to K.O.")
    .as("niji-live-mode")
    .effect(
      (action, t) =>
        action.sourceCardNumber === BIG_NIJI &&
        action.optionId === "ko" &&
        !t.observation.opponent.board.some((card) => card.currentCost <= 2) &&
        t.observation.opponent.board.some((card) => card.currentCost <= 4),
    ),

  preferAmong("Trash a namesake the siblings can still play from the trash.")
    .as("trash-the-namesake")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (!HAND_COST_SOURCES.has(action.sourceCardNumber)) return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const card = optionCard(action)?.card;
      if (!card) return false;
      return discardScore(card.cardNumber, t.observation);
    }),

  preferAmong("Search the half of a sibling pair the deck is missing.")
    .as("complete-the-pair")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (!isSearchResult(action)) return false;
      const card = optionCard(action)?.card;
      if (!card) return false;
      return completesPair(card.cardNumber, t.observation) ? 2 : -1;
    }),

  never(
    "Hold the big Reiju until its draw happens, while the small one can play it.",
  )
    .as("hold-reiju-draw")
    .play((card, t) => {
      if (card.cardNumber !== "OP06-069") return false;
      const drawFails =
        t.fieldDon > t.opponentFieldDon || t.hand.length - 1 > 5;
      return drawFails && siblingHeld(t.observation, "OP06-068");
    }),

  never(
    "Hold the big Niji or Ichiji until its [On Play] works, while its sibling can play it.",
  )
    .as("hold-namesake-payoff")
    .play((card, t) => {
      const sibling = SIBLING_OF[card.cardNumber];
      if (sibling === undefined || card.cardNumber === "OP06-069") return false;
      return (
        t.fieldDon > t.opponentFieldDon && siblingHeld(t.observation, sibling)
      );
    }),
];
