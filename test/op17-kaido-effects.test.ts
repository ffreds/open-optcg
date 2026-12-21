import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import { character, copies, instance, scenario } from "./support/index.js";

const LEADER = "OP17-058";
const DECK = "(Purple) Kaido - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

const agent = () => new RegistryRulesAgent(LEADER);

function kaidoTurn() {
  return scenario()
    .decks(DECK, OPPONENT)
    .seed("op17-kaido-effects")
    .bareTable()
    .atTurn(9, { active: "p1" })
    .withLife("p1", copies(3, "OP17-075", "p1-life"))
    .withLife("p2", copies(3, "ST34-002", "p2-life"));
}

describe("OP17-061 Lead Performers' free play", () => {
  function leadPerformersActivated(fieldDon: number) {
    const game = kaidoTurn()
      .withBoard("p1", [character("lead", "OP17-061", { playedTurn: 7 })])
      .withHand("p1", [
        instance("jack", "OP17-069"),
        instance("king", "EB04-031"),
      ])
      .withDonDeck("p1", 10 - fieldDon)
      .build();
    game.play({ type: "activate-main", sourceInstanceId: "lead" });
    return game;
  }

  it("takes King while the ramp still has somewhere to go", async () => {
    const game = leadPerformersActivated(6);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      option: { kind: "card", card: { instanceId: "king" } },
    });
  });

  it("takes the 10000 body once the DON!! field is at the cap", async () => {
    const game = leadPerformersActivated(10);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      option: { kind: "card", card: { instanceId: "jack" } },
    });
  });
});
