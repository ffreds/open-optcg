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
const handIds = (game: Game, player: "p1" | "p2") =>
  game.state.players[player].hand.map((card) => card.instanceId);

describe("ST03-001 Crocodile (Leader)", () => {
  covers("ST03-001", "[Activate: Main]");

  it("returns four DON!! to bounce a cost-5-or-less Character, once per turn", () => {
    const game = table("st03-001")
      .withLeader("p1", "ST03-001")
      .withBoard("p2", [character("victim", "ST03-004")])
      .build();
    const deck = game.state.players.p1.donDeck.length;

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    drive(game, "apply", "victim");

    expect(handIds(game, "p2")).toContain("victim");
    expect(game.state.players.p1.donDeck).toHaveLength(deck + 4);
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

describe("ST03-003 Crocodile", () => {
  covers("ST03-003", "[Blocker]", "[On Block]");

  it("with DON!! x1, blocks and bottoms a cost-2-or-less Character", () => {
    const game = table("st03-003-block", "p2")
      .withBoard("p1", [
        character("croc", "ST03-003"),
        character("small", "ST03-008"),
      ])
      .withBoard("p2", [character("attacker", "ST03-009")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "croc", 1)
      .build();

    attack(game, "attacker", "p1-leader");
    drive(game);
    game.play({ type: "block", blockerInstanceId: "croc" });
    drive(game, "small");

    expect(boardCard(game, "p1", "small")).toBeUndefined();
    expect(game.state.players.p1.deck.at(-1)?.instanceId).toBe("small");
  });

  it("without DON!! the [On Block] does nothing", () => {
    const game = table("st03-003-no-don", "p2")
      .withBoard("p1", [
        character("croc", "ST03-003"),
        character("small", "ST03-008"),
      ])
      .withBoard("p2", [character("attacker", "ST03-009")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    attack(game, "attacker", "p1-leader");
    drive(game);
    game.play({ type: "block", blockerInstanceId: "croc" });
    drive(game, "small");

    expect(boardCard(game, "p1", "small")).toBeDefined();
  });
});

describe("ST03-004 Gecko Moria", () => {
  covers("ST03-004", "[On Play]");

  it("adds a Warlord or Thriller Bark Character from trash, never a Moria", () => {
    const game = table("st03-004")
      .withHand("p1", [instance("moria", "ST03-004")])
      .withTrash("p1", [
        instance("mihawk", "ST03-005"),
        instance("moria2", "ST03-004"),
        instance("teach", "ST03-014"),
        instance("plain", "FIX-001"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-004" });
    expect(options(game)).not.toContain("moria2");
    expect(options(game)).not.toContain("plain");
    drive(game, "mihawk");

    expect(handIds(game, "p1")).toContain("mihawk");
  });
});

describe("ST03-005 Dracule Mihawk", () => {
  covers("ST03-005", "[When Attacking]");

  it("with DON!! x1 draws two then trashes two", () => {
    const game = table("st03-005")
      .withBoard("p1", [character("mihawk", "ST03-005")])
      .withDeckTop("p1", copies(5, "FIX-001", "deck"))
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "mihawk", 1)
      .build();

    attack(game, "mihawk");
    drive(game);

    expect(game.state.players.p1.hand).toHaveLength(0);
    expect(game.state.players.p1.trash).toHaveLength(2);
  });
});

describe("ST03-007 Sentomaru", () => {
  covers("ST03-007", "[Activate: Main]");

  it("with DON!! x1 rests two DON!! to play a Pacifista from the deck", () => {
    const game = table("st03-007")
      .withBoard("p1", [character("sentomaru", "ST03-007")])
      .withDeckTop("p1", [
        instance("pacifista", "ST03-012"),
        ...copies(3, "FIX-001", "deck"),
      ])
      .withGivenDon("p1", "sentomaru", 1)
      .build();
    const active = game.state.players.p1.activeDon.length;

    game.play({ type: "activate-main", sourceInstanceId: "sentomaru" });
    drive(game, "apply", "pacifista");

    expect(boardCard(game, "p1", "pacifista")).toBeDefined();
    expect(game.state.players.p1.activeDon).toHaveLength(active - 2);
  });
});

describe("ST03-008 Trafalgar Law", () => {
  covers("ST03-008", "[Blocker]");

  it("can block", () => {
    const game = table("st03-008")
      .withBoard("p1", [character("attacker", "ST03-009")])
      .withBoard("p2", [character("law", "ST03-008")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    attack(game, "attacker");
    drive(game);

    expect(
      game.legalActions("p2").some((action) => action.type === "block"),
    ).toBe(true);
  });
});

describe("ST03-009 Donquixote Doflamingo", () => {
  covers("ST03-009", "[On Play]");

  it("bounces a cost-7-or-less Character", () => {
    const game = table("st03-009")
      .withHand("p1", [instance("doffy", "ST03-009")])
      .withBoard("p2", [character("victim", "ST03-009")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-009" });
    drive(game, "victim");

    expect(handIds(game, "p2")).toContain("victim");
  });
});

describe("ST03-010 Bartholomew Kuma", () => {
  covers("ST03-010", "[On Play]", "[Trigger]");

  it("looks at three and puts them back", () => {
    const game = table("st03-010")
      .withHand("p1", [instance("kuma", "ST03-010")])
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-010" });
    drive(game);

    expect(game.state.players.p1.deck).toHaveLength(4);
    expect(game.state.pendingEffect).toBeNull();
  });

  it("plays itself from Life", () => {
    const game = table("st03-010-trigger")
      .withBoard("p1", [character("attacker", "ST03-009")])
      .withLife("p2", [instance("kuma", "ST03-010"), instance("x", "FIX-001")])
      .build();

    fromLife(game, "attacker");
    drive(game);

    expect(boardCard(game, "p2", "kuma")).toBeDefined();
  });
});

describe("ST03-013 Boa Hancock", () => {
  covers("ST03-013", "[Blocker]", "[Trigger]");

  it("plays itself from Life, and blocks", () => {
    const game = table("st03-013")
      .withBoard("p1", [
        character("attacker", "ST03-009"),
        character("second", "ST03-009"),
      ])
      .withLife("p2", [
        instance("hancock", "ST03-013"),
        ...copies(2, "FIX-001", "life"),
      ])
      .build();

    fromLife(game, "attacker");
    drive(game);
    expect(boardCard(game, "p2", "hancock")).toBeDefined();
    attack(game, "second");
    drive(game);

    expect(
      game.legalActions("p2").some((action) => action.type === "block"),
    ).toBe(true);
  });
});

describe("ST03-014 Marshall.D.Teach", () => {
  covers("ST03-014", "[On Play]");

  it("bounces a cost-3-or-less Character but not a cost-4", () => {
    const game = table("st03-014")
      .withHand("p1", [instance("teach", "ST03-014")])
      .withBoard("p2", [
        character("small", "ST03-008"),
        character("big", "ST03-005"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-014" });
    expect(options(game)).not.toContain("big");
    drive(game, "small");

    expect(handIds(game, "p2")).toContain("small");
  });
});

describe("ST03-015 Sables", () => {
  covers("ST03-015", "[Main]", "[Trigger]");

  it("bounces a cost-7-or-less Character", () => {
    const game = table("st03-015")
      .withHand("p1", [instance("sables", "ST03-015")])
      .withBoard("p2", [character("victim", "ST03-009")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST03-015" });
    drive(game, "victim");

    expect(handIds(game, "p2")).toContain("victim");
  });

  it("does the same off a Life card", () => {
    const game = table("st03-015-trigger")
      .withBoard("p1", [character("attacker", "ST03-009")])
      .withLife("p2", [
        instance("sables", "ST03-015"),
        instance("x", "FIX-001"),
      ])
      .build();

    fromLife(game, "attacker");
    drive(game, "attacker");

    expect(handIds(game, "p1")).toContain("attacker");
  });
});

describe("ST03-016 Thrust Pad Cannon", () => {
  covers("ST03-016", "[Counter]", "[Trigger]");

  it("bounces the attacker, ending the battle", () => {
    const game = table("st03-016", "p2")
      .withHand("p1", [instance("cannon", "ST03-016")])
      .withBoard("p2", [character("attacker", "ST03-008")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    attack(game, "attacker", "p1-leader");
    drive(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-016" });
    drive(game, "attacker");
    declineDefence(game);
    drive(game);

    expect(handIds(game, "p2")).toContain("attacker");
    expect(game.state.activeAttack).toBeNull();
    expect(game.state.players.p1.life).toHaveLength(3);
  });

  it("bounces off a Life card", () => {
    const game = table("st03-016-trigger")
      .withBoard("p1", [character("attacker", "ST03-008")])
      .withLife("p2", [
        instance("cannon", "ST03-016"),
        instance("x", "FIX-001"),
      ])
      // ST03-008 is 1000: five DON!! let it connect with the 5000 Leader.
      .withGivenDon("p1", "attacker", 5)
      .build();

    fromLife(game, "attacker");
    drive(game, "attacker");

    expect(handIds(game, "p1")).toContain("attacker");
  });
});

describe("ST03-017 Love-Love Mellow", () => {
  covers("ST03-017", "[Counter]");

  it("adds 4000 and draws while the hand is three or less", () => {
    const game = table("st03-017", "p2")
      .withHand("p1", [instance("mellow", "ST03-017")])
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    drive(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-017" });
    drive(game);

    expect(game.state.activeAttack?.counterPower).toBe(4_000);
    expect(game.state.players.p1.hand).toHaveLength(1);
  });

  it("does not draw from a hand of four after the Event leaves", () => {
    const game = table("st03-017-full", "p2")
      .withHand("p1", [
        instance("mellow", "ST03-017"),
        ...copies(4, "FIX-001", "hand"),
      ])
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    drive(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-017" });
    drive(game);

    expect(game.state.players.p1.hand).toHaveLength(4);
  });
});
