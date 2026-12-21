import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import { character, copies, scenario } from "./support/index.js";

const KAIDO_LEADER = "OP17-058";
const KAIDO_DECK = "(Purple) Kaido - Official Feature Deck";
const ACE_DECK = "(Red) Portgas.D.Ace - Official Feature Deck";

function luffySwingsPastNewgate() {
  const game = scenario()
    .decks(KAIDO_DECK, ACE_DECK)
    .seed("battle-debuff-target")
    .bareTable()
    .atTurn(6, { active: "p2" })
    .withLife("p1", copies(4, "OP17-075", "p1-life"))
    .withLife("p2", copies(4, "OP16-015", "p2-life"))
    .withBoard("p2", [
      character("luffy", "OP16-015", { playedTurn: 4 }),
      character("newgate", "OP16-003", { playedTurn: 4 }),
    ])
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "luffy",
    targetInstanceId: "p1-leader",
  });
  return game;
}

describe("a battle debuff names the card in the battle", () => {
  it("says on the offer that the choice is a -2000 for this turn", async () => {
    const game = luffySwingsPastNewgate();
    const agent = new RegistryRulesAgent(KAIDO_LEADER);
    const pay = await agent.chooseAction(observe(game.state, "p1"));
    expect(pay).toMatchObject({ type: "resolve-effect", optionId: "apply" });
    game.submit(pay);

    const targets = game
      .legalActions("p1")
      .filter(
        (action) =>
          action.type === "resolve-effect" && action.option.kind === "card",
      );
    expect(targets.length).toBe(2);
    for (const target of targets) {
      expect(
        target.type === "resolve-effect" ? target.modifiesPower : undefined,
      ).toEqual({ amount: -2000, expiresThisTurn: true });
    }
  });

  it("puts the -2000 on the attacking Luffy, not on the bigger Newgate", async () => {
    const game = luffySwingsPastNewgate();
    const agent = new RegistryRulesAgent(KAIDO_LEADER);
    game.submit(await agent.chooseAction(observe(game.state, "p1")));

    const chosen = await agent.chooseAction(observe(game.state, "p1"));

    expect(chosen).toMatchObject({
      type: "resolve-effect",
      option: { kind: "card", card: { instanceId: "luffy" } },
    });
  });
});
