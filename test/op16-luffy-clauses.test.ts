import { describe, expect, it } from "vitest";
import { currentPower } from "@one-piece-sim/engine-core";

import { character, covers, instance, scenario } from "./support/index.js";

const DECK = "(Green/Blue) Monkey.D.Luffy - Official Feature Deck";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

function luffy() {
  return scenario().decks(DECK, OPPONENT).atTurn(9, { active: "p1" });
}

function defending(seed: string) {
  return scenario()
    .decks(OPPONENT, DECK)
    .seed(seed)
    .atTurn(9, { active: "p1" })
    .bareTable();
}

describe("OP16-034 Monkey.D.Luffy", () => {
  covers("OP16-034", "[Your Turn]");

  it("counts itself when it is the only Character", () => {
    const game = luffy()
      .bareTable()
      .withBoard("p1", [character("luffy", "OP16-034")])
      .withGivenDon("p1", "luffy", 1)
      .build();

    expect(currentPower(game.state, "p1", "luffy", false)).toBe(1000);
  });

  it("counts names, not bodies, so a duplicate adds nothing", () => {
    const distinct = luffy()
      .bareTable()
      .withBoard("p1", [
        character("luffy", "OP16-034"),
        character("mr1", "OP16-054"),
        character("mr2", "OP16-055"),
      ])
      .withGivenDon("p1", "luffy", 1)
      .build();
    const duplicated = luffy()
      .bareTable()
      .withBoard("p1", [
        character("luffy", "OP16-034"),
        character("luffy-2", "OP16-034"),
        character("luffy-3", "OP16-034"),
      ])
      .withGivenDon("p1", "luffy", 1)
      .build();

    expect(currentPower(distinct.state, "p1", "luffy", false)).toBe(3000);
    expect(currentPower(duplicated.state, "p1", "luffy", false)).toBe(1000);
  });

  it("stays at printed power with no DON!! attached", () => {
    const game = luffy()
      .bareTable()
      .withBoard("p1", [
        character("luffy", "OP16-034"),
        character("mr1", "OP16-054"),
      ])
      .build();

    expect(currentPower(game.state, "p1", "luffy", false)).toBe(0);
  });

  covers("OP16-034", "[On Play]");

  it("digs 3 and adds one Impel Down card to hand, bottoming the rest", () => {
    const game = luffy()
      .bareTable()
      .withHand("p1", [instance("luffy", "OP16-034")])
      .withDon("p1", { active: 1 })
      .withDeckTop("p1", [
        instance("dug-a", "OP16-055"),
        instance("dug-b", "OP16-042"),
        instance("dug-c", "OP16-054"),
      ])
      .build();

    game.play({ type: "play-card", cardInstanceId: "luffy" });
    game.play({ summary: "Add Prisoner of Impel Down to hand" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "dug-b",
    );
    expect(
      game.state.players.p1.deck.slice(-2).map((card) => card.instanceId),
    ).toEqual(expect.arrayContaining(["dug-a", "dug-c"]));
    expect(game.state.players.p1.trash).toHaveLength(0);
  });
});

describe("OP16-054 Mr.1(Daz.Bonez) and OP16-055 Mr.2.Bon.Kurei(Bentham)", () => {
  covers("OP16-054", "[On Play]");
  covers("OP16-055", "[On Play]");

  it.each(["OP16-054", "OP16-055"])("%s draws 1 when it is played", (card) => {
    const game = luffy()
      .bareTable()
      .withHand("p1", [instance("body", card)])
      .withDon("p1", { active: 2 })
      .withDeckTop("p1", [instance("drawn", "OP16-042")])
      .build();

    game.play({ type: "play-card", cardInstanceId: "body" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "drawn",
    ]);
  });
});

describe("OP16-027 Jinbe", () => {
  covers("OP16-027", "static");

  it("gains +2000 with a DON!! attached, on either player's turn", () => {
    const own = luffy()
      .bareTable()
      .withBoard("p1", [character("jinbe", "OP16-027")])
      .withGivenDon("p1", "jinbe", 1)
      .build();
    const opponents = scenario()
      .decks(DECK, OPPONENT)
      .atTurn(10, { active: "p2" })
      .bareTable()
      .withBoard("p1", [character("jinbe", "OP16-027")])
      .withGivenDon("p1", "jinbe", 1)
      .build();

    expect(currentPower(own.state, "p1", "jinbe", false)).toBe(4000);
    expect(currentPower(opponents.state, "p1", "jinbe", false)).toBe(4000);
  });

  it("stays at printed power with no DON!! attached", () => {
    const game = luffy()
      .bareTable()
      .withBoard("p1", [character("jinbe", "OP16-027")])
      .build();

    expect(currentPower(game.state, "p1", "jinbe", false)).toBe(2000);
  });
});

describe("OP02-068 Gum-Gum Rain", () => {
  covers("OP02-068", "[Counter]");

  it("trashes a card from hand for +3000 on the defending Leader", () => {
    const game = defending("op02-068-counter")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withHand("p2", [
        instance("rain", "OP02-068"),
        instance("fodder", "OP16-042"),
      ])
      .withDon("p2", { active: 0 })
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    game.pass();
    game.play({ type: "activate-counter-event", eventInstanceId: "rain" });
    game.play({ type: "resolve-effect", optionId: "fodder" });

    expect(game.state.activeAttack?.counterPower).toBe(3000);
    expect(game.state.players.p2.trash.map((card) => card.cardNumber)).toEqual(
      expect.arrayContaining(["OP02-068", "OP16-042"]),
    );
  });

  covers("OP02-068", "[Trigger]");

  it("returns a cost-2 Character to hand off its Life Trigger", () => {
    const game = defending("op02-068-trigger")
      .withBoard("p1", [character("target", "OP16-055", { playedTurn: 1 })])
      .withLife("p2", [instance("life-trigger", "OP02-068")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    game.pass();
    game.pass();
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });

    expect(game.state.players.p1.board).toHaveLength(0);
    expect(game.state.players.p1.hand.map((card) => card.cardNumber)).toContain(
      "OP16-055",
    );
  });
});

describe("OP11-061 Gum-Gum Jet Culverin", () => {
  covers("OP11-061", "[Trigger]");

  it("bottom-decks a cost-1 Character but is not offered a cost-2 one", () => {
    const game = defending("op11-061-trigger")
      .withBoard("p1", [
        character("cheap", "OP16-034", { playedTurn: 1 }),
        // Two cost-1 targets prevent single-candidate auto-resolve from skipping the choice.
        character("cheap-2", "OP16-034", { playedTurn: 1 }),
        character("dear", "OP16-055", { playedTurn: 1 }),
      ])
      .withLife("p2", [instance("life-trigger", "OP11-061")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    game.pass();
    game.pass();

    const offered = game
      .legalActions("p2")
      .filter((action) => action.type === "resolve-trigger")
      .map((action) => action.optionId);
    expect(offered).toContain("cheap");
    expect(offered).toContain("cheap-2");
    expect(offered).not.toContain("dear");

    game.play({ type: "resolve-trigger", optionId: "cheap" });

    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "cheap-2",
      "dear",
    ]);
    expect(game.state.players.p1.deck.at(-1)?.instanceId).toBe("cheap");
  });
});

describe("OP16-038 Let's Go!! To the Navy Headquarters!!", () => {
  it("is not offered as a Counter while a Character is the target", () => {
    const game = defending("op16-038-counter-character")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withBoard("p2", [character("body", "OP16-026")])
      .withHand("p2", [instance("event", "OP16-038")])
      .withActiveAttack(
        {
          attackerPlayerId: "p1",
          defenderPlayerId: "p2",
          attackerInstanceId: "attacker",
          targetInstanceId: "body",
          attackPower: 6000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    expect(
      game
        .legalActions()
        .find((action) => action.type === "activate-counter-event"),
    ).toBeUndefined();
  });
});

describe("OP13-040 I Know You're Strong...", () => {
  covers("OP13-040", "[Counter]");

  it("pays one DON!! for +3000 on the defending Leader", () => {
    const game = defending("op13-040-counter")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withHand("p2", [instance("event", "OP13-040")])
      .build();
    const activeBefore = game.state.players.p2.activeDon.length;

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    game.pass();
    game.play({ type: "activate-counter-event", eventInstanceId: "event" });

    expect(game.state.activeAttack?.counterPower).toBe(3000);
    expect(game.state.players.p2.activeDon).toHaveLength(activeBefore - 1);
    expect(game.state.players.p2.restedDon).toHaveLength(1);
    expect(game.state.players.p2.trash.map((card) => card.cardNumber)).toEqual([
      "OP13-040",
    ]);
  });

  it("is not offered while a Character is the card being attacked", () => {
    const game = defending("op13-040-counter-character")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withBoard("p2", [character("body", "OP16-026")])
      .withHand("p2", [instance("event", "OP13-040")])
      .withActiveAttack(
        {
          attackerPlayerId: "p1",
          defenderPlayerId: "p2",
          attackerInstanceId: "attacker",
          targetInstanceId: "body",
          attackPower: 6000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    expect(
      game
        .legalActions()
        .find((action) => action.type === "activate-counter-event"),
    ).toBeUndefined();

    const atLeader = defending("op13-040-counter-leader")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withBoard("p2", [character("body", "OP16-026")])
      .withHand("p2", [instance("event", "OP13-040")])
      .withActiveAttack(
        {
          attackerPlayerId: "p1",
          defenderPlayerId: "p2",
          attackerInstanceId: "attacker",
          targetInstanceId: "p2-leader",
          attackPower: 6000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    expect(
      atLeader.action({ type: "activate-counter-event" }).summary,
    ).toContain("+3000");
  });
});
