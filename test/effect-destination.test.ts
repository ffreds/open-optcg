import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, instance, scenario } from "./support/index.js";

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;

const DECK = "(Red/Green) Luffy & Ace - Starter Deck 30";
const SABO = "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const BONNEY = "(Red/Yellow) Jewelry Bonney - Official Feature Deck";
const LUCY = "(Red/Blue) Lucy - Official Feature Deck";

const DECK_TOP = [
  instance("sunny", "ST31-005"),
  instance("luffy4", "OP12-015"),
  instance("luffy5", "ST21-014"),
];

function search(searcher: string) {
  const game = scenario()
    .decks(DECK, OPPONENT)
    .seed("effect-destination")
    .atTurn(9, { active: "p1" })
    .bareTable()
    .withHand("p1", [instance("searcher", searcher)])
    .withDeckTop("p1", DECK_TOP)
    .build();
  game.play({ type: "play-card", cardInstanceId: "searcher" });
  return observe(game.state, "p1").legalActions.filter(
    (action): action is EffectAction => action.type === "resolve-effect",
  );
}

describe("resolve-effect destination", () => {
  it("reports the hand for an imperative search, and nothing for declining it", () => {
    const actions = search("OP01-016");

    expect(actions.map((action) => action.effectKind)).toEqual(
      Array.from({ length: 4 }, () => "search-top-five"),
    );
    const byOption = new Map(
      actions.map((action) => [action.optionId, action.destination]),
    );
    expect(byOption.get("search-select:luffy5")).toEqual({
      zone: "hand",
      player: "self",
    });
    expect(byOption.get("search-select:skip")).toBeUndefined();
  });

  it("reports the hand for the same clause written in the mechanic DSL", () => {
    const actions = search("EB02-017");

    const named = actions.filter((action) => action.option.kind === "card");
    expect(named.length).toBeGreaterThan(1);
    for (const action of named) {
      expect(action.effectKind).toBe("mechanic-choice");
      expect(action.option.kind === "card" && action.option.zone).toBe("deck");
      expect(action.destination).toEqual({ zone: "hand", player: "self" });
    }
  });

  it("reports the trash for the same choice shape pointed the other way", () => {
    const game = scenario()
      .decks(SABO, OPPONENT)
      .seed("effect-destination-discard")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("sanji", "OP17-082"),
        instance("cheap", "OP17-086"),
        instance("dear", "OP17-081"),
      ])
      .withDraw("p1", 2)
      .build();
    game.play({ type: "play-card", cardInstanceId: "sanji" });
    const discards = observe(game.state, "p1").legalActions.filter(
      (action): action is EffectAction => action.type === "resolve-effect",
    );

    expect(discards.length).toBeGreaterThan(1);
    for (const action of discards) {
      expect(action.effectKind).toBe("mechanic-choice");
      expect(action.destination).toEqual({ zone: "trash", player: "self" });
    }
  });

  it("names the trash for the card that pays a hand cost", () => {
    const game = scenario()
      .decks(BONNEY, OPPONENT)
      .seed("effect-destination-hand-cost")
      .atTurn(13, { active: "p1" })
      .withLife("p1", 1)
      .withHand("p1", [
        instance("kuma", "OP12-119"),
        instance("fatty", "EB04-061"),
        instance("counter", "OP07-107"),
      ])
      .build();
    game.play({ type: "play-card", cardInstanceId: "kuma" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    const payers = observe(game.state, "p1").legalActions.filter(
      (action): action is EffectAction => action.type === "resolve-effect",
    );

    expect(payers.length).toBeGreaterThan(1);
    for (const action of payers) {
      expect(action.destination).toEqual({ zone: "trash", player: "self" });
    }
  });

  it("names the trash when the payoff counts the cards rather than reading them", () => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed("effect-destination-per-card")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("event-1", "OP12-039"),
        instance("event-2", "OP12-039"),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    const pitches = observe(game.state, "p1").legalActions.filter(
      (action): action is EffectAction =>
        action.type === "resolve-effect" && action.option.kind === "card",
    );

    expect(pitches.length).toBe(2);
    for (const action of pitches) {
      expect(action.destination).toEqual({ zone: "trash", player: "self" });
    }
  });

  it("says nothing about a choice that is about more than the move", () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("effect-destination-replacement")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("a", "OP01-016", { playedTurn: 1 }),
        character("b", "EB02-017", { playedTurn: 1 }),
        character("c", "EB04-002", { playedTurn: 1 }),
        character("d", "ST31-001", { playedTurn: 1 }),
        character("e", "P-135", { playedTurn: 1 }),
      ])
      .withHand("p1", [instance("incoming", "OP12-015")])
      .build();
    game.play({ type: "play-card", cardInstanceId: "incoming" });
    const actions = observe(game.state, "p1").legalActions.filter(
      (action): action is EffectAction => action.type === "resolve-effect",
    );

    expect(actions.map((action) => action.effectKind)).toEqual(
      Array.from({ length: 5 }, () => "character-area-replacement"),
    );
    for (const action of actions) {
      expect(action.destination).toBeUndefined();
    }
  });
});
