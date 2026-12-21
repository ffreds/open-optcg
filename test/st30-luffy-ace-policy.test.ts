import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, scenario } from "./support/index.js";

const DECK = "(Red/Green) Luffy & Ace - Starter Deck 30";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

function attacks(deck: string, opponent: string) {
  return scenario()
    .decks(deck, opponent)
    .seed("st30-luffy-ace-policy")
    .atTurn(11, { active: "p1" })
    .bareTable();
}

describe("ST-30 Luffy & Ace deck policy", () => {
  it("declares ST30-012 first, so its [When Attacking] clears the Blocker", async () => {
    const game = attacks(DECK, OPPONENT)
      .withBoard("p1", [
        character("jozu", "ST30-005"),
        character("blocker-rester", "ST30-012"),
      ])
      .withBoard("p2", [character("wall", "ST31-002")])
      .withDon("p1", { rested: 10 })
      .withRestedLeader("p1")
      .build();
    const observation = observe(game.state, "p1");
    const agent = new RegistryRulesAgent("ST30-001");
    const chosen = await agent.chooseAction(observation);
    expect(chosen.type).toBe("attack");
    expect(
      chosen.type === "attack" ? chosen.attackerInstanceId : undefined,
    ).toBe("blocker-rester");
  });

  it("still attacks when ST30-012 is on the board but cannot swing", async () => {
    const game = attacks(DECK, OPPONENT)
      .withBoard("p1", [
        character("jozu", "ST30-005"),
        character("blocker-rester", "ST30-012", { playedTurn: 11 }),
      ])
      .withBoard("p2", [character("wall", "ST31-002")])
      .withDon("p1", { rested: 10 })
      .withRestedLeader("p1")
      .build();
    const observation = observe(game.state, "p1");
    const agent = new RegistryRulesAgent("ST30-001");
    const chosen = await agent.chooseAction(observation);
    expect(chosen.type).toBe("attack");
    expect(
      chosen.type === "attack" ? chosen.attackerInstanceId : undefined,
    ).toBe("jozu");
  });
});
