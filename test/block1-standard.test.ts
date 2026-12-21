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

const boardCard = (game: Game, player: "p1" | "p2", id: string) =>
  game.state.players[player].board.find((card) => card.instanceId === id);

const canAttackWith = (game: Game, instanceId: string): boolean =>
  game
    .legalActions()
    .some(
      (action) =>
        action.type === "attack" && action.attackerInstanceId === instanceId,
    );
describe("OP01-039 Killer", () => {
  covers("OP01-039", "[Blocker]", "[On Block]");

  const killerTable = (seed: string, others: number, don: number) =>
    table(seed, "p2")
      .withBoard("p1", [
        character("killer", "OP01-039"),
        ...Array.from({ length: others }, (_, index) =>
          character(`ally${index}`, "ST01-003"),
        ),
      ])
      .withBoard("p2", [character("attacker", "ST03-009")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .withGivenDon("p1", "killer", don);

  const block = (game: Game) => {
    attack(game, "attacker", "p1-leader");
    drive(game);
    game.play({ type: "block", blockerInstanceId: "killer" });
    drive(game);
  };

  it("with DON!! x1 and three Characters (itself included), draws a card", () => {
    const game = killerTable("op01-039", 2, 1).build();
    block(game);
    expect(game.state.players.p1.hand).toHaveLength(1);
  });

  it("with only two Characters it draws nothing", () => {
    const game = killerTable("op01-039-two", 1, 1).build();
    block(game);
    expect(game.state.players.p1.hand).toHaveLength(0);
  });

  it("without DON!! it draws nothing", () => {
    const game = killerTable("op01-039-no-don", 2, 0).build();
    block(game);
    expect(game.state.players.p1.hand).toHaveLength(0);
  });
});

describe("OP01-120 Shanks", () => {
  covers("OP01-120", "[Rush]", "[When Attacking]");

  it("attacks the turn it is played", () => {
    const game = table("op01-120-rush")
      .withBoard("p1", [character("shanks", "OP01-120", { playedTurn: 11 })])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();
    expect(canAttackWith(game, "shanks")).toBe(true);
  });

  it("stops [Blocker]s with 2000 power or less, not bigger ones", () => {
    const game = table("op01-120-block")
      .withBoard("p1", [character("shanks", "OP01-120")])
      .withBoard("p2", [
        character("small", "OP01-039"),
        character("big", "ST03-003"),
      ])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    attack(game, "shanks");
    drive(game);

    const blockers = game
      .legalActions()
      .flatMap((action) =>
        action.type === "block" ? [action.blockerInstanceId] : [],
      );
    expect(blockers).toEqual(["big"]);
  });

  it("DON!! given to a Blocker adds nothing on the opponent's turn (CR 6-5-5-2)", () => {
    const game = table("op01-120-given")
      .withBoard("p1", [character("shanks", "OP01-120")])
      .withBoard("p2", [character("small", "OP01-039")])
      .withGivenDon("p2", "small", 2)
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    attack(game, "shanks");
    drive(game);

    expect(game.legalActions().some((action) => action.type === "block")).toBe(
      false,
    );
  });
});

describe("OP02-005 Curly.Dadan", () => {
  covers("OP02-005", "[On Play]");

  it("adds a red cost-1 Character from the top five", () => {
    const game = table("op02-005")
      .withHand("p1", [instance("dadan", "OP02-005")])
      .withDeckTop("p1", [
        instance("karoo", "ST01-003"),
        instance("usopp", "ST01-002"),
        instance("kaya", "OP03-044"),
        ...copies(2, "FIX-001", "deck"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP02-005" });
    const offered = options(game);
    expect(offered).toContain("karoo");
    expect(offered).not.toContain("usopp");
    expect(offered).not.toContain("kaya");
    drive(game, "karoo");

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "karoo",
    ]);
  });
});

describe("OP03-044 Kaya", () => {
  covers("OP03-044", "[On Play]");

  it("draws two then trashes two", () => {
    const game = table("op03-044")
      .withHand("p1", [
        instance("kaya", "OP03-044"),
        instance("keep", "FIX-002"),
      ])
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .build();

    game.play({ type: "play-card", cardNumber: "OP03-044" });
    drive(game);

    expect(game.state.players.p1.hand).toHaveLength(1);
    expect(game.state.players.p1.trash).toHaveLength(2);
  });
});

describe("OP03-122 Sogeking", () => {
  covers("OP03-122", "[On Play]");

  it("bounces a cost-6-or-less Character, then draws two and trashes two", () => {
    const game = table("op03-122")
      .withHand("p1", [instance("sogeking", "OP03-122")])
      .withBoard("p2", [character("victim", "ST03-009")])
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .build();

    game.play({ type: "play-card", cardNumber: "OP03-122" });
    drive(game, "victim");

    expect(boardCard(game, "p2", "victim")).toBeDefined();

    const small = table("op03-122-small")
      .withHand("p1", [instance("sogeking", "OP03-122")])
      .withBoard("p2", [character("victim", "ST03-008")])
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .build();
    small.play({ type: "play-card", cardNumber: "OP03-122" });
    drive(small, "victim");

    expect(boardCard(small, "p2", "victim")).toBeUndefined();
    expect(
      small.state.players.p2.hand.map((card) => card.instanceId),
    ).toContain("victim");
    expect(small.state.players.p1.hand).toHaveLength(0);
    expect(small.state.players.p1.trash).toHaveLength(2);
  });

  it("counts as [Usopp] by name", async () => {
    const { hasCardName } = await import("@one-piece-sim/cards");
    expect(hasCardName("OP03-122", "Usopp")).toBe(true);
    expect(hasCardName("OP03-122", "Sogeking")).toBe(true);
  });
});
