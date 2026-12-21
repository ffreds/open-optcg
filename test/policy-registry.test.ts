import { describe, expect, it } from "vitest";
import { GameService } from "@one-piece-sim/engine-core";
import type { GameObservation } from "@one-piece-sim/protocol";
import {
  LEADERS,
  St32RulesAgent,
  St34RulesAgent,
  policiesForDeck,
  registeredDecks,
} from "@one-piece-sim/agents/local";

import { resolveDeck } from "@one-piece-sim/decks";

describe("policy registry", () => {
  it("registers a module set for every format deck", () => {
    for (const leader of Object.values(LEADERS)) {
      expect(registeredDecks()).toContain(leader);
      expect(policiesForDeck(leader).length).toBeGreaterThan(0);
    }
  });

  it("orders matchup modules ahead of the whole-deck module", () => {
    expect(policiesForDeck(LEADERS.ST31).map((module) => module.id)).toEqual([
      "don-reservation",
      "lethal-close#do-not-pass",
      "counter-event-reserve",
      "no-hopeless-attack",
      "inert-activation",
      "dead-ramp",
      "capped-ramp",
      "dead-trigger",
      "trigger-debuff-target",
      "main-debuff-target",
      "dead-buff-trigger",
      "inert-trigger",
      "dead-ramp-trigger",
      "stage-replacement",
      "threat-removal",
      "counter-budget",
      "dead-opening-play",
      "pre-combat-attachment",
      "dead-attachment",
      "rested-don-gift",
      "dead-gift-activation",
      "ko-payoff-target",
      "dead-keyword-grant",
      "free-block",
      "own-board-removal",
      "board-replacement-cost",
      "area-replacement-choice",
      "search-blocker",
      "replacement-tempo",
      "replacement-blocker",
      "counter-over-dying-block",
      "equal-cost-play",
      "aura-attachment",
      "attack-order",
      "clause-swing",
      "gloriosa-bottom-opponent",
      "strategy:aggro#press-leader",
      "strategy:aggro#counter-budget",
      "strategy:aggro#board-width",
      "strategy:aggro#don-threshold",
      "strategy:aggro#keep-attacking",
      "strategy:aggro#stabilise",
      "strategy:red-aggro#prefer-rush",
      "strategy:red-aggro#press-unless-lost",
      "strategy:red-aggro#no-late-development",
      "st31-mulligan",
      "st31",
    ]);
  });

  it("orders the format fundamentals and strategy layers ahead of the deck module", () => {
    expect(policiesForDeck(LEADERS.ST32).map((module) => module.id)).toEqual([
      "don-reservation",
      "lethal-close#do-not-pass",
      "counter-event-reserve",
      "no-hopeless-attack",
      "inert-activation",
      "dead-ramp",
      "capped-ramp",
      "dead-trigger",
      "trigger-debuff-target",
      "dead-buff-trigger",
      "inert-trigger",
      "dead-ramp-trigger",
      "stage-replacement",
      "threat-removal",
      "counter-budget",
      "dead-opening-play",
      "pre-combat-attachment",
      "dead-attachment",
      "rested-don-gift",
      "dead-gift-activation",
      "ko-payoff-target",
      "dead-keyword-grant",
      "free-block",
      "own-board-removal",
      "board-replacement-cost",
      "area-replacement-choice",
      "search-blocker",
      "replacement-tempo",
      "replacement-blocker",
      "counter-over-dying-block",
      "equal-cost-play",
      "aura-attachment",
      "attack-order",
      "clause-swing",
      "gloriosa-bottom-opponent",
      "strategy:aggro#press-leader",
      "strategy:aggro#counter-budget",
      "strategy:aggro#board-width",
      "strategy:aggro#don-threshold",
      "strategy:aggro#keep-attacking",
      "strategy:aggro#stabilise",
      "strategy:red-aggro#prefer-rush",
      "strategy:red-aggro#press-unless-lost",
      "strategy:red-aggro#no-late-development",
      "strategy:red-aggro-zoro-st32#no-development-in-kill-range",
      "strategy:red-aggro-zoro-st32#earn-the-restand",
      "st32-mulligan",
      "st32",
      "st32#develop-by-value",
      "st32#ryuma-target",
      "st32#tashigi-target",
      "st32#mihawk-follow-up",
      "st32#perona-refund",
    ]);
  });

  it("builds a fresh module per agent so per-game state cannot leak", () => {
    const [first] = policiesForDeck(LEADERS.ST32);
    const [second] = policiesForDeck(LEADERS.ST32);
    expect(first).toBeDefined();
    expect(first).not.toBe(second);
  });

  it("produces identical play for a repeated game with fresh agents", async () => {
    const play = async (): Promise<GameObservation> => {
      const service = new GameService();
      let observation = service.create({
        p1: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
        p2: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
        seed: "registry-isolation",
        startingPlayer: "p1",
      });
      const agents = { p1: new St32RulesAgent(), p2: new St34RulesAgent() };
      let actions = 0;
      while (observation.phase !== "finished" && actions < 800) {
        const chosen =
          await agents[observation.activePlayer].chooseAction(observation);
        observation = service.act(
          observation.gameId,
          observation.revision,
          chosen.actionId,
        );
        actions += 1;
      }
      return observation;
    };

    const first = await play();
    const second = await play();
    expect(second.stateHash).toBe(first.stateHash);
    expect(second.turn).toBe(first.turn);
  });
});
