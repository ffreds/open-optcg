import { describe, expect, it } from "vitest";

import { character, copies, scenario } from "./support/index.js";

const XEBEC = "(Blue) Rocks.D.Xebec - Official Feature Deck";
const ST31 = "(Red) Monkey.D.Luffy - Starter Deck 31";

function leaderSwingsIntoNewgate() {
  const game = scenario()
    .decks(XEBEC, ST31)
    .seed("battle-defence-target")
    .bareTable()
    .atTurn(6, { active: "p2" })
    .withLife("p1", copies(3, "OP17-042", "p1-life"))
    .withLife("p2", copies(3, "ST31-001", "p2-life"))
    .withBoard("p1", [
      character("newgate", "OP17-040", { playedTurn: 4 }),
      character("gloriosa", "OP17-046", { playedTurn: 4 }),
    ])
    .withHand("p1", copies(1, "OP17-056", "p1-fuel"))
    .withDon("p2", { leaderAttached: 2 })
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "p2-leader",
    targetInstanceId: "p1-leader",
  });
  game.play({ type: "resolve-effect", optionId: "apply" });
  game.play({ type: "resolve-effect", optionId: "p1-fuel-1" });
  return game;
}

describe("a battle buff stays on the card it was given to", () => {
  it("adds the Leader's +3000 to the Leader's own defence", () => {
    const game = leaderSwingsIntoNewgate();
    expect(game.state.activeAttack?.targetInstanceId).toBe("p1-leader");
    expect(game.state.activeAttack?.counterPower).toBe(3_000);
  });

  it("does not hand that +3000 to a Character that blocks afterwards", () => {
    const game = leaderSwingsIntoNewgate();
    game.play({ type: "block", blockerInstanceId: "gloriosa" });

    expect(game.state.activeAttack?.targetInstanceId).toBe("gloriosa");
    expect(game.state.activeAttack?.counterPower).toBe(0);
  });

  it("resolves the blocked battle at the Blocker's own power", () => {
    const game = leaderSwingsIntoNewgate();
    game.play({ type: "block", blockerInstanceId: "gloriosa" });
    game.play({ type: "pass" });

    const resolved = game.events.find(
      (event) => event.type === "battle-resolved",
    );
    expect(resolved).toMatchObject({
      targetInstanceId: "gloriosa",
      attackPower: 7_000,
      defensePower: 1_000,
      outcome: "character-ko",
    });
    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "newgate",
    ]);
    expect(game.state.players.p1.life).toHaveLength(3);
  });
});
