import { describe, expect, it } from "vitest";
import { currentPower, observe } from "@one-piece-sim/engine-core";
import { character, covers, instance, scenario } from "./support/index.js";

describe("[Opponent's Turn] governs every clause it prefixes", () => {
  covers("ST31-003", "[Opponent's Turn]");

  const brook = (turn: number, active: "p1" | "p2") =>
    scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed(`brook-${active}-turn`)
      .atTurn(turn, { active })
      .bareTable()
      .withBoard("p1", [character("brook", "ST31-003")])
      .withGivenDon("p1", "p1-leader", 3)
      .build();

  it("gives Brook [Blocker] and +3000 while its controller is defending", () => {
    const game = brook(4, "p2");

    const seen = observe(game.state, "p1").self.board[0];
    expect(seen?.blocker).toBe(true);
    expect(currentPower(game.state, "p1", "brook")).toBe(6000);
  });

  it("withholds both halves on its controller's own turn", () => {
    const game = brook(5, "p1");

    const seen = observe(game.state, "p1").self.board[0];
    expect(seen?.blocker).toBe(false);
    expect(currentPower(game.state, "p1", "brook")).toBe(3000);
  });

  it("withholds both halves below 3 given DON!!, defending or not", () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("brook-two-don")
      .atTurn(4, { active: "p2" })
      .bareTable()
      .withBoard("p1", [character("brook", "ST31-003")])
      .withGivenDon("p1", "p1-leader", 2)
      .build();

    expect(observe(game.state, "p1").self.board[0]?.blocker).toBe(false);
    expect(currentPower(game.state, "p1", "brook")).toBe(3000);
  });
});

describe("[Once Per Turn] is per copy, not per card number", () => {
  covers("OP11-012", "[Your Turn]");

  const table = (frankys: number) =>
    scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed(`franky-${frankys}`)
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("attacker", "OP11-003"),
        ...Array.from({ length: frankys }, (_, index) =>
          character(`franky-${index}`, "OP11-012"),
        ),
      ])
      .withHand("p2", [
        instance("kick-1", "OP04-016"),
        instance("kick-2", "OP04-016"),
        instance("fodder-1", "OP11-003"),
        instance("fodder-2", "OP11-009"),
      ])
      .withLife("p2", [instance("p2-life", "OP01-016")])
      .build();

  const counterTwice = (game: ReturnType<typeof table>) => {
    game.pass();
    for (const [event, fodder] of [
      ["kick-1", "fodder-1"],
      ["kick-2", "fodder-2"],
    ]) {
      game.play({ type: "activate-counter-event", eventInstanceId: event });
      game.play({ type: "resolve-effect", optionId: fodder });
      while (game.state.pendingEffect) {
        game.play({ type: "resolve-effect" });
      }
    }
  };

  it("gives one Franky +2000 once across two opposing Events", () => {
    const game = table(1);
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    counterTwice(game);

    expect(currentPower(game.state, "p1", "attacker")).toBe(8000);
  });

  it("gives two Frankys +2000 each, one per copy", () => {
    const game = table(2);
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    counterTwice(game);

    expect(currentPower(game.state, "p1", "attacker")).toBe(10_000);
    expect(currentPower(game.state, "p1", "franky-0")).toBe(8000);
    expect(currentPower(game.state, "p1", "franky-1")).toBe(8000);
  });
});

describe("OP10-036 refunds once per copy", () => {
  covers("OP10-036", "[Your Turn]");

  const resting = (peronas: number) =>
    scenario()
      .decks(
        "(Green) Roronoa Zoro - Starter Deck 32",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed(`perona-${peronas}`)
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withBoard(
        "p1",
        Array.from({ length: peronas }, (_, index) =>
          character(`perona-${index}`, "OP10-036"),
        ),
      )
      .withHand("p1", [instance("rayleigh", "ST32-004")])
      .withBoard("p2", [
        character("brook", "ST31-003"),
        character("luffy", "ST23-004"),
      ])
      .withDon("p1", { rested: 3 })
      .build();

  const activeAfterRayleigh = (peronas: number): number => {
    const game = resting(peronas);
    game.play({ type: "play-card", cardNumber: "ST32-004" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
    expect(
      game.state.players.p2.board.filter((card) => card.rested),
    ).toHaveLength(2);
    return game.state.players.p1.activeDon.length;
  };

  it("refunds nothing with no Perona on the field", () => {
    expect(activeAfterRayleigh(0)).toBe(3);
  });

  it("refunds one DON!! for one Perona", () => {
    expect(activeAfterRayleigh(1)).toBe(4);
  });

  it("refunds one DON!! per Perona, not one for the pair", () => {
    expect(activeAfterRayleigh(2)).toBe(5);
  });
});

describe("OP12-040's draw reads the type of the card that trashed", () => {
  covers("OP12-040", "static");

  const countering = (event: string) =>
    scenario()
      .decks(
        "(Blue) Kuzan - Starter Deck 33",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed(`kuzan-${event}`)
      .atTurn(6, { active: "p2" })
      .bareTable()
      .withBoard("p2", [character("attacker", "OP11-003")])
      .withHand("p1", [
        instance("event", event),
        instance("fodder", "OP12-045"),
      ])
      .withDeckTop("p1", [instance("drawn", "OP12-052")])
      .withLife("p1", [instance("p1-life", "OP12-050")])
      .build();

  it("draws for a {Navy} Event", () => {
    const game = countering("OP12-057");
    game.play({ type: "attack", attackerInstanceId: "attacker" });
    game.pass();
    game.play({ type: "activate-counter-event", eventInstanceId: "event" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "drawn",
    );
  });

  it("does not draw for an Event outside the {Navy} type", () => {
    const game = countering("OP13-076");
    game.play({ type: "attack", attackerInstanceId: "attacker" });
    game.pass();
    game.play({ type: "activate-counter-event", eventInstanceId: "event" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(
      game.state.players.p1.hand.map((card) => card.instanceId),
    ).not.toContain("drawn");
  });
});
