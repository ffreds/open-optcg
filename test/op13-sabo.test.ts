import { describe, expect, it } from "vitest";
import { requireKnownCard } from "@one-piece-sim/cards";
import { loadDeck, requireSupportedDeck } from "@one-piece-sim/decks";
import {
  currentPower,
  effectiveCost,
  hasKeyword,
} from "@one-piece-sim/engine-core";

import {
  character,
  copies,
  covers,
  instance,
  scenario,
} from "./support/index.js";

const DECK = "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10";

const table = (seed: string) =>
  scenario()
    .decks(DECK, "(Green) Roronoa Zoro - Starter Deck 32")
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable();

describe("OP15-088 Pirates Docking Six", () => {
  covers("OP15-088", "static", "[On Play]");

  it("sits on the board at 11 cost, six above its printed 5", () => {
    const game = table("op15-088-cost")
      .withBoard("p1", [character("docking", "OP15-088")])
      .build();

    expect(requireKnownCard("OP15-088").cost).toBe(5);
    expect(
      effectiveCost(game.state, "p1", game.state.players.p1.board[0]!),
    ).toBe(11);
  });

  it("mills 3 to bring a 2-cost Straw Hat back out of the trash", () => {
    const game = table("op15-088-on-play")
      .withHand("p1", [instance("docking", "OP15-088")])
      .withTrash("p1", [instance("zoro", "OP17-095")])
      .withDeckTop("p1", copies(3, "OP17-086", "milled"))
      .build();

    game.play({ type: "play-card", cardNumber: "OP15-088" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "zoro" });

    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual(
      expect.arrayContaining(["milled-1", "milled-2", "milled-3"]),
    );
    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual(
      expect.arrayContaining(["docking", "zoro"]),
    );
  });

  it("declining the trash-3 cost leaves the deck and the trash alone", () => {
    const game = table("op15-088-decline")
      .withHand("p1", [instance("docking", "OP15-088")])
      .withTrash("p1", [instance("zoro", "OP17-095")])
      .withDeckTop("p1", copies(3, "OP17-086", "kept"))
      .build();

    const deckBefore = game.state.players.p1.deck.length;
    game.play({ type: "play-card", cardNumber: "OP15-088" });
    game.play({ type: "resolve-effect", optionId: "skip" });

    expect(game.state.players.p1.deck).toHaveLength(deckBefore);
    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual([
      "zoro",
    ]);
  });

  it("offers the cost with nothing to bring back, and plays nothing", () => {
    const game = table("op15-088-empty-trash")
      .withHand("p1", [instance("docking", "OP15-088")])
      .withTrash("p1", [instance("too-big", "OP15-088")])
      .withDeckTop("p1", copies(3, "OP17-086", "milled"))
      .build();

    game.play({ type: "play-card", cardNumber: "OP15-088" });
    game.play({ type: "resolve-effect", optionId: "apply" });

    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual(
      expect.arrayContaining(["milled-1", "milled-2", "milled-3"]),
    );
    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "docking",
    ]);
  });
});

describe("OP15-094 Roronoa Zoro", () => {
  covers("OP15-094", "static", "[Blocker]");

  const opponentRemoval = (seed: string) =>
    table(seed)
      .withHand("p2", [instance("shanks", "OP16-006")])
      .withDeckTop("p2", copies(3, "ST32-005", "p2-deck"));

  it("trashes itself to save another Straw Hat from the opponent's removal", () => {
    const game = opponentRemoval("op15-094-save")
      .withBoard("p1", [
        character("zoro", "OP15-094"),
        character("nami", "OP17-086"),
      ])
      .build();

    game.pass();
    game.play({ type: "play-card", cardNumber: "OP16-006" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "nami" });

    const trade = game
      .legalActions()
      .find((action) => action.summary.includes("Trash Roronoa Zoro"));
    expect(trade, "Zoro's replacement should be offered").toBeDefined();
    game.submit(trade!);

    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "nami",
    ]);
    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual([
      "zoro",
    ]);
  });

  it("is not offered against removal aimed at himself", () => {
    const game = opponentRemoval("op15-094-self")
      .withBoard("p1", [character("zoro", "OP15-094")])
      .build();

    game.pass();
    game.play({ type: "play-card", cardNumber: "OP16-006" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "zoro" });

    expect(
      game
        .legalActions()
        .some((action) => action.summary.includes("Trash Roronoa Zoro")),
    ).toBe(false);
    expect(game.state.players.p1.board).toHaveLength(0);
  });

  it("is not offered for a Character outside {Straw Hat Crew}", () => {
    const game = opponentRemoval("op15-094-off-type")
      .withBoard("p1", [
        character("zoro", "OP15-094"),
        // ST32-001 lacks Straw Hat Crew type and is small enough for the removal to reach (deck's non-Straw-Hats are 6000/8000).
        character("kinemon", "ST32-001"),
      ])
      .build();

    game.pass();
    game.play({ type: "play-card", cardNumber: "OP16-006" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "kinemon" });

    expect(
      game
        .legalActions()
        .some((action) => action.summary.includes("Trash Roronoa Zoro")),
    ).toBe(false);
    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "zoro",
    ]);
  });

  it("is not offered against battle destruction, which is no effect at all", () => {
    const game = table("op15-094-battle")
      .atTurn(12, { active: "p2" })
      .withBoard("p1", [
        character("zoro", "OP15-094"),
        character("nami", "OP17-086", { rested: true }),
      ])
      .withBoard("p2", [character("attacker", "OP12-023")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "nami",
    });
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }

    expect(
      game
        .legalActions()
        .some((action) => action.summary.includes("Trash Roronoa Zoro")),
    ).toBe(false);
    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "zoro",
    ]);
  });

  it("blocks, which is the other half of what the singleton is for", () => {
    const game = table("op15-094-blocker")
      .withBoard("p1", [character("zoro", "OP15-094")])
      .build();

    expect(hasKeyword(game.state, "p1", "zoro", "Blocker")).toBe(true);
  });
});

describe("OP-17 Red/Black Sabo deck list", () => {
  it("loads as a legal 50 behind the OP13 Leader", () => {
    const manifest = requireSupportedDeck(DECK);
    expect(manifest.leader).toBe("OP13-004");
    expect(loadDeck(DECK)).toHaveLength(50);
  });

  it("is two colours, and every slot is playable under a Red/Black Leader", () => {
    const manifest = requireSupportedDeck(DECK);
    const leaderColors = requireKnownCard(manifest.leader).colors ?? [];
    expect([...leaderColors].sort()).toEqual(["Black", "Red"]);
    for (const cardNumber of Object.keys(manifest.cards)) {
      const colors = requireKnownCard(cardNumber).colors ?? [];
      expect(
        colors.some((color) => leaderColors.includes(color)),
        `${cardNumber} is ${colors.join("/")}`,
      ).toBe(true);
    }
  });

  it("answers both of its cost thresholds with the same giant", () => {
    const game = table("op13-sabo-thresholds")
      .withBoard("p1", [
        character("saul", "OP17-089"),
        character("robin", "OP17-087"),
      ])
      .withLife("p1", copies(5, "OP17-086", "life"))
      .withDon("p1", { active: 5, leaderAttached: 1 })
      .build();

    const state = game.state;
    expect(
      effectiveCost(state, "p1", state.players.p1.board[0]!),
    ).toBeGreaterThanOrEqual(12);

    expect(currentPower(state, "p1", "robin")).toBe(6000);
    expect(state.players.p1.life).toHaveLength(5);
    expect(currentPower(state, "p1", "p1-leader")).toBe(6000);
  });

  it("loses the Leader's aura, but not the Elbaph clauses, without a cost-8 body", () => {
    const game = table("op13-sabo-asymmetry")
      .withBoard("p1", [character("robin", "OP17-087")])
      .withBoard("p2", [character("their-saul", "OP17-089")])
      .withLife("p1", copies(5, "OP17-086", "life"))
      .withDon("p1", { active: 5, leaderAttached: 1 })
      .build();

    const state = game.state;
    expect(currentPower(state, "p1", "robin")).toBe(5000);
    expect(currentPower(state, "p1", "p1-leader")).toBe(5000);
  });
});
