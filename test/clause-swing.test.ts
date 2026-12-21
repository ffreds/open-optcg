import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { character, scenario } from "./support/index.js";

const DECK = "(Purple) Enel - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP15-058";

const agent = () => new RegistryRulesAgent(LEADER);

// Ballast holds all 6 DON!! and Leader is rested so higher-priority ladder rules (attach, play, gift, Leader swing) cannot fire.
const spentTurn = (seed: string, subject: string) =>
  scenario()
    .decks(DECK, OPPONENT)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable()
    .withBoard("p1", [
      character("ballast", "OP15-062", { playedTurn: 11 }),
      character("subject", subject),
    ])
    .withBoard("p2", [character("wall", "ST31-002")])
    .withGivenDon("p1", "ballast", 6)
    .withRestedLeader("p1")
    .build();

describe("clause-swing", () => {
  it("declares a hopeless attack when the attacker's [When Attacking] pays", async () => {
    const game = spentTurn("clause-swing-declares", "EB04-052");

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "attack",
      attackerInstanceId: "subject",
    });
  });

  it("still ends the turn when the attacker prints no such clause", async () => {
    const game = spentTurn("clause-swing-no-clause", "OP05-083");

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "pass" });
  });

  it("does not rest a body that can still block", async () => {
    const game = spentTurn("clause-swing-keeps-the-blocker", "OP06-009");

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "pass" });
  });
});
