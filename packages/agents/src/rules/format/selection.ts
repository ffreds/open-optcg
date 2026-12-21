import { heuristics, preferAmong } from "../heuristics.js";
import {
  decision,
  isOptionCardIn,
  isSearchResult,
  optionCard,
} from "../generic-policy.js";
import type { PolicyModule } from "../policy-module.js";
import type { LegalAction } from "@one-piece-sim/protocol";
import { worthInHand } from "./shared.js";

export function createGloriosaBottomModule(): PolicyModule {
  return {
    id: "gloriosa-bottom-opponent",
    decide(context) {
      const modeActions = context.actions.filter(
        (action) =>
          action.type === "resolve-effect" &&
          action.sourceCardNumber === "OP17-046" &&
          action.option.kind === "mode",
      );
      const opponentBranch = modeActions.find(
        (action) =>
          action.type === "resolve-effect" &&
          action.option.kind === "mode" &&
          action.option.mode === "opponent",
      );
      if (!opponentBranch) return undefined;
      return decision(
        opponentBranch,
        "Gloriosa: bottom the opponent's Character, not your own, when both are legal.",
      );
    },
  };
}

export function createSearchBlockerModule(): PolicyModule {
  return heuristics("search-blocker", [
    preferAmong(
      "An attack is coming, so take a Blocker the DON!! can pay for rather than a body that cannot defend.",
    )
      .when((t) => t.incomingLeaderAttacks > 0)
      .effect((action, t) => {
        if (!isSearchResult(action)) return false;
        const usable = (
          candidate: Extract<LegalAction, { type: "resolve-effect" }>,
        ): boolean => {
          const card = optionCard(candidate)?.card;
          const facts = card && t.facts(card.cardNumber);
          return (
            facts !== undefined &&
            facts.keywords.includes("Blocker") &&
            facts.cost <= t.donOnField + 1
          );
        };
        // Abstain unless a Blocker is offered; scoring all candidates -1 claims an opinion and affects downstream narrowing (see keepOnePerType).
        const offered = t.actions.filter(
          (
            candidate,
          ): candidate is Extract<LegalAction, { type: "resolve-effect" }> =>
            candidate.type === "resolve-effect" && isSearchResult(candidate),
        );
        if (!offered.some(usable)) return false;
        return usable(action) ? 1 : -1;
      }),
  ]);
}

export function createHandCostChoiceModule(): PolicyModule {
  return heuristics("hand-cost-choice", [
    preferAmong(
      "Pay with the card that defends nothing, cheapest first.",
    ).effect((action, t) => {
      if (action.destination?.zone !== "trash") return false;
      if (action.destination.player !== "self") return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const option = optionCard(action);
      if (!option) return false;
      const held = t.observation.self.hand.find(
        (card) => card.instanceId === option.card.instanceId,
      );
      if (!held) return false;
      const defends = held.currentCounter > 0 ? 0 : 10;
      return defends + (10 - Math.min(held.cost, 10)) / 10;
    }),
  ]);
}

export function createHandCostOrderModule(
  slug: string,
  order: readonly (readonly string[])[],
): PolicyModule {
  const rank = new Map<string, number>();
  order.forEach((tier, index) => {
    for (const cardNumber of tier) rank.set(cardNumber, index);
  });
  const unnamed = order.length / 2;
  return heuristics(slug, [
    preferAmong(
      "Pay the trash cost with the card this deck can most afford to lose.",
    ).effect((action, t) => {
      if (action.destination?.zone !== "trash") return false;
      if (action.destination.player !== "self") return false;
      if (!isOptionCardIn(action, "self", "hand")) return false;
      const option = optionCard(action);
      if (!option) return false;
      const held = t.observation.self.hand.find(
        (card) => card.instanceId === option.card.instanceId,
      );
      if (!held) return false;
      return order.length - (rank.get(option.card.cardNumber) ?? unnamed);
    }),
  ]);
}

export function createEqualCostPlayModule(): PolicyModule {
  return heuristics("equal-cost-play", [
    preferAmong(
      "At equal cost, develop the card that is worth more standing there.",
    ).action((action, t) => {
      if (action.type !== "play-card") return false;
      const plays = t.observation.legalActions.filter(
        (offer) => offer.type === "play-card",
      );
      if (plays.length < 2) return false;
      const held = (instanceId: string) =>
        t.hand.find((card) => card.instanceId === instanceId);
      const band = Math.max(
        ...plays.map((offer) => held(offer.cardInstanceId)?.cost ?? -1),
      );
      const card = held(action.cardInstanceId);
      if (!card || card.cost !== band) return false;
      // Never return 0: rank-among drops candidates scored at 0 instead of ranking them.
      return 1 + worthInHand(card);
    }),
  ]);
}
