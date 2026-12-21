import { describe, expect, it } from "vitest";
import {
  createGame,
  createOnKoResult,
  hasOnPlayHandler,
  onPlayHandlerCards,
} from "@one-piece-sim/engine-core";
import { resolveDeck } from "@one-piece-sim/decks";

import { getMechanicSignalInvocations } from "../packages/engine-core/src/card-mechanics.js";

import { character, covers, instance, scenario } from "./support/index.js";

describe("[On Play] across play paths", () => {
  covers("ST21-015", "[On K.O.]");

  it("fires an imperative clause for a card an effect put on the field", () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("on-play-dispatch")
      .atTurn(3, { active: "p1" })
      .withBoard("p1", [character("zoro", "ST21-015")])
      .withHand("p1", [instance("sanji", "ST31-001")])
      .build();

    const deckBefore = game.state.players.p1.deck.length;
    const koResult = createOnKoResult(
      game.state,
      "p1",
      { instanceId: "zoro", cardNumber: "ST21-015" },
      "p1",
    );
    game.state.pendingEffect = koResult.pending;
    game.play({ type: "resolve-effect", optionId: "sanji" });

    expect(
      game.state.players.p1.board.map((entry) => entry.cardNumber),
    ).toContain("ST31-001");
    expect(game.state.players.p1.deck.length).toBe(deckBefore - 1);
  });

  it("reaches every imperative clause from a card-played signal", () => {
    const state = createGame({
      gameId: "on-play-dispatch-registry",
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      seed: "registry",
    });
    const unreachable = onPlayHandlerCards().filter((cardNumber) => {
      const invocations = getMechanicSignalInvocations(state, [
        {
          kind: "card-played",
          card: { instanceId: `probe-${cardNumber}`, cardNumber },
          playerId: "p1",
        },
      ]);
      return !invocations.some((invocation) => !("program" in invocation));
    });

    expect(unreachable).toEqual([]);
    expect(onPlayHandlerCards().every(hasOnPlayHandler)).toBe(true);
  });

  it("keeps the nested [On Play] with the player whose card it is", () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("nested-on-play-chooser")
      .atTurn(4, { active: "p2" })
      .withBoard("p1", [character("zoro", "ST21-015")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withHand("p1", [
        instance("sanji", "ST31-001"),
        instance("jinbe", "ST31-002"),
        instance("brook", "ST31-003"),
      ])
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "zoro",
          attackPower: 6000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    game.play({ type: "pass" });
    expect(game.state.pendingEffect?.playerId).toBe("p1");
    expect(game.state.activePlayer).toBe("p1");

    game.play({ type: "resolve-effect", optionId: "sanji" });

    expect(game.state.pendingEffect?.kind).toBe("free-play");
    expect(game.state.pendingEffect?.playerId).toBe("p1");
    expect(game.state.activePlayer).toBe("p1");
    expect(game.summaries("p1")).toContain("Play Jinbe for free");
    expect(game.legalActions("p2")).toEqual([]);

    game.play({ type: "resolve-effect", optionId: "brook" });
    expect(game.state.activePlayer).toBe("p2");
    expect(game.state.phase).toBe("main");
  });
});
