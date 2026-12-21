import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { character, scenario } from "./support/index.js";

function trapPosition() {
  return scenario()
    .decks(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Green) Roronoa Zoro - Starter Deck 32",
    )
    .seed("dormant-leader-gift")
    .atTurn(7, { active: "p1" })
    .withBoard("p1", [character("luffy", "ST31-004", { playedTurn: 7 })])
    .withStage("p1", { instanceId: "sunny", cardNumber: "ST31-005" })
    .withDon("p1", { rested: 7 })
    .build();
}

describe("dormant abilities in the observation", () => {
  it("names the Leader gift its holder cannot use, and what it wants", () => {
    const game = trapPosition();
    const view = observe(game.state, "p1");

    expect(view.self.leader.dormantAbility).toEqual({
      clause: "[Activate: Main]",
      reason: "needs 1 or more DON!! attached to this card",
    });
    expect(view.self.stage?.dormantAbility).toBeUndefined();
  });

  it("says a summoning-sick body's [Rush] is its own text's to switch on", () => {
    const view = observe(trapPosition().state, "p1");
    const luffy = view.self.board.find((card) => card.instanceId === "luffy");

    expect(luffy?.summoningSick).toBe(true);
    expect(luffy?.effectiveKeywords).not.toContain("Rush");
    expect(luffy?.conditionalKeywords).toContain("Rush");
  });

  it("withholds the reason from the other seat", () => {
    const view = observe(trapPosition().state, "p2");

    expect("dormantAbility" in view.opponent.leader).toBe(false);
    expect(view.opponent.board.some((card) => "dormantAbility" in card)).toBe(
      false,
    );
    expect(
      view.opponent.board.find((card) => card.instanceId === "luffy")
        ?.conditionalKeywords,
    ).toContain("Rush");
  });

  it("stops reporting the gift once the gate is met, and the line it unlocks", () => {
    const game = trapPosition();
    expect(
      game
        .legalActions("p1")
        .filter(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "luffy",
        ),
    ).toHaveLength(0);

    game.play({ type: "activate-main", sourceCardNumber: "ST31-005" });
    game.play({ optionId: "p1-leader" });

    const afterStage = observe(game.state, "p1");
    expect(afterStage.self.leader.dormantAbility).toBeUndefined();

    game.play({ type: "activate-main", sourceCardNumber: "ST21-001" });
    game.play({ optionId: "luffy" });

    const armed = observe(game.state, "p1");
    const luffy = armed.self.board.find((card) => card.instanceId === "luffy");
    expect(luffy?.effectiveKeywords).toContain("Rush");
    expect(luffy?.summoningSick).toBeUndefined();
    expect(
      armed.legalActions.filter(
        (action) =>
          action.type === "attack" && action.attackerInstanceId === "luffy",
      ),
    ).not.toHaveLength(0);
  });
});
