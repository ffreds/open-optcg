import { describe, expect, it } from "vitest";
import { currentPower } from "@one-piece-sim/engine-core";
import {
  character,
  covers,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

const P1 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const P2 = "(Green) Roronoa Zoro - Starter Deck 32";

const table = (seed: string) =>
  scenario().decks(P1, P2).seed(seed).atTurn(11, { active: "p1" }).bareTable();

const defending = (seed: string) =>
  scenario().decks(P1, P2).seed(seed).atTurn(12, { active: "p2" }).bareTable();

const effectOptions = (game: Game): string[] =>
  game
    .legalActions()
    .flatMap((action) =>
      action.type === "resolve-effect" ? [action.optionId] : [],
    );

function drive(game: Game, ...picks: string[]) {
  const queue = [...picks];
  for (let guard = 0; guard < 40 && game.state.pendingEffect; guard++) {
    const options = effectOptions(game);
    const index = queue.findIndex((id) => options.includes(id));
    const pick =
      index >= 0
        ? queue.splice(index, 1)[0]!
        : options.includes("apply")
          ? "apply"
          : options[0]!;
    game.play({ type: "resolve-effect", optionId: pick });
  }
}

const attack = (game: Game, attackerInstanceId: string, target = "p2-leader") =>
  game.play({ type: "attack", attackerInstanceId, targetInstanceId: target });

const declineDefence = (game: Game) => {
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
};

const boardCard = (game: Game, player: "p1" | "p2", id: string) =>
  game.state.players[player].board.find((card) => card.instanceId === id);

const fromLife = (game: Game, attacker: string) => {
  attack(game, attacker);
  declineDefence(game);
  game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
};

describe('ST02-001 Eustass"Captain"Kid (Leader)', () => {
  covers("ST02-001", "[Activate: Main]");

  it("rests three DON!! and trashes a card to stand again, once per turn", () => {
    const game = table("st02-001-stand")
      .withLeader("p1", "ST02-001")
      .withRestedLeader("p1")
      .withHand("p1", [instance("fodder", "FIX-001")])
      .build();
    const active = game.state.players.p1.activeDon.length;

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    drive(game, "apply", "fodder");

    expect(game.state.players.p1.leaderRested).toBe(false);
    expect(game.state.players.p1.activeDon).toHaveLength(active - 3);
    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual([
      "fodder",
    ]);
    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "p1-leader",
        ),
    ).toBe(false);
  });

  it("is not offered with an empty hand", () => {
    const game = table("st02-001-empty-hand")
      .withLeader("p1", "ST02-001")
      .withRestedLeader("p1")
      .build();

    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "p1-leader",
        ),
    ).toBe(false);
  });
});

describe("ST02-003 Urouge", () => {
  covers("ST02-003", "static");

  it("is 6000 with DON!! x1 and three Characters, itself included", () => {
    const game = table("st02-003-three")
      .withBoard("p1", [
        character("urouge", "ST02-003"),
        character("a", "FIX-001"),
        character("b", "FIX-001"),
      ])
      .withGivenDon("p1", "urouge", 1)
      .build();

    expect(currentPower(game.state, "p1", "urouge")).toBe(6_000);
  });

  it("stays 4000 with only two Characters", () => {
    const game = table("st02-003-two")
      .withBoard("p1", [
        character("urouge", "ST02-003"),
        character("a", "FIX-001"),
      ])
      .withGivenDon("p1", "urouge", 1)
      .build();

    expect(currentPower(game.state, "p1", "urouge")).toBe(4_000);
  });
});

describe('ST02-004 Capone"Gang"Bege', () => {
  covers("ST02-004", "[Blocker]");

  it("can block", () => {
    const game = table("st02-004-block")
      .withBoard("p1", [character("attacker", "FIX-002")])
      .withBoard("p2", [character("bege", "ST02-004")])
      .withLife("p2", 3)
      .build();

    attack(game, "attacker");
    drive(game);

    expect(
      game.legalActions("p2").some((action) => action.type === "block"),
    ).toBe(true);
  });
});

describe("ST02-005 Killer", () => {
  covers("ST02-005", "[On Play]", "[Trigger]");

  it("K.O.s a rested cost-3-or-less Character but not an active one", () => {
    const game = table("st02-005-on-play")
      .withHand("p1", [instance("killer", "ST02-005")])
      .withBoard("p2", [
        character("rested", "FIX-002", { rested: true }),
        character("active", "FIX-002"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST02-005" });
    expect(effectOptions(game)).not.toContain("active");
    drive(game, "rested");

    expect(boardCard(game, "p2", "rested")).toBeUndefined();
    expect(boardCard(game, "p2", "active")).toBeDefined();
  });

  it("plays itself from Life", () => {
    const game = table("st02-005-trigger")
      .withBoard("p1", [character("attacker", "ST02-013")])
      .withLife("p2", [
        instance("killer", "ST02-005"),
        instance("x", "FIX-001"),
      ])
      .build();

    fromLife(game, "attacker");
    drive(game);

    expect(boardCard(game, "p2", "killer")).toBeDefined();
  });
});

describe("ST02-008 Scratchmen Apoo", () => {
  covers("ST02-008", "[When Attacking]");

  it("with DON!! x1 rests one of the opponent's active DON!!", () => {
    const game = table("st02-008-rest-don")
      .withBoard("p1", [character("apoo", "ST02-008")])
      .withLife("p2", 3)
      .withGivenDon("p1", "apoo", 1)
      .build();
    const active = game.state.players.p2.activeDon.length;

    attack(game, "apoo");
    drive(game);

    expect(game.state.players.p2.activeDon).toHaveLength(active - 1);
  });

  it("does nothing without DON!!", () => {
    const game = table("st02-008-no-don")
      .withBoard("p1", [character("apoo", "ST02-008")])
      .withLife("p2", 3)
      .build();
    const active = game.state.players.p2.activeDon.length;

    attack(game, "apoo");
    drive(game);

    expect(game.state.players.p2.activeDon).toHaveLength(active);
  });
});

describe("ST02-009 Trafalgar Law", () => {
  covers("ST02-009", "[On Play]");

  it("stands a rested Supernovas Character, never the Leader", () => {
    const game = table("st02-009-stand")
      .withLeader("p1", "ST02-001")
      .withRestedLeader("p1")
      .withHand("p1", [instance("law", "ST02-009")])
      .withBoard("p1", [character("apoo", "ST02-008", { rested: true })])
      .build();

    game.play({ type: "play-card", cardNumber: "ST02-009" });
    expect(effectOptions(game)).not.toContain("p1-leader");
    drive(game, "apoo");

    expect(boardCard(game, "p1", "apoo")?.rested).toBe(false);
    expect(game.state.players.p1.leaderRested).toBe(true);
  });
});

describe("ST02-010 Basil Hawkins", () => {
  covers("ST02-010", "[Your Turn]");

  const hawkins = (seed: string) =>
    table(seed)
      .withBoard("p1", [character("hawkins", "ST02-010")])
      .withBoard("p2", [
        character("victim", "FIX-001", { rested: true }),
        character("other", "FIX-001", { rested: true }),
      ])
      .withLife("p2", 3)
      .withGivenDon("p1", "hawkins", 1);

  it("stands after battling a Character", () => {
    const game = hawkins("st02-010-stand").build();

    attack(game, "hawkins", "victim");
    declineDefence(game);
    drive(game);

    expect(boardCard(game, "p2", "victim")).toBeUndefined();
    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(false);
  });

  it("stays rested after attacking the Leader", () => {
    const game = hawkins("st02-010-leader").build();

    attack(game, "hawkins");
    declineDefence(game);
    drive(game);

    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(true);
  });

  it("stands only once per turn", () => {
    const game = hawkins("st02-010-once").build();

    attack(game, "hawkins", "victim");
    declineDefence(game);
    drive(game);
    attack(game, "hawkins", "other");
    declineDefence(game);
    drive(game);

    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(true);
  });

  it("stays rested without DON!!", () => {
    const game = table("st02-010-no-don")
      .withBoard("p1", [character("hawkins", "ST02-010")])
      .withBoard("p2", [character("victim", "FIX-001", { rested: true })])
      .withLife("p2", 3)
      .build();

    attack(game, "hawkins", "victim");
    declineDefence(game);
    drive(game);

    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(true);
  });
});

describe('ST02-013 Eustass"Captain"Kid', () => {
  covers("ST02-013", "[Blocker]", "[End of Your Turn]");

  it("stands at the end of its turn with DON!! x1", () => {
    const game = table("st02-013-stand")
      .withBoard("p1", [character("kid", "ST02-013", { rested: true })])
      .withGivenDon("p1", "kid", 1)
      .build();

    game.pass();
    drive(game);

    expect(boardCard(game, "p1", "kid")?.rested).toBe(false);
  });

  it("stays rested without DON!!", () => {
    const game = table("st02-013-no-don")
      .withBoard("p1", [character("kid", "ST02-013", { rested: true })])
      .build();

    game.pass();
    drive(game);

    expect(boardCard(game, "p1", "kid")?.rested).toBe(true);
  });

  it("can block", () => {
    const game = table("st02-013-block")
      .withBoard("p1", [character("attacker", "FIX-002")])
      .withBoard("p2", [character("kid", "ST02-013")])
      .withLife("p2", 3)
      .build();

    attack(game, "attacker");
    drive(game);

    expect(
      game.legalActions("p2").some((action) => action.type === "block"),
    ).toBe(true);
  });
});

describe("ST02-014 X.Drake", () => {
  covers("ST02-014", "[Your Turn]");

  const drake = (seed: string, rested: boolean, don: number) =>
    table(seed)
      .withLeader("p1", "ST02-001")
      .withBoard("p1", [
        character("drake", "ST02-014", { rested }),
        character("apoo", "ST02-008"),
        character("plain", "FIX-001"),
      ])
      .withGivenDon("p1", "drake", don)
      .build();

  it("rested with DON!! x1, pumps Supernovas and Navy +1000 each, itself included", () => {
    const game = drake("st02-014-aura", true, 1);

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(6_000);
    // X.Drake is both Supernovas and Navy: still +1000, plus its own DON!!.
    expect(currentPower(game.state, "p1", "drake")).toBe(7_000);
    expect(currentPower(game.state, "p1", "apoo")).toBe(4_000);
    expect(currentPower(game.state, "p1", "plain")).toBe(2_000);
  });

  it("does nothing while active", () => {
    const game = drake("st02-014-active", false, 1);

    expect(currentPower(game.state, "p1", "apoo")).toBe(3_000);
  });

  it("does nothing without DON!!", () => {
    const game = drake("st02-014-no-don", true, 0);

    expect(currentPower(game.state, "p1", "apoo")).toBe(3_000);
  });

  it("does nothing on the opponent's turn", () => {
    const game = defending("st02-014-their-turn")
      .withBoard("p1", [
        character("drake", "ST02-014", { rested: true }),
        character("apoo", "ST02-008"),
      ])
      .withGivenDon("p1", "drake", 1)
      .build();

    expect(currentPower(game.state, "p1", "apoo")).toBe(3_000);
  });
});

describe("ST02-015 Scalpel", () => {
  covers("ST02-015", "[Counter]", "[Trigger]");

  it("adds 2000 and stands one DON!!", () => {
    const game = defending("st02-015-counter")
      .withHand("p1", [instance("scalpel", "ST02-015")])
      .withLife("p1", 3)
      .withDon("p1", { rested: 2 })
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    drive(game);
    game.pass();
    const active = game.state.players.p1.activeDon.length;
    game.play({ type: "activate-counter-event", cardNumber: "ST02-015" });
    drive(game);

    expect(game.state.activeAttack?.counterPower).toBe(2_000);
    // One DON!! paid for the cost, one stood back up.
    expect(game.state.players.p1.activeDon).toHaveLength(active);
  });

  it("stands two DON!! off a Life card", () => {
    const game = table("st02-015-trigger")
      .withBoard("p1", [character("attacker", "ST02-013")])
      .withLife("p2", [
        instance("scalpel", "ST02-015"),
        instance("x", "FIX-001"),
      ])
      .withDon("p2", { rested: 3 })
      .build();
    const rested = game.state.players.p2.restedDon.length;

    fromLife(game, "attacker");
    drive(game);

    expect(game.state.players.p2.restedDon).toHaveLength(rested - 2);
  });
});

describe("ST02-016 Repel", () => {
  covers("ST02-016", "[Counter]");

  it("adds 4000 and stands one DON!!", () => {
    const game = defending("st02-016-counter")
      .withHand("p1", [instance("repel", "ST02-016")])
      .withLife("p1", 3)
      .withDon("p1", { rested: 2 })
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    drive(game);
    game.pass();
    const active = game.state.players.p1.activeDon.length;
    game.play({ type: "activate-counter-event", cardNumber: "ST02-016" });
    drive(game);

    expect(game.state.activeAttack?.counterPower).toBe(4_000);
    expect(game.state.players.p1.activeDon).toHaveLength(active - 1);
  });
});

describe("ST02-017 Straw Sword", () => {
  covers("ST02-017", "[Main]", "[Trigger]");

  it("rests an opponent's Character", () => {
    const game = table("st02-017-main")
      .withHand("p1", [instance("sword", "ST02-017")])
      .withBoard("p2", [character("victim", "FIX-002")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST02-017" });
    drive(game, "victim");

    expect(boardCard(game, "p2", "victim")?.rested).toBe(true);
  });

  it("plays a cost-2-or-less Supernovas Character from hand off a Life card, never an Event", () => {
    const game = table("st02-017-trigger")
      .withBoard("p1", [character("attacker", "ST02-013")])
      .withLife("p2", [instance("sword", "ST02-017"), instance("x", "FIX-001")])
      .withHand("p2", [
        instance("bege", "ST02-004"),
        instance("event", "OP07-037"),
      ])
      .build();

    fromLife(game, "attacker");
    expect(effectOptions(game)).not.toContain("event");
    drive(game, "bege");

    expect(boardCard(game, "p2", "bege")).toBeDefined();
  });
});
