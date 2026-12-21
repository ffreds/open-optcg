import { describe, expect, it } from "vitest";
import { effectiveCost, observe } from "@one-piece-sim/engine-core";

import { character, instance, scenario } from "./support/index.js";

const table = (seed: string) =>
  scenario()
    .decks(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Green) Roronoa Zoro - Starter Deck 32",
    )
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable();

const afterOnKoHandsTheTurnOver = (seed: string) =>
  table(seed)
    .withLeader("p2", "OP16-080")
    .withBoard("p2", [
      character("augur", "OP16-103", { rested: true }),
      character("body", "ST32-004"),
    ])
    .withBoard("p1", [
      character("attacker", "ST32-002"),
      character("chopper", "P-101", { playedTurn: 9 }),
    ])
    .withGivenDon("p1", "chopper", 2)
    .withDeckTop("p2", [instance("p2-draw", "ST32-005")])
    .build();

describe("the turn owner outlives the battle that hid it", () => {
  it("keeps the attacker's DON!! bonus visible while the defender resolves an [On K.O.]", () => {
    const game = afterOnKoHandsTheTurnOver("turn-player-on-ko-power");

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "augur",
    });
    const midBattle = observe(game.state, "p2");
    expect(
      midBattle.opponent.board.find((card) => card.instanceId === "chopper")
        ?.currentPower,
    ).toBe(7000);

    game.pass();
    game.pass();

    expect(game.state.pendingEffect?.playerId).toBe("p2");
    const afterBattle = observe(game.state, "p2");
    expect(afterBattle.turnPlayer).toBe("p1");
    expect(
      afterBattle.opponent.board.find((card) => card.instanceId === "chopper")
        ?.currentPower,
    ).toBe(7000);
  });

  it("keeps an [Opponent's Turn] static layer switched on across the same window", () => {
    const game = afterOnKoHandsTheTurnOver("turn-player-on-ko-static");

    const body = () =>
      game.state.players.p2.board.find((card) => card.instanceId === "body")!;
    expect(effectiveCost(game.state, "p2", body())).toBe(5);

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "augur",
    });
    game.pass();
    game.pass();

    expect(game.state.pendingEffect?.playerId).toBe("p2");
    expect(effectiveCost(game.state, "p2", body())).toBe(5);
  });
});
