import { describe, expect, it } from "vitest";
import { hasKeyword } from "@one-piece-sim/engine-core";

import { character, covers, instance, scenario } from "./support/index.js";

const TEACH = "(Black/Yellow) Marshall.D.Teach - Official Feature Deck";
const YAMATO = "(Black) Yamato - Official Feature Deck";

// CR 3-1-6: a Character that leaves the field returns as a new card, so a negation put on its earlier copy does not follow it back.
describe("a negated Character that is K.O.'d and played again", () => {
  covers("OP16-096", "[Unblockable]");

  it("keeps its [Unblockable] once it comes back from the trash", () => {
    const game = scenario()
      .decks(TEACH, YAMATO)
      .seed("op16-096-negation-zone")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("teach", "OP09-093")])
      .withDeckTop("p2", [instance("draw", "OP16-088")])
      .withBoard("p1", [character("shiryu", "OP16-108", { playedTurn: 1 })])
      .withBoard("p2", [
        character("yamato", "OP16-096", { rested: true }),
        character("six", "OP16-098", { playedTurn: 1 }),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP09-093" });
    game.play({ type: "activate-main", sourceCardNumber: "OP09-093" });
    game.play({ type: "resolve-effect", optionId: "p2-leader" });
    game.play({ type: "resolve-effect", optionId: "yamato" });
    game.play({ type: "resolve-effect", optionId: "done" });
    expect(hasKeyword(game.state, "p2", "yamato", "Unblockable")).toBe(false);

    game.play({
      type: "attack",
      attackerInstanceId: "shiryu",
      targetInstanceId: "yamato",
    });
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }
    expect(
      game.state.players.p2.trash.map((card) => card.instanceId),
    ).toContain("yamato");

    game.pass();
    expect(game.state.turnPlayerId).toBe("p2");
    game.play({ type: "activate-main", sourceInstanceId: "six" });
    while (game.state.pendingEffect) {
      const pick = game
        .legalActions()
        .find(
          (action) =>
            action.type === "resolve-effect" &&
            ["apply", "yamato"].includes(
              (action as { optionId?: string }).optionId ?? "",
            ),
        );
      game.submit(pick!);
    }

    expect(game.state.players.p2.board.map((card) => card.instanceId)).toEqual([
      "yamato",
    ]);
    expect(hasKeyword(game.state, "p2", "yamato", "Unblockable")).toBe(true);

    game.play({
      type: "attack",
      attackerInstanceId: "yamato",
      targetInstanceId: "p1-leader",
    });
    expect(game.legalActions().some((action) => action.type === "block")).toBe(
      false,
    );
  });
});
