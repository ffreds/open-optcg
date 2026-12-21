import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";

import { instance, scenario } from "./support/index.js";

const DECK = "(Red/Yellow) Jewelry Bonney - Official Feature Deck";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

function tiedBand(firstInHand: string, secondInHand: string) {
  return scenario()
    .decks(DECK, OPPONENT)
    .seed("equal-cost-play")
    .atTurn(9, { active: "p1" })
    .withLife("p1", 1)
    .withHand("p1", [
      instance("first", firstInHand),
      instance("second", secondInHand),
    ])
    .build();
}

const agent = () => new RegistryRulesAgent("EB04-001");

describe("equal-cost-play develops the better card in a tied cost band", () => {
  it("plays the 6000 [Blocker] over the 6000 vanilla body of the same cost", async () => {
    const game = tiedBand("ST29-010", "EB04-058");
    const observation = observe(game.state, "p1");
    expect(
      observation.legalActions.filter((action) => action.type === "play-card"),
    ).toHaveLength(2);

    const action = await agent().chooseAction(observation);

    expect(action.type).toBe("play-card");
    expect(action.type === "play-card" && action.cardInstanceId).toBe("second");
  });

  it("picks the same card when the hand order is reversed", async () => {
    const game = tiedBand("EB04-058", "ST29-010");

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type === "play-card" && action.cardInstanceId).toBe("first");
  });

  it("leaves a higher-cost play alone: the band is the ladder's, not this rule's", async () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("equal-cost-play-bands")
      .atTurn(17, { active: "p1" })
      .withLife("p1", 1)
      .withHand("p1", [
        instance("blocker", "EB04-058"),
        instance("fatty", "OP13-108"),
      ])
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type === "play-card" && action.cardInstanceId).toBe("fatty");
  });
});
