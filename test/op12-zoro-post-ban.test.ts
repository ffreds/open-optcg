import { describe, expect, it } from "vitest";
import { deckManifests, deckShelf, loadDeck } from "@one-piece-sim/decks";

import { character, covers, instance, scenario } from "./support/index.js";

const LIST = "(Green) Roronoa Zoro - OP17 Post-Ban List";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

describe("the Green Zoro OP17 post-ban list", () => {
  it("is a legal 50 under the OP12-020 Leader, shelved under Community", () => {
    expect(loadDeck(LIST)).toHaveLength(50);
    expect(deckManifests[LIST]?.leader).toBe("OP12-020");
    expect(deckShelf(LIST)).toBe("tournament");
  });
});

describe("OP13-037 Roronoa Zoro", () => {
  covers("OP13-037", "[On Play]");

  it("sets two DON!! active under the Straw Hat Crew OP12-020 Leader", () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op13-037-on-play")
      .atTurn(6, { active: "p1" })
      .bareTable()
      .withDonDeck("p1", 4)
      .withHand("p1", [instance("zoro", "OP13-037")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP13-037" });

    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "zoro",
    ]);
    expect(game.state.players.p1.activeDon).toHaveLength(4);
    expect(game.state.players.p1.restedDon).toHaveLength(2);
  });

  it("does nothing under a Leader that is neither {FILM} nor {Straw Hat Crew}", () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op13-037-on-play-gate")
      .atTurn(6, { active: "p1" })
      .withLeader("p1", "OP14-020")
      .bareTable()
      .withDonDeck("p1", 4)
      .withHand("p1", [instance("zoro", "OP13-037")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP13-037" });

    expect(game.state.players.p1.activeDon).toHaveLength(2);
    expect(game.state.players.p1.restedDon).toHaveLength(4);
  });

  covers("OP13-037", "[End of Your Turn]");

  it("sets itself active at the end of its controller's turn", () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op13-037-end-of-turn")
      .atTurn(6, { active: "p1" })
      .bareTable()
      .withBoard("p1", [character("zoro", "OP13-037", { rested: true })])
      .build();

    while (game.state.activePlayer === "p1") game.pass();

    expect(game.state.activePlayer).toBe("p2");
    expect(
      game.state.players.p1.board.find((card) => card.instanceId === "zoro")
        ?.rested,
    ).toBe(false);
  });
});
