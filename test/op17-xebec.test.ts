import { describe, expect, it } from "vitest";
import { hasCardType, requireKnownCard } from "@one-piece-sim/cards";
import {
  loadDeck,
  requireSupportedDeck,
  resolveDeck,
} from "@one-piece-sim/decks";
import {
  applyAction,
  createGame,
  getLegalActions,
  type GameState,
} from "@one-piece-sim/engine-core";
import { character, instance, scenario } from "./support/index.js";

const DECK = "(Blue) Rocks.D.Xebec - Official Feature Deck";

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

describe("OP-17 Blue Rocks D. Xebec deck list", () => {
  it("loads the 50-card official feature list", () => {
    const manifest = requireSupportedDeck(DECK);
    expect(manifest.leader).toBe("OP17-039");
    expect(loadDeck(DECK)).toHaveLength(50);
  });

  it("puts all 50 of its slots on {Rocks Pirates}, which is the Leader's hit rate", () => {
    const manifest = requireSupportedDeck(DECK);
    const tribal = Object.entries(manifest.cards)
      .filter(([cardNumber]) => hasCardType(cardNumber, "Rocks Pirates"))
      .reduce((total, [, quantity]) => total + quantity, 0);
    expect(tribal).toBe(50);
  });

  it("leaves every Character in the list without a printed Counter, which is the deck's real cost", () => {
    const manifest = requireSupportedDeck(DECK);
    const characters = Object.keys(manifest.cards).filter(
      (cardNumber) => requireKnownCard(cardNumber).category === "character",
    );
    expect(characters.length).toBeGreaterThan(0);
    expect(
      characters.filter(
        (cardNumber) => requireKnownCard(cardNumber).counter !== null,
      ),
    ).toEqual([]);
  });
});

describe("OP08-051 Buckin", () => {
  it("is not a {Rocks Pirates} card, despite reading like one", () => {
    expect(requireKnownCard("OP08-051").types).toEqual([
      "Former Rocks Pirates",
    ]);
    expect(hasCardType("OP08-051", "Rocks Pirates")).toBe(false);
    expect(hasCardType("OP08-051", "Former Rocks Pirates")).toBe(true);
  });

  it("OP08-051:boundary resolves its On Play to nothing with no [Edward Weevil] on the board", () => {
    const game = scenario()
      .decks(DECK, "(Red) Monkey.D.Luffy - Starter Deck 31")
      .seed("op08-051-boundary")
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("buckin", "OP08-051")])
      .withBoard("p1", [character("stussy", "OP17-054")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP08-051" });

    expect(effectOptions(game.state)).toEqual([]);
    expect(game.state.pendingEffect).toBeNull();
    expect(
      game.state.players.p1.board.map((card) => card.cardNumber).sort(),
    ).toEqual(["OP08-051", "OP17-054"]);
  });
});

describe("the deck plays a full game against the format", () => {
  it("full-game-smoke reaches a result against ST31 without an illegal state", () => {
    let state = createGame({
      gameId: "op17-xebec-smoke",
      p1: resolveDeck(DECK),
      p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      seed: "op17-xebec-smoke",
    });
    for (let step = 0; step < 4_000 && state.phase !== "finished"; step += 1) {
      const legal = getLegalActions(state, state.activePlayer);
      expect(legal.length, `no legal action in ${state.phase}`).toBeGreaterThan(
        0,
      );
      state = applyAction(state, {
        ...legal[0]!,
        revision: state.revision,
      }).state;
    }
    expect(state.phase).toBe("finished");
  });
});
