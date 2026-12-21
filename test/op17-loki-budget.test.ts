import { describe, expect, it } from "vitest";
import { effectiveCost } from "@one-piece-sim/engine-core";
import { character, covers, scenario } from "./support/index.js";

describe("OP17-119 Loki's budget reads current cost", () => {
  covers("OP17-119", "[On Play]");
  it("excludes a Character OP09-061 raised past the budget", () => {
    const game = scenario()
      .decks(
        "(Black) Monkey.D.Luffy - Official Feature Deck",
        "(Purple/Black) Monkey.D.Luffy - Starter Deck 26",
      )
      .atTurn(4, { active: "p2" })
      .bareTable()
      .withLeader("p2", "OP09-061")
      .withDon("p2", { active: 4 })
      .withDon("p1", { active: 6 })
      .withHand("p1", [character("loki", "OP17-119")])
      .withDeckTop("p1", [character("draw", "OP17-032")])
      .withBoard("p2", [
        character("franky", "OP09-072"),
        character("limejuice", "OP17-032"),
        character("kyo", "OP17-045"),
      ])
      .build();
    game.play(
      (action) =>
        action.type === "attach-don" && action.summary.includes("OP09-061"),
    );
    game.pass();

    const costs = Object.fromEntries(
      game.state.players.p2.board.map((card) => [
        card.instanceId,
        effectiveCost(game.state, "p2", card),
      ]),
    );
    expect(costs).toEqual({ franky: 5, limejuice: 2, kyo: 3 });

    game.play({ type: "play-card", cardNumber: "OP17-119" });
    const offered = game
      .legalActions()
      .filter((action) => action.type === "resolve-effect")
      .map((action) => action.optionId)
      .sort();
    expect(offered).toEqual(["done", "kyo", "limejuice"]);

    game.play({ type: "resolve-effect", optionId: "kyo" });
    expect(game.state.players.p2.board.map((card) => card.instanceId)).toEqual([
      "franky",
      "limejuice",
    ]);
  });
});
