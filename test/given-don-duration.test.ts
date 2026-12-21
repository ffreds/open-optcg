import { describe, expect, it } from "vitest";
import { currentPower, observe } from "@one-piece-sim/engine-core";

import { scenario } from "./support/index.js";

// CR 6-5-5-2: given DON!! +1000 is your-turn only; CR 6-2-3 & 8-3-2-3: DON!! card stays attached until Refresh.
describe("a given DON!! card", () => {
  it("does not defend: the attack lands as if the DON!! were not there", () => {
    const game = scenario()
      .atTurn(5, { active: "p1" })
      .withDon("p1", { active: 3 })
      .withGivenDon("p1", "p1-leader", 1)
      .build();

    game.pass();

    expect(game.state.turnPlayerId).toBe("p2");
    const before = game.state.players.p1.life.length;
    const attack = game.action({
      type: "attack",
      targetInstanceId: "p1-leader",
    });
    expect(attack.summary).toContain("5000 attack vs 5000 defense");

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    game.play({ type: "pass" });
    game.play({ type: "pass" });

    expect(game.state.players.p1.life.length).toBe(before - 1);
  });

  it("is still attached on the opponent's turn, and still unspendable", () => {
    const game = scenario()
      .atTurn(5, { active: "p1" })
      .withDon("p1", { active: 3 })
      .withGivenDon("p1", "p1-leader", 1)
      .build();

    const active = game.state.players.p1.activeDon.length;

    game.pass();

    expect(game.state.players.p1.leaderAttachedDon.length).toBe(1);
    expect(game.state.players.p1.activeDon.length).toBe(active);
    expect(observe(game.state, "p2").opponent.leader.currentPower).toBe(5000);
  });

  it("returns to the cost area at its controller's own Refresh", () => {
    const game = scenario()
      .atTurn(5, { active: "p1" })
      .withDon("p1", { active: 3 })
      .withGivenDon("p1", "p1-leader", 1)
      .build();

    const bare = currentPower(game.state, "p1", "p1-leader", false);
    const active = game.state.players.p1.activeDon.length;

    game.pass();
    game.pass();

    expect(game.state.turnPlayerId).toBe("p1");
    expect(game.state.players.p1.leaderAttachedDon).toEqual([]);
    expect(game.state.players.p1.activeDon.length).toBeGreaterThan(active);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(bare);
  });

  it("says both durations in the action that offers it", () => {
    const game = scenario()
      .atTurn(5, { active: "p1" })
      .withDon("p1", { active: 3 })
      .build();

    const attach = game.action({ type: "attach-don" });

    expect(attach.summary).toContain("+1000 power during this turn only");
    expect(attach.summary).toContain("stays under it until your next Refresh");
    expect(attach.summary).toContain("cannot pay for a [Counter] Event");
  });
});
