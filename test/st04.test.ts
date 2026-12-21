import { describe, expect, it } from "vitest";
import {
  character,
  copies,
  covers,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

const P1 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const P2 = "(Green) Roronoa Zoro - Starter Deck 32";

const table = (seed: string, active: "p1" | "p2" = "p1") =>
  scenario()
    .decks(P1, P2)
    .seed(seed)
    .atTurn(active === "p1" ? 11 : 12, { active })
    .bareTable();

const options = (game: Game): string[] =>
  game
    .legalActions()
    .flatMap((action) =>
      action.type === "resolve-effect" ? [action.optionId] : [],
    );

function drive(game: Game, ...picks: string[]) {
  const queue = [...picks];
  for (let guard = 0; guard < 40 && game.state.pendingEffect; guard++) {
    const offered = options(game);
    const index = queue.findIndex((id) => offered.includes(id));
    const pick =
      index >= 0
        ? queue.splice(index, 1)[0]!
        : offered.includes("apply")
          ? "apply"
          : offered[0]!;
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

const fromLife = (game: Game, attacker: string) => {
  attack(game, attacker);
  declineDefence(game);
  game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
};

const boardCard = (game: Game, player: "p1" | "p2", id: string) =>
  game.state.players[player].board.find((card) => card.instanceId === id);

const canAttackWith = (game: Game, instanceId: string): boolean =>
  game
    .legalActions()
    .some(
      (action) =>
        action.type === "attack" && action.attackerInstanceId === instanceId,
    );

describe("ST04-001 Kaido (Leader)", () => {
  covers("ST04-001", "[Activate: Main]");

  it("returns seven DON!! to trash the opponent's top Life card", () => {
    const game = table("st04-001")
      .withLeader("p1", "ST04-001")
      .withLife("p2", [
        instance("top", "FIX-001"),
        instance("under", "FIX-002"),
      ])
      .build();
    const deck = game.state.players.p1.donDeck.length;

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    drive(game, "apply", "top");

    expect(game.state.players.p2.trash.map((card) => card.instanceId)).toEqual([
      "top",
    ]);
    expect(game.state.players.p2.life).toHaveLength(1);
    expect(game.state.players.p1.donDeck).toHaveLength(deck + 7);
  });
});

describe("ST04-002 Ulti", () => {
  covers("ST04-002", "[On Play]");

  it("returns one DON!! to play a Page One from hand", () => {
    const game = table("st04-002")
      .withHand("p1", [
        instance("ulti", "ST04-002"),
        instance("page", "ST04-012"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-002" });
    drive(game, "apply", "page");

    expect(boardCard(game, "p1", "page")).toBeDefined();
  });
});

describe("ST04-003 Kaido", () => {
  covers("ST04-003", "[On Play]");

  it("returns five DON!! to K.O. a cost-6-or-less Character and gains [Rush]", () => {
    const game = table("st04-003")
      .withHand("p1", [instance("kaido", "ST04-003")])
      .withBoard("p2", [character("victim", "ST04-004")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-003" });
    drive(game, "apply", "victim");

    expect(boardCard(game, "p2", "victim")).toBeUndefined();
    expect(canAttackWith(game, "kaido")).toBe(true);
  });

  it("declining the DON!! -5 leaves it without [Rush]", () => {
    const game = table("st04-003-decline")
      .withHand("p1", [instance("kaido", "ST04-003")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-003" });
    drive(game, "skip");

    expect(canAttackWith(game, "kaido")).toBe(false);
  });
});

describe("ST04-004 King", () => {
  covers("ST04-004", "[On Play]");

  it("returns one DON!! to K.O. a cost-4-or-less Character", () => {
    const game = table("st04-004")
      .withHand("p1", [instance("king", "ST04-004")])
      .withBoard("p2", [
        character("small", "ST04-010"),
        character("big", "ST04-005"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-004" });
    drive(game, "apply");
    expect(options(game)).not.toContain("big");
    drive(game, "small");

    expect(boardCard(game, "p2", "small")).toBeUndefined();
  });
});

describe("ST04-005 Queen", () => {
  covers("ST04-005", "[Blocker]", "[On Play]");

  it("returns one DON!! to draw two and trash one", () => {
    const game = table("st04-005")
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .withHand("p1", [instance("queen", "ST04-005")])
      .build();
    const deck = game.state.players.p1.deck.length;

    game.play({ type: "play-card", cardNumber: "ST04-005" });
    drive(game, "apply");

    expect(game.state.players.p1.deck).toHaveLength(deck - 2);
    expect(game.state.players.p1.hand).toHaveLength(1);
    expect(game.state.players.p1.trash).toHaveLength(1);
  });

  it("can block", () => {
    const game = table("st04-005-block")
      .withBoard("p1", [character("attacker", "ST04-003")])
      .withBoard("p2", [character("queen", "ST04-005")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    attack(game, "attacker");
    drive(game);

    expect(
      game.legalActions("p2").some((action) => action.type === "block"),
    ).toBe(true);
  });
});

describe("ST04-006 Sasaki", () => {
  covers("ST04-006", "[On Play]");

  it("returns one DON!! to draw a card", () => {
    const game = table("st04-006")
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .withHand("p1", [instance("sasaki", "ST04-006")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-006" });
    drive(game, "apply");

    expect(game.state.players.p1.hand).toHaveLength(1);
  });
});

describe("ST04-008 Jack", () => {
  covers("ST04-008", "[On Play]");

  it("trashes a card to add an active DON!!", () => {
    const game = table("st04-008")
      .withHand("p1", [
        instance("jack", "ST04-008"),
        instance("fodder", "FIX-001"),
      ])
      .withDonDeck("p1", 2)
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-008" });
    const active = game.state.players.p1.activeDon.length;
    drive(game, "apply", "fodder");

    expect(game.state.players.p1.activeDon).toHaveLength(active + 1);
    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual([
      "fodder",
    ]);
  });
});

describe("ST04-010 Who's.Who", () => {
  covers("ST04-010", "[On Play]", "[Trigger]");

  it("returns one DON!! to K.O. a cost-3-or-less Character", () => {
    const game = table("st04-010")
      .withHand("p1", [instance("whos", "ST04-010")])
      .withBoard("p2", [character("victim", "ST04-006")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-010" });
    drive(game, "apply", "victim");

    expect(boardCard(game, "p2", "victim")).toBeUndefined();
  });

  it("plays itself from Life", () => {
    const game = table("st04-010-trigger")
      .withBoard("p1", [character("attacker", "ST04-003")])
      .withLife("p2", [instance("whos", "ST04-010"), instance("x", "FIX-001")])
      .build();

    fromLife(game, "attacker");
    drive(game, "skip");

    expect(boardCard(game, "p2", "whos")).toBeDefined();
  });
});

describe('ST04-014 Lead Performer "Disaster"', () => {
  covers("ST04-014", "[Main]", "[Trigger]");

  it("draws a card and adds an active DON!!", () => {
    const game = table("st04-014")
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .withHand("p1", [instance("disaster", "ST04-014")])
      .withDonDeck("p1", 2)
      .build();
    const active = game.state.players.p1.activeDon.length;

    game.play({ type: "activate-main", cardNumber: "ST04-014" });
    drive(game);

    expect(game.state.players.p1.hand).toHaveLength(1);
    // Four rested to pay, one added active.
    expect(game.state.players.p1.activeDon).toHaveLength(active - 4 + 1);
  });

  it("does the same off a Life card", () => {
    const game = table("st04-014-trigger")
      .withBoard("p1", [character("attacker", "ST04-003")])
      .withLife("p2", [
        instance("disaster", "ST04-014"),
        instance("x", "FIX-001"),
      ])
      .withDonDeck("p2", 2)
      .build();
    const active = game.state.players.p2.activeDon.length;

    fromLife(game, "attacker");
    drive(game);

    expect(game.state.players.p2.activeDon).toHaveLength(active + 1);
  });
});

describe("ST04-015 Brachio Bomber", () => {
  covers("ST04-015", "[Main]", "[Trigger]");

  it("K.O.s a cost-6-or-less Character and adds an active DON!!", () => {
    const game = table("st04-015")
      .withHand("p1", [instance("brachio", "ST04-015")])
      .withBoard("p2", [character("victim", "ST04-004")])
      .withDonDeck("p1", 2)
      .build();
    const deck = game.state.players.p1.donDeck.length;

    game.play({ type: "activate-main", cardNumber: "ST04-015" });
    drive(game, "victim");

    expect(boardCard(game, "p2", "victim")).toBeUndefined();
    expect(game.state.players.p1.donDeck).toHaveLength(deck - 1);
  });

  it("adds an active DON!! off a Life card", () => {
    const game = table("st04-015-trigger")
      .withBoard("p1", [character("attacker", "ST04-003")])
      .withLife("p2", [
        instance("brachio", "ST04-015"),
        instance("x", "FIX-001"),
      ])
      .withDonDeck("p2", 2)
      .build();
    const active = game.state.players.p2.activeDon.length;

    fromLife(game, "attacker");
    drive(game);

    expect(game.state.players.p2.activeDon).toHaveLength(active + 1);
  });
});

describe("ST04-016 Blast Breath", () => {
  covers("ST04-016", "[Counter]");

  it("returns one DON!! for +4000 in the battle", () => {
    const game = table("st04-016", "p2")
      .withHand("p1", [instance("breath", "ST04-016")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    drive(game);
    game.pass();
    const deck = game.state.players.p1.donDeck.length;
    game.play({ type: "activate-counter-event", cardNumber: "ST04-016" });
    drive(game, "apply");

    expect(game.state.players.p1.donDeck).toHaveLength(deck + 1);
    expect(game.state.activeAttack?.counterPower).toBe(4_000);
  });
});

describe("ST04-017 Onigashima Island", () => {
  covers("ST04-017", "[Activate: Main]");

  it("rests to add a rested DON!! under an Animal Kingdom Pirates Leader", () => {
    const game = table("st04-017")
      .withLeader("p1", "ST04-001")
      .withStage("p1", instance("island", "ST04-017"))
      .withDonDeck("p1", 2)
      .build();
    const rested = game.state.players.p1.restedDon.length;

    game.play({ type: "activate-main", sourceInstanceId: "island" });
    drive(game, "apply");

    expect(game.state.players.p1.stage?.rested).toBe(true);
    expect(game.state.players.p1.restedDon).toHaveLength(rested + 1);
  });
});
