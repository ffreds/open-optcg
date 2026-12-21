import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, instance, scenario } from "./support/index.js";

const ST30 = "(Red/Green) Luffy & Ace - Starter Deck 30";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "ST30-001";

async function chosen(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

describe("ST-30 spends a Counter card to keep its anthem standing", () => {
  const underAttack = (seed: string, defender: string) => {
    const game = scenario()
      .decks(ST30, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .withHand("p1", [instance("jozu", "ST30-005")])
      .withBoard("p1", [
        character("newgate", "ST30-003", { rested: true }),
        character("marco", "ST30-008", { rested: true }),
        character("crocodile", "ST30-010", { rested: true }),
      ])
      .withBoard("p2", [character("attacker", "ST34-001")])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: defender,
    });
    while (game.state.phase === "block") game.pass();
    return game;
  };

  it("counters for Newgate, which is making the rest of the board bigger", async () => {
    const game = underAttack("st30-anthem", "newgate");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
    if (action.type !== "counter") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("jozu");
  });

  it("lets an ordinary 6000 die rather than spend the card", async () => {
    const game = underAttack("st30-ordinary", "marco");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("pass");
  });

  it("declines for Newgate too once the rule is off", async () => {
    const game = underAttack("st30-anthem-off", "newgate");
    const action = await chosen(game, ["st30-luffy-ace-defense"]);
    expect(action.type).toBe("pass");
  });
});
