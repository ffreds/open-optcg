import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  bestSearchResult,
  decision,
  isSearchResult,
  nonSkipEffects,
  type PolicyDecision,
} from "../generic-policy.js";
import { WEIGHT, prefer, type Heuristic } from "../heuristics.js";

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;
export type PlayAction = Extract<LegalAction, { type: "play-card" }>;

const ST32_CARD_VALUE: ReadonlyMap<string, number> = new Map([
  ["OP15-036", 95],
  ["OP12-031", 90],
  ["OP12-026", 88],
  ["OP10-036", 86],
  ["ST32-003", 84],
  ["OP12-039", 82],
  ["ST24-005", 78],
  ["ST32-004", 75],
  ["ST32-002", 72],
  ["OP12-027", 68],
  ["ST32-001", 62],
  ["OP12-028", 55],
  ["ST32-005", 45],
  ["OP12-023", 40],
  ["OP13-037", 80],
  ["OP13-031", 76],
  ["ST12-003", 70],
  ["OP12-034", 60],
  ["OP15-023", 58],
  ["OP06-033", 50],
  ["OP13-040", 48],
  ["OP12-037", 48],
]);

export const ST32_PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "OP10-036",
  "OP12-026",
  "OP12-031",
  "OP15-036",
  "ST32-003",
]);

export const ST32_KEEPABLE_OPENERS: ReadonlySet<string> = new Set([
  "OP12-028",
  "OP10-036",
  "OP12-026",
  "OP12-031",
  "ST32-001",
  "ST32-004",
]);

function st32CardValue(cardNumber: string): number {
  return ST32_CARD_VALUE.get(cardNumber) ?? 0;
}

export function cardNumberForPlay(
  observation: GameObservation,
  action: PlayAction,
): string | undefined {
  return observation.self.hand.find(
    (card) => card.instanceId === action.cardInstanceId,
  )?.cardNumber;
}

function effectCard(observation: GameObservation, action: EffectAction) {
  return observation.self.hand.find(
    (card) => card.instanceId === action.optionId,
  );
}

export function opponentThreatValue(card: {
  cost: number;
  currentPower: number;
}): number {
  return card.cost * 10 + card.currentPower / 1000;
}

export function chooseSt32Effect(
  observation: GameObservation,
  effects: EffectAction[],
): PolicyDecision {
  const nonSkip = nonSkipEffects(effects);
  const kind = effects[0]?.effectKind;

  const protectedKo = nonSkip.find(
    (action) =>
      action.option.kind === "card" && action.option.via !== undefined,
  );
  if (protectedKo)
    return decision(protectedKo, "Use the available ST32 K.O. protection.");

  if (kind === "kinemon-cost") {
    const donCost = nonSkip.find((action) => action.optionId === "don");
    if (donCost) {
      return decision(
        donCost,
        "Pay Kin'emon with DON!! and preserve the active Leader's attack.",
      );
    }
    const leaderCost = nonSkip.find((action) => action.optionId === "leader");
    if (leaderCost && observation.self.leader.rested) {
      return decision(
        leaderCost,
        "The Leader is already rested, so the optional cost removes no attack.",
      );
    }
    const skip = effects.find((action) => action.optionId === "skip");
    return decision(
      skip ?? effects[0]!,
      "Skip Kin'emon rather than exchange an active Leader attack for filtering.",
    );
  }

  if (kind === "draw-trash" || kind === "bad-manners-counter") {
    const trash = nonSkip
      .map((action) => ({ action, card: effectCard(observation, action) }))
      .filter((entry) => entry.card)
      .sort(
        (left, right) =>
          st32CardValue(left.card!.cardNumber) -
            st32CardValue(right.card!.cardNumber) ||
          left.card!.counter - right.card!.counter,
      )[0];
    if (trash)
      return decision(trash.action, "Trash the lowest strategic-value card.");
  }

  if (kind === "free-play") {
    const freePlay = nonSkip
      .map((action) => ({ action, card: effectCard(observation, action) }))
      .filter((entry) => entry.card)
      .sort(
        (left, right) =>
          st32CardValue(right.card!.cardNumber) -
          st32CardValue(left.card!.cardNumber),
      )[0];
    if (freePlay)
      return decision(
        freePlay.action,
        "Free-play the highest-value compatible card.",
      );
  }

  if (effects.some(isSearchResult)) {
    return decision(
      bestSearchResult(effects, st32CardValue) ?? effects[0]!,
      "Take the highest-value ST32 search result.",
    );
  }

  if (kind === "character-area-replacement") {
    const own = new Map(
      observation.self.board.map((card) => [card.instanceId, card]),
    );
    const giveUp = [...nonSkip]
      .filter((action) => own.has(action.optionId))
      .sort((left, right) => {
        const leftCard = own.get(left.optionId)!;
        const rightCard = own.get(right.optionId)!;
        return (
          st32CardValue(leftCard.cardNumber) -
            st32CardValue(rightCard.cardNumber) ||
          leftCard.currentPower - rightCard.currentPower
        );
      })[0];
    if (giveUp)
      return decision(
        giveUp,
        "Make room with the least valuable body on the board.",
      );
  }

  const opponentValue = new Map(
    observation.opponent.board.map((card) => [
      card.instanceId,
      opponentThreatValue(card),
    ]),
  );
  const target = [...nonSkip]
    .filter((action) => opponentValue.has(action.optionId))
    .sort(
      (left, right) =>
        (opponentValue.get(right.optionId) ?? 0) -
        (opponentValue.get(left.optionId) ?? 0),
    )[0];
  if (target)
    return decision(
      target,
      "Target the opposing Character with the highest tempo value.",
    );
  return decision(
    nonSkip[0] ?? effects[0]!,
    "Resolve the best available non-skip effect.",
  );
}

export const ST32_PLAY_RULES: readonly Heuristic[] = [
  // Total-order fallback: without it, gated prefer rules filter out every card they do not name.
  prefer("Develop the highest strategic-value ST32 card.")
    .as("develop-by-value")
    .play((card) => st32CardValue(card.cardNumber) / 100),

  prefer("Land Ryuma while a rested body is in K.O. range.")
    .as("ryuma-target")
    .when((t) =>
      t.observation.opponent.board.some(
        (card) => card.rested && card.cost <= 4,
      ),
    )
    .by(WEIGHT.deck)
    .play((card) => card.cardNumber === "OP15-036"),

  prefer(
    "Land Tashigi while there is a body worth resting as well as DON!! to move.",
  )
    .as("tashigi-target")
    .when((t) =>
      t.observation.opponent.board.some(
        (card) => !card.rested && card.cost <= 6,
      ),
    )
    .by(WEIGHT.deck)
    .play((card) => card.cardNumber === "OP12-031"),

  prefer("Land Mihawk while its free play has something to bring with it.")
    .as("mihawk-follow-up")
    .by(WEIGHT.deck)
    .play(
      (card, t) =>
        card.cardNumber === "ST32-003" &&
        t.hand.some(
          (held) =>
            held.instanceId !== card.instanceId &&
            ["OP10-036", "ST32-004"].includes(held.cardNumber),
        ),
    ),

  prefer(
    "Land Perona, which refunds a DON!! for every rest this deck already makes.",
  )
    .as("perona-refund")
    .by(WEIGHT.archetype)
    .play((card) => card.cardNumber === "OP10-036"),
];
