import { avoid, heuristics, never, prefer } from "../heuristics.js";
import { optionCard } from "../generic-policy.js";
import type { PolicyModule } from "../policy-module.js";
import { CHARACTER_AREA_LIMIT, type Tactics } from "../tactics.js";
import {
  BLOCKER_WORTH_IN_THOUSANDS,
  BOTH_BOARDS_BOTTOM_CARDS,
  BoardCard,
  blockStillAvailable,
  worthInHand,
} from "./shared.js";

export function createOwnBoardRemovalModule(): PolicyModule {
  return heuristics("own-board-removal", [
    never(
      "Bottoming your own Character is a permanent loss the effect never has to take.",
    ).effect(
      (action) =>
        (action.effectKind === "bottom-deck-character" ||
          BOTH_BOARDS_BOTTOM_CARDS.has(action.sourceCardNumber)) &&
        optionCard(action)?.owner === "self",
    ),
  ]);
}

// Both kinds are required: effects.ts emits character-area-replacement while mechanics.ts emits area-replacement.
export const AREA_REPLACEMENT_KINDS: readonly string[] = [
  "character-area-replacement",
  "area-replacement",
];

function worthOnBoard(card: BoardCard, turn: number): number {
  return (
    card.currentPower / 1000 +
    (blockStillAvailable(card, turn) ? BLOCKER_WORTH_IN_THOUSANDS : 0)
  );
}

export function createBoardReplacementModule(): PolicyModule {
  const weakestBody = (
    t: Tactics,
  ): { cost: number; worth: number } | undefined =>
    t.observation.self.board
      .map((card) => ({
        cost: card.cost,
        worth: worthOnBoard(card, t.observation.turn),
      }))
      .sort(
        (left, right) => left.worth - right.worth || left.cost - right.cost,
      )[0];
  return heuristics("board-replacement-cost", [
    never(
      "The Character area is full, so this play trashes a body no weaker than itself.",
    )
      .when((t) => t.observation.self.board.length >= CHARACTER_AREA_LIMIT)
      .play((card, t) => {
        const worst = weakestBody(t);
        if (!worst) return false;
        return worthInHand(card) <= worst.worth;
      }),

    prefer("Among swaps onto a full board, take the largest power upgrade.")
      .as("largest-upgrade")
      .when((t) => t.observation.self.board.length >= CHARACTER_AREA_LIMIT)
      .play((card, t) => {
        const worst = weakestBody(t);
        if (!worst) return false;
        return worthInHand(card) - worst.worth;
      }),
  ]);
}

export function createAreaReplacementChoiceModule(): PolicyModule {
  return heuristics("area-replacement-choice", [
    prefer(
      "Give up the weakest body on the field, not the first one offered.",
    ).effect((action, t) => {
      if (!AREA_REPLACEMENT_KINDS.includes(action.effectKind)) return false;
      const option = optionCard(action);
      if (!option || option.owner !== "self") return false;
      const body = t.observation.self.board.find(
        (card) => card.cardNumber === option.card.cardNumber,
      );
      const duplicated =
        t.observation.self.board.filter(
          (card) => card.name === option.card.name,
        ).length > 1;
      const power = option.currentPower ?? option.card.power ?? 0;
      return -power / 1000 + (duplicated ? 1 : 0) - (body?.attachedDon ?? 0);
    }),
  ]);
}

const SWING_WORTH_IN_THOUSANDS = 1.5;

export function createReplacementTempoModule(): PolicyModule {
  return heuristics("replacement-tempo", [
    prefer(
      "Give up a body with no attack left this turn, not one that can still swing.",
    ).effect((action, t) => {
      if (!AREA_REPLACEMENT_KINDS.includes(action.effectKind)) return false;
      const option = optionCard(action);
      if (!option || option.owner !== "self" || option.zone !== "board") {
        return false;
      }
      return t.couldAttack(option.card.instanceId)
        ? 0
        : SWING_WORTH_IN_THOUSANDS;
    }),
  ]);
}

export function createReplacementBlockerModule(): PolicyModule {
  return heuristics("replacement-blocker", [
    avoid(
      "Keep the [Blocker]: its worth is the block it still has, not the power printed on it.",
    ).effect((action, t) => {
      if (!AREA_REPLACEMENT_KINDS.includes(action.effectKind)) return false;
      const option = optionCard(action);
      if (!option || option.owner !== "self" || option.zone !== "board") {
        return false;
      }
      const card = t.observation.self.board.find(
        (candidate) => candidate.instanceId === option.card.instanceId,
      );
      if (!card || !blockStillAvailable(card, t.observation.turn)) return false;
      return BLOCKER_WORTH_IN_THOUSANDS;
    }),
  ]);
}

export function createStageReplacementModule(): PolicyModule {
  return heuristics("stage-replacement", [
    never(
      "A Stage of this name is already on the field, so playing this copy trashes it and replaces it with itself.",
    ).play(
      (card, t) => t.observation.self.stage?.cardNumber === card.cardNumber,
    ),
  ]);
}
