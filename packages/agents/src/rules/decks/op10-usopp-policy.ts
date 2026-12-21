import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  isOwnChoice,
  isSearchResult,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const CORRIDA_COLISEUM = "OP04-096";
const LEO = "OP10-057";
const VIOLA = "OP15-040";
const SABO_FILTER = "OP04-083";
const REBECCA = "OP10-058";

const OPENERS = new Set(["OP10-057", "OP15-040", "OP04-096"]);

export function createOp10UsoppMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op10-usopp-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a Leo, a Viola or Corrida Coliseum: a dig for the {Dressrosa} cards, or the Stage the rest costs want.",
    mulliganBecause:
      "Mulligan a hand with no Leo, Viola or Corrida Coliseum: nothing in it digs, and nothing gives the rest costs a second card to rest.",
  });
}

const HOLD_VALUE: ReadonlyMap<string, number> = new Map([
  ["OP10-095", 9],
  [SABO_FILTER, 8],
  [REBECCA, 8],
  ["OP10-046", 7],
  [LEO, 6],
  ["OP10-118", 6],
  ["OP10-090", 6],
  ["OP15-047", 5],
  ["OP10-049", 5],
  [VIOLA, 4],
  ["OP10-083", 3],
  ["OP15-052", 3],
  ["OP10-043", 2],
  ["OP04-077", 2],
]);

function coliseumsHeld(observation: GameObservation, except?: string): number {
  const onField =
    observation.self.stage?.cardNumber === CORRIDA_COLISEUM ? 1 : 0;
  const inHand = observation.self.hand.filter(
    (card) =>
      card.cardNumber === CORRIDA_COLISEUM && card.instanceId !== except,
  ).length;
  return onField + inHand;
}

function holdValue(
  cardNumber: string,
  instanceId: string,
  observation: GameObservation,
): number {
  if (cardNumber === CORRIDA_COLISEUM) {
    return coliseumsHeld(observation, instanceId) === 0 ? 10 : 1;
  }
  return HOLD_VALUE.get(cardNumber) ?? 0;
}

function searchValue(
  action: LegalAction,
  observation: GameObservation,
): number | undefined {
  if (action.type !== "resolve-effect") return undefined;
  if (!isOwnChoice(action, LEO) && !isOwnChoice(action, VIOLA)) {
    return undefined;
  }
  if (!isSearchResult(action) || action.option.kind !== "card") {
    return undefined;
  }
  const { card } = action.option;
  return holdValue(card.cardNumber, card.instanceId, observation);
}

// Written as a veto (never) so it composes with search-blocker; two disagreeing prefer rankers fall back to offer order.
export function createOp10UsoppSearchModule(): PolicyModule {
  return heuristics("op10-usopp-search", [
    never(
      "Do not take a {Dressrosa} card the deck wants less than another on offer.",
    )
      .by(WEIGHT.deck)
      .effect((action, t) => {
        const value = searchValue(action, t.observation);
        if (value === undefined) return false;
        const best = Math.max(
          ...t.observation.legalActions.map(
            (other) => searchValue(other, t.observation) ?? -1,
          ),
        );
        return value < best;
      }),
  ]);
}

export function createOp10UsoppDiscardModule(): PolicyModule {
  return heuristics("op10-usopp-discard", [
    prefer("Trash the card in hand this deck least wants to hold.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (!isOwnChoice(action, LEO) && !isOwnChoice(action, SABO_FILTER)) {
          return false;
        }
        if (action.option.kind !== "card" || action.option.zone !== "hand") {
          return false;
        }
        if (action.destination?.zone !== "trash") return false;
        const { card } = action.option;
        return 11 - holdValue(card.cardNumber, card.instanceId, t.observation);
      }),
  ]);
}

// Second reveal prompt omits the first pick, so it is inferred as the qualifying hand card absent from offered options.
export function createOp10UsoppRebeccaModule(): PolicyModule {
  return heuristics("op10-usopp-rebecca", [
    prefer("Reveal one big body and the best 4-or-less; play the big one.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (!isOwnChoice(action, REBECCA)) return false;
        if (action.option.kind !== "card" || action.option.zone !== "hand") {
          return false;
        }
        const card = action.option.card;
        const cost = card.cost ?? 0;
        const value = holdValue(
          card.cardNumber,
          card.instanceId,
          t.observation,
        );
        const offered = new Set(
          t.observation.legalActions.flatMap((other) =>
            other.type === "resolve-effect" &&
            other.option.kind === "card" &&
            other.sourceCardNumber === REBECCA
              ? [other.option.card.instanceId]
              : [],
          ),
        );
        const canDecline = t.observation.legalActions.some(
          (other) =>
            other.type === "resolve-effect" &&
            other.sourceCardNumber === REBECCA &&
            other.option.kind !== "card",
        );
        const bigAlreadyRevealed =
          canDecline &&
          t.observation.self.hand.some((held) => {
            const facts = t.observation.cardFacts[held.cardNumber];
            return (
              !offered.has(held.instanceId) &&
              facts?.category === "character" &&
              held.cardNumber !== REBECCA &&
              facts.cost > 4 &&
              facts.cost <= 7 &&
              facts.types.includes("Dressrosa")
            );
          });
        if (bigAlreadyRevealed) return cost <= 4 ? 20 + value : value;
        return cost * 10 + value;
      }),
  ]);
}

const DEFEND: ReadonlyMap<string, number> = new Map([
  ["OP10-046", 3000],
  ["OP10-118", 3000],
  [SABO_FILTER, 2000],
]);

export function createOp10UsoppCounterModule(): PolicyModule {
  const protectedCards: ReadonlySet<string> = new Set(DEFEND.keys());
  return {
    id: "op10-usopp-counter",
    decide: ({ observation }): PolicyDecision | undefined => {
      if (observation.phase !== "counter") return undefined;
      return chooseGenericCounter(observation, observation.legalActions, {
        protectedCards,
        characterDefensePower: (cardNumber) => DEFEND.get(cardNumber) ?? 0,
      });
    },
  };
}

const USOPP = "OP10-042";
const ZORO = "OP10-095";
const MOOCY = "OP10-043";
const REST_COST_CARDS: ReadonlySet<string> = new Set([LEO, ZORO, MOOCY]);

export function createOp10UsoppRestStageModule(): PolicyModule {
  return heuristics("op10-usopp-rest-stage", [
    never("Do not rest the Leader for a cost the Stage can pay.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.effectKind !== "mechanic-choice") return false;
        if (!REST_COST_CARDS.has(action.sourceCardNumber)) return false;
        if (action.option.kind !== "card") return false;
        if (action.option.card.cardNumber !== USOPP) return false;
        return t.observation.legalActions.some(
          (other) =>
            other.type === "resolve-effect" &&
            other.sourceCardNumber === action.sourceCardNumber &&
            other.option.kind === "card" &&
            other.option.card.cardNumber === CORRIDA_COLISEUM,
        );
      }),
  ]);
}

export function createOp10UsoppDeadRestModule(): PolicyModule {
  return heuristics("op10-usopp-dead-rest", [
    never("Do not pay a rest cost for a clause with nothing to hit.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.effectKind !== "mechanic-choice") return false;
        if (
          action.option.kind !== "confirm" ||
          action.option.choice !== "apply"
        ) {
          return false;
        }
        if (action.sourceCardNumber === ZORO) {
          return !t.observation.opponent.board.some(
            (card) => card.currentCost <= 4,
          );
        }
        if (action.sourceCardNumber === MOOCY) {
          return !t.observation.self.board.some(
            (card) => card.cardNumber === "OP10-118",
          );
        }
        return false;
      }),
  ]);
}
