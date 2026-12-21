import { describe, expect, it } from "vitest";
import { loadDeck, requireSupportedDeck } from "@one-piece-sim/decks";
import {
  currentPower,
  effectiveCost,
  getLegalActions,
  observe,
  playCostFromHand,
} from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import { character, covers, instance, scenario } from "./support/index.js";

const DECK = "(Red) Portgas.D.Ace - Official Feature Deck";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

const table = (seed: string) =>
  scenario()
    .decks(DECK, OPPONENT)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable();

const defending = (seed: string) =>
  scenario()
    .decks(DECK, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .bareTable();

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

function finish(game: {
  state: GameState;
  play: (matcher: { type: "resolve-effect" }) => unknown;
}) {
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
}

describe("OP-17 Red Ace deck list", () => {
  it("loads a 50-card list behind OP16-001", () => {
    const manifest = requireSupportedDeck(DECK);
    expect(manifest.leader).toBe("OP16-001");
    expect(loadDeck(DECK)).toHaveLength(50);
  });
});

describe("OP16-001 Portgas.D.Ace (Leader)", () => {
  covers("OP16-001", "[Activate: Main]");

  it("offers every 8000-power Whitebeard Pirate, Allies included", () => {
    const game = table("op16-001-rush")
      .withBoard("p1", [
        character("luffy", "OP16-015"),
        character("vista", "OP16-011"),
        // OP16-017 only has 8000 power while an 8-cost Whitebeard Pirate (Thatch) is on board.
        character("oars", "OP16-017"),
        character("thatch", "OP16-005"),
        character("namule", "OP16-010"),
      ])
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-main:p1-leader" });
    game.play({ type: "resolve-effect", optionId: "whitebeard" });

    expect(effectOptions(game.state)).toEqual([
      "vista",
      "oars",
      "thatch",
      "done",
    ]);
    game.play({ type: "resolve-effect", optionId: "oars" });
    finish(game);

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "oars",
        ),
    ).toBe(true);
  });

  it("grants Rush to a [Monkey.D.Luffy] Character under the power floor", () => {
    const game = table("op16-001-luffy")
      .withBoard("p1", [character("luffy", "OP16-015")])
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-main:p1-leader" });
    game.play({ type: "resolve-effect", optionId: "luffy" });
    expect(effectOptions(game.state)).toEqual(["luffy", "done"]);
    game.play({ type: "resolve-effect", optionId: "luffy" });
    finish(game);

    expect(currentPower(game.state, "p1", "luffy")).toBe(6000);
    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "luffy",
        ),
    ).toBe(true);
  });
});

describe("OP13-016 Monkey.D.Garp", () => {
  covers("OP13-016", "[On Play]");

  const withFiveOnTop = (seed: string) =>
    table(seed)
      .withHand("p1", [instance("garp", "OP13-016")])
      .withDeckTop("p1", [
        instance("vista", "OP16-011"),
        instance("asl", "OP13-007"),
        instance("newgate", "OP17-005"),
        instance("moby", "OP16-021"),
        instance("rakuyo", "OP17-016"),
      ]);

  it("digs four deep and reveals only a card costing 3 or more", () => {
    const game = withFiveOnTop("op13-016-search").build();

    game.play({ type: "play-card", cardNumber: "OP13-016" });

    expect(effectOptions(game.state)).toEqual(["vista", "newgate", "done"]);
    game.play({ type: "resolve-effect", optionId: "newgate" });
    finish(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "newgate",
    );
    expect(game.state.players.p1.deck[0]?.instanceId).toBe("rakuyo");
    expect(
      game.state.players.p1.deck.slice(-3).map((card) => card.instanceId),
    ).toEqual(["vista", "asl", "moby"]);
  });

  it("does nothing behind a Leader that is none of the three names", () => {
    const game = withFiveOnTop("op13-016-gate")
      .withLeader("p1", "ST32-004")
      .build();

    game.play({ type: "play-card", cardNumber: "OP13-016" });

    expect(game.state.pendingEffect).toBeNull();
    expect(effectOptions(game.state)).toEqual([]);
    expect(game.state.players.p1.deck[0]?.instanceId).toBe("vista");
  });
});

describe("OP13-007 Ace & Sabo & Luffy", () => {
  covers("OP13-007", "[Activate: Main]");

  it("pays an active DON!! and itself to take 3000 off a Character", () => {
    const game = table("op13-007-debuff")
      .withBoard("p1", [character("asl", "OP13-007")])
      .withBoard("p2", [character("target", "ST31-002")])
      .build();

    const donBefore = game.state.players.p1.activeDon.length;
    game.play({ type: "activate-main", optionId: "mechanic-main:asl" });
    expect(
      game
        .legalActions("p1")
        .find(
          (action) =>
            action.type === "resolve-effect" && action.optionId === "p1-leader",
        )?.summary,
    ).toContain("active DON!!");
    game.play({ type: "resolve-effect", optionId: "p1-leader" });
    game.play({ type: "resolve-effect", optionId: "target" });
    finish(game);

    expect(game.state.players.p1.activeDon.length).toBe(donBefore - 1);
    expect(game.state.players.p1.leaderAttachedDon.length).toBe(1);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(6000);
    expect(game.state.players.p1.board).toHaveLength(0);
    expect(
      game.state.players.p1.trash.map((card) => card.cardNumber),
    ).toContain("OP13-007");
    expect(currentPower(game.state, "p2", "target")).toBe(3000);
  });

  it("is not offered with no active DON!! to pay with", () => {
    const game = table("op13-007-broke")
      .withBoard("p1", [character("asl", "OP13-007")])
      .withDon("p1", { rested: 10 })
      .build();

    expect(game.state.players.p1.activeDon).toHaveLength(0);
    // Match on optionId rather than action type because the Leader's 0-cost [Activate: Main] remains legal.
    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.optionId === "mechanic-main:asl",
        ),
    ).toBe(false);
  });
});

describe("OP16-005 Thatch", () => {
  covers("OP16-005", "static", "[Blocker]");

  it("prices itself at 5 once an 8000-power Whitebeard Pirate is out", () => {
    const bare = table("op16-005-full")
      .withHand("p1", [instance("thatch", "OP16-005")])
      .build();
    expect(playCostFromHand(bare.state, "p1", "OP16-005", 8)).toBe(8);

    const withAlly = table("op16-005-cheap")
      .withHand("p1", [instance("thatch", "OP16-005")])
      // OP16-017 needs an 8-cost Whitebeard Pirate (OP16-003) on board to lift its -4000 and reach 8000.
      .withBoard("p1", [
        character("oars", "OP16-017"),
        character("newgate", "OP16-003"),
      ])
      .build();
    expect(playCostFromHand(withAlly.state, "p1", "OP16-005", 8)).toBe(5);

    const tooSmall = table("op16-005-small")
      .withHand("p1", [instance("thatch", "OP16-005")])
      .withBoard("p1", [character("namule", "OP16-010")])
      .build();
    expect(playCostFromHand(tooSmall.state, "p1", "OP16-005", 8)).toBe(8);

    const debuffed = table("op16-005-debuffed")
      .withHand("p1", [instance("thatch", "OP16-005")])
      .withBoard("p1", [character("oars", "OP16-017")])
      .build();
    expect(currentPower(debuffed.state, "p1", "oars")).toBe(4000);
    expect(playCostFromHand(debuffed.state, "p1", "OP16-005", 8)).toBe(8);

    const played = table("op16-005-board")
      .withBoard("p1", [
        character("thatch", "OP16-005"),
        character("newgate", "OP16-003"),
      ])
      .build();
    const board = played.state.players.p1.board[0];
    expect(board?.cardNumber).toBe("OP16-005");
    expect(effectiveCost(played.state, "p1", board!)).toBe(8);
  });

  it("blocks an attack aimed at the Leader", () => {
    const game = defending("op16-005-block")
      .withBoard("p1", [character("thatch", "OP16-005")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "block" && action.blockerInstanceId === "thatch",
        ),
    ).toBe(true);
  });
});

describe("OP16-017 LittleOars Jr.", () => {
  covers("OP16-017", "static", "[Blocker]");

  it("is 4000 without an 8-cost Whitebeard Pirate and 8000 with one", () => {
    const alone = table("op16-017-alone")
      .withBoard("p1", [character("oars", "OP16-017")])
      .build();
    expect(currentPower(alone.state, "p1", "oars")).toBe(4000);

    const withGiant = table("op16-017-giant")
      .withBoard("p1", [
        character("oars", "OP16-017"),
        character("newgate", "OP16-003"),
      ])
      .build();
    expect(currentPower(withGiant.state, "p1", "oars")).toBe(8000);

    const withSeven = table("op16-017-seven")
      .withBoard("p1", [
        character("oars", "OP16-017"),
        character("kingdew", "OP17-006"),
      ])
      .build();
    expect(currentPower(withSeven.state, "p1", "oars")).toBe(4000);

    const withNewgate = table("op16-017-op17")
      .withBoard("p1", [
        character("oars", "OP16-017"),
        character("newgate", "OP17-005"),
      ])
      .build();
    expect(currentPower(withNewgate.state, "p1", "oars")).toBe(8000);
  });

  it("blocks even while the penalty is live", () => {
    const game = defending("op16-017-block")
      .withBoard("p1", [character("oars", "OP16-017")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();
    expect(currentPower(game.state, "p1", "oars")).toBe(4000);

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "block" && action.blockerInstanceId === "oars",
        ),
    ).toBe(true);
  });
});

describe("OP16-118 Portgas.D.Ace", () => {
  covers("OP16-118", "static", "[On Play]", "[On K.O.]");

  it("makes every 8000-or-more Character in hand a 2000 Counter", () => {
    const game = defending("op16-118-counter")
      .withBoard("p1", [character("ace", "OP16-118")])
      .withHand("p1", [
        instance("vista", "OP16-011"),
        instance("oars", "OP16-017"),
        instance("newgate", "OP16-003"),
        instance("garp", "OP13-016"),
      ])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    game.pass();

    const counters = new Map(
      game
        .legalActions("p1")
        .filter((action) => action.type === "counter")
        .map((action) => [action.cardInstanceId, action.summary]),
    );
    expect(counters.get("vista")).toContain("2000");
    expect(counters.get("oars")).toContain("2000");
    // Bandai OP-17 Q&A: "8000 power or more and no Counter" is treated as Counter +2000.
    expect(counters.get("newgate")).toContain("2000");
    expect(counters.get("garp")).toContain("1000");
    expect(counters.get("garp")).not.toContain("2000");
  });

  it("gives a 12000 body in hand +2000, not +3000, beside OP17-063 Kaido", () => {
    // Bandai OP-17 Q&A: treated as having a Counter, so OP17-063 Kaido's no-Counter bonus does not apply.
    const game = defending("op16-118-kaido")
      .withBoard("p1", [
        character("ace", "OP16-118"),
        character("kaido", "OP17-063"),
      ])
      .withHand("p1", [instance("whitebeard", "OP17-005")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    game.pass();

    game.play({ type: "counter", cardInstanceId: "whitebeard" });
    expect(game.events).toContainEqual(
      expect.objectContaining({
        type: "counter-used",
        cardNumber: "OP17-005",
        power: 2000,
      }),
    );
    expect(game.state.activeAttack?.counterPower).toBe(2000);
  });

  it("stops raising Counters once it leaves the board", () => {
    const game = defending("op16-118-gone")
      .withHand("p1", [instance("vista", "OP16-011")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    game.pass();

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "counter" && action.cardInstanceId === "vista",
        ),
    ).toBe(false);
  });

  it("searches five deep on play for a Luffy or a Whitebeard Pirate", () => {
    const game = table("op16-118-search")
      .withHand("p1", [instance("ace", "OP16-118")])
      .withDeckTop("p1", [
        instance("luffy", "OP16-015"),
        instance("garp", "OP13-016"),
        instance("oars", "OP16-017"),
        instance("moby", "OP16-021"),
        instance("kingdew", "OP17-006"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP16-118" });

    expect(effectOptions(game.state)).toEqual([
      "luffy",
      "oars",
      "moby",
      "kingdew",
      "done",
    ]);
    game.play({ type: "resolve-effect", optionId: "luffy" });
    finish(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "luffy",
    );
  });

  it("searches again when it is K.O.'d", () => {
    const game = defending("op16-118-ko")
      .withBoard("p1", [character("ace", "OP16-118", { rested: true })])
      .withBoard("p2", [character("big", "OP16-003")])
      .withDeckTop("p1", [instance("vista", "OP16-011")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "big",
      targetInstanceId: "ace",
    });
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }

    expect(
      game.state.players.p1.trash.map((card) => card.cardNumber),
    ).toContain("OP16-118");
    expect(effectOptions(game.state)).toContain("vista");
    game.play({ type: "resolve-effect", optionId: "vista" });
    finish(game);
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "vista",
    );
  });
});

describe("OP16-015 Monkey.D.Luffy", () => {
  covers("OP16-015", "static", "[On Your Opponent's Attack]");

  it("prices itself at 2 behind an Ace Leader with six DON!! on the field", () => {
    const early = table("op16-015-early")
      .withHand("p1", [instance("luffy", "OP16-015")])
      .withDonDeck("p1", 5)
      .build();
    expect(playCostFromHand(early.state, "p1", "OP16-015", 4)).toBe(4);

    const late = table("op16-015-late")
      .withHand("p1", [instance("luffy", "OP16-015")])
      .build();
    expect(playCostFromHand(late.state, "p1", "OP16-015", 4)).toBe(2);

    const wrongLeader = table("op16-015-leader")
      .withLeader("p1", "ST31-001")
      .withHand("p1", [instance("luffy", "OP16-015")])
      .build();
    expect(playCostFromHand(wrongLeader.state, "p1", "OP16-015", 4)).toBe(4);
  });

  it("does not discount the body once it is on the board", () => {
    const game = table("op16-015-board")
      .withBoard("p1", [character("luffy", "OP16-015")])
      .build();

    const board = game.state.players.p1.board[0];
    expect(board?.cardNumber).toBe("OP16-015");
    expect(effectiveCost(game.state, "p1", board!)).toBe(4);
  });

  it("puts the Leader and itself at 7000 for the battle", () => {
    const game = defending("op16-015-defend")
      .withBoard("p1", [character("luffy", "OP16-015")])
      .withHand("p1", [instance("vista", "OP16-011")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "vista" });
    finish(game);

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
    expect(currentPower(game.state, "p1", "luffy")).toBe(7000);
    expect(
      game.state.players.p1.trash.map((card) => card.instanceId),
    ).toContain("vista");
  });

  it("stays at 7000 when a second attack pays for it again", () => {
    const game = defending("op16-015-twice")
      .withBoard("p1", [character("luffy", "OP16-015")])
      .withHand("p1", [
        instance("vista", "OP16-011"),
        instance("marco", "OP16-014"),
      ])
      .withBoard("p2", [
        character("first", "ST31-002"),
        character("second", "ST31-002"),
      ])
      .build();

    for (const [attacker, cost] of [
      ["first", "vista"],
      ["second", "marco"],
    ] as const) {
      game.play({
        type: "attack",
        attackerInstanceId: attacker,
        targetInstanceId: "p1-leader",
      });
      game.play({ type: "resolve-effect", optionId: "apply" });
      game.play({ type: "resolve-effect", optionId: cost });
      finish(game);
      while (game.state.activeAttack) game.pass();
    }

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
    expect(currentPower(game.state, "p1", "luffy")).toBe(7000);
    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual(
      expect.arrayContaining(["vista", "marco"]),
    );
  });

  it("says so: both halves of the 7000 reach the event stream", () => {
    const game = defending("op16-015-events")
      .withBoard("p1", [character("luffy", "OP16-015")])
      .withHand("p1", [instance("vista", "OP16-011")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "vista" });

    expect(game.events).toContainEqual({
      type: "base-power-set",
      playerId: "p1",
      targetInstanceId: "p1-leader",
      basePower: 7000,
      expiresAtTurn: game.state.turn,
      sourceCardNumber: "OP16-015",
      sourceInstanceId: "luffy",
    });
    expect(game.events).toContainEqual({
      type: "base-power-set",
      playerId: "p1",
      targetInstanceId: "luffy",
      basePower: 7000,
      expiresAtTurn: game.state.turn,
      sourceCardNumber: "OP16-015",
      sourceInstanceId: "luffy",
    });
  });

  it("is not offered with no 8000-power Character in hand to pay with", () => {
    const game = defending("op16-015-unpayable")
      .withBoard("p1", [character("luffy", "OP16-015")])
      .withHand("p1", [
        instance("newgate", "OP16-003"),
        instance("moby", "OP16-021"),
      ])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });

    expect(effectOptions(game.state)).not.toContain("apply");
  });
});

describe("OP16-021 Moby Dick", () => {
  covers("OP16-021", "[On Play]", "[Activate: Main]");

  it("looks three deep behind a Whitebeard Pirates Leader", () => {
    const game = table("op16-021-look")
      .withHand("p1", [instance("moby", "OP16-021")])
      .withDeckTop("p1", [
        instance("vista", "OP16-011"),
        instance("garp", "OP13-016"),
        instance("thatch", "OP16-005"),
        instance("newgate", "OP16-003"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP16-021" });

    expect(effectOptions(game.state)).toEqual([
      "vista",
      "garp",
      "thatch",
      "done",
    ]);
    game.play({ type: "resolve-effect", optionId: "thatch" });
    finish(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "thatch",
    );
    expect(game.state.players.p1.stage?.cardNumber).toBe("OP16-021");
  });

  it("trashes itself to give a rested DON!! to a Character", () => {
    const game = table("op16-021-don")
      .withStage("p1", instance("moby", "OP16-021"))
      .withBoard("p1", [character("vista", "OP16-011")])
      .withDon("p1", { rested: 3 })
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-main:moby" });
    game.play({ type: "resolve-effect", optionId: "vista" });
    finish(game);

    expect(game.state.players.p1.stage).toBeNull();
    expect(
      game.state.players.p1.trash.map((card) => card.cardNumber),
    ).toContain("OP16-021");
    expect(currentPower(game.state, "p1", "vista")).toBe(9000);
    expect(game.state.players.p1.restedDon).toHaveLength(2);
  });
});

describe("OP17-016 Rakuyo", () => {
  covers("OP17-016", "[On Play]");

  it("K.O.s two 2000-base-power Characters and nothing bigger", () => {
    const game = table("op17-016-ko")
      .withHand("p1", [instance("rakuyo", "OP17-016")])
      .withBoard("p2", [
        character("small", "OP16-010"),
        character("small-2", "OP13-007"),
        character("tiny", "OP17-004"),
        character("big", "ST31-002"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-016" });

    expect(effectOptions(game.state)).toEqual([
      "small",
      "small-2",
      "tiny",
      "done",
    ]);
    game.play({ type: "resolve-effect", optionId: "small" });
    expect(effectOptions(game.state)).toEqual(["small-2", "tiny", "done"]);
    game.play({ type: "resolve-effect", optionId: "tiny" });
    finish(game);

    expect(
      game.state.players.p2.board.map((card) => card.instanceId).sort(),
    ).toEqual(["big", "small-2"]);
  });

  it("does nothing against a board with nothing small enough", () => {
    const game = table("op17-016-empty")
      .withHand("p1", [instance("rakuyo", "OP17-016")])
      .withBoard("p2", [character("big", "ST31-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-016" });

    expect(game.state.pendingEffect).toBeNull();
    expect(game.state.players.p2.board).toHaveLength(1);
  });
});

describe("OP17-004 Inuarashi & Nekomamushi", () => {
  covers("OP17-004", "[On Play]");

  it("grants Rush to a Whitebeard Pirate, Allies included", () => {
    const game = table("op17-004-rush")
      .withHand("p1", [instance("minks", "OP17-004")])
      .withBoard("p1", [
        character("namule", "OP16-010"),
        character("oars", "OP16-017"),
        character("luffy", "OP16-015"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-004" });

    expect(effectOptions(game.state)).toEqual([
      "namule",
      "oars",
      "minks",
      "done",
    ]);
    game.play({ type: "resolve-effect", optionId: "oars" });
    finish(game);

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "oars",
        ),
    ).toBe(true);
  });
});

describe("OP17-005 Edward.Newgate", () => {
  covers("OP17-005", "static", "[On Play]");

  it("prices itself at 6 while the opponent holds a 10000-power body", () => {
    const bare = table("op17-005-full")
      .withHand("p1", [instance("newgate", "OP17-005")])
      .build();
    expect(playCostFromHand(bare.state, "p1", "OP17-005", 10)).toBe(10);

    const facingBig = table("op17-005-cheap")
      .withHand("p1", [instance("newgate", "OP17-005")])
      .withBoard("p2", [character("big", "OP16-003")])
      .build();
    expect(playCostFromHand(facingBig.state, "p1", "OP17-005", 10)).toBe(6);

    const ownBig = table("op17-005-own")
      .withHand("p1", [instance("newgate", "OP17-005")])
      .withBoard("p1", [character("big", "OP16-003")])
      .build();
    expect(playCostFromHand(ownBig.state, "p1", "OP17-005", 10)).toBe(10);
  });

  it("puts a monocolored Leader at 8000 base for a full turn cycle", () => {
    const game = table("op17-005-leader")
      .withHand("p1", [instance("newgate", "OP17-005")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-005" });
    finish(game);

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(8000);

    game.pass();
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(8000);
  });

  it("reports the replaced base in the observation, not just the total", () => {
    const game = table("op17-005-observed")
      .withHand("p1", [instance("newgate", "OP17-005")])
      .withBoard("p1", [character("aura", "OP16-003")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-005" });
    finish(game);

    const leader = observe(game.state, "p1").self.leader;
    expect(leader.currentPower).toBe(10000);
    expect(leader.basePower).toBe(8000);
    expect(leader.power).toBe(5000);
  });

  it("omits the base from the observation while nothing has replaced it", () => {
    const game = table("op17-005-unmoved").build();
    expect(observe(game.state, "p1").self.leader.basePower).toBeUndefined();
  });

  it("leaves a multicolored Leader alone", () => {
    const game = table("op17-005-multi")
      .withLeader("p1", "OP13-004")
      .withHand("p1", [instance("newgate", "OP17-005")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-005" });
    finish(game);

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5000);
  });
});
