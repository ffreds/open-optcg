import { describe, expect, it } from "vitest";

import {
  character,
  copies,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

const P1 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const P2 = "(Green) Roronoa Zoro - Starter Deck 32";

const ids = (cards: readonly { instanceId: string }[]) =>
  cards.map((card) => card.instanceId);

const pendingSource = (game: Game) =>
  game.state.pendingEffect && "sourceCardNumber" in game.state.pendingEffect
    ? game.state.pendingEffect.sourceCardNumber
    : undefined;

describe("effect damage from several queued [On K.O.]s", () => {
  // Regression for PENDING_TRIGGER_ALREADY_OPEN when OP08-119 K.O.s multiple EB03-055 Robins at once.
  it("answers each damage's [Trigger] before the next Robin resolves", () => {
    const game = scenario()
      .decks(P1, P2)
      .seed("training-robin-damage")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withBoard("p1", [character("pair", "OP08-119")])
      .withBoard("p2", [
        character("robin-a", "EB03-055", { rested: true }),
        character("robin-b", "EB03-055", { rested: true }),
      ])
      .withDeckTop("p1", [instance("trigger-a", "EB03-020")])
      .withLife("p1", [instance("trigger-b", "EB03-020")])
      .withLife("p2", copies(3, "FIX-001", "p2-life"))
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "pair",
      targetInstanceId: "p2-leader",
    });
    let guard = 0;
    while (pendingSource(game) === "OP08-119") {
      if (guard++ > 30) throw new Error("Kaido & Linlin never settled");
      game.play({ type: "resolve-effect" });
    }
    expect(ids(game.state.players.p2.trash)).toEqual(
      expect.arrayContaining(["robin-a", "robin-b"]),
    );

    expect(pendingSource(game)).toBe("EB03-055");
    game.play({ type: "resolve-effect", optionId: "apply" });
    expect(game.state.phase).toBe("trigger");
    expect(game.player).toBe("p1");
    expect(game.state.pendingEffect).toBeNull();
    game.play({ type: "resolve-trigger", optionId: "activate" });
    while (pendingSource(game) === "EB03-020") {
      game.play({ type: "resolve-effect" });
    }
    expect(ids(game.state.players.p1.trash)).toContain("trigger-a");

    expect(pendingSource(game)).toBe("EB03-055");
    expect(game.player).toBe("p2");
    game.play({ type: "resolve-effect", optionId: "apply" });
    expect(game.state.phase).toBe("trigger");
    game.play({ type: "resolve-trigger", optionId: "activate" });
    while (pendingSource(game) === "EB03-020") {
      game.play({ type: "resolve-effect" });
    }
    expect(ids(game.state.players.p1.trash)).toContain("trigger-b");
    expect(game.state.players.p1.life).toHaveLength(0);
    expect(game.state.pendingTrigger).toBeNull();
  });
});

describe("an [Activate: Main] whose only question is its own cost", () => {
  // Regression for 1,500-action infinite loop when declining a 'You may' activation cost left the ability reusable.
  const activations = (game: Game) =>
    game
      .legalActions()
      .filter((action) => action.type === "activate-main")
      .map((action) => action.sourceInstanceId);

  it("OP11-070 Charlotte Pudding pays on activation and is not offered again", () => {
    const game = scenario()
      .decks(P1, P2)
      .seed("training-pudding-loop")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("pudding-a", "OP11-070"),
        character("pudding-b", "OP11-070"),
      ])
      .build();
    const fieldDon = () =>
      game.state.players.p1.activeDon.length +
      game.state.players.p1.restedDon.length;
    const fieldBefore = fieldDon();
    expect(activations(game)).toEqual(["pudding-a", "pudding-b"]);

    game.play({ type: "activate-main", sourceInstanceId: "pudding-a" });
    expect(
      game
        .legalActions()
        .filter((action) => action.type === "resolve-effect")
        .map((action) => action.optionId),
    ).not.toContain("skip");
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(fieldDon()).toBe(fieldBefore - 1);
    expect(
      game.state.players.p1.board.find(
        (card) => card.instanceId === "pudding-a",
      )?.rested,
    ).toBe(true);
    expect(activations(game)).toEqual(["pudding-b"]);
  });

  it("EB03-016 Kouzuki Hiyori trashes itself on activation", () => {
    const game = scenario()
      .decks(P1, P2)
      .seed("training-hiyori-loop")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withLeader("p1", "OP16-079")
      .withBoard("p1", [character("hiyori", "EB03-016")])
      .withDon("p1", { rested: 1 })
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "hiyori" });
    expect(game.state.pendingEffect).toBeNull();
    expect(ids(game.state.players.p1.trash)).toContain("hiyori");
    expect(game.state.players.p1.leaderAttachedDon).toHaveLength(1);
    expect(activations(game)).toEqual([]);
  });
});
