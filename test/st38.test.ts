import { describe, expect, it } from "vitest";
import { currentPower, getLegalActions } from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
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
  scenario()
    .decks(P1, P2)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .withLeader("p1", "ST38-001");

const defending = (seed: string) =>
  scenario()
    .decks(P1, P2)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .withLeader("p1", "ST38-001");

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

function settle(game: Game) {
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
}

const applyOptional = (game: Game) => {
  if (effectOptions(game.state).includes("apply")) {
    game.play({ type: "resolve-effect", optionId: "apply" });
  }
};

const declineDefence = (game: Game) => {
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
};

const boardIds = (game: Game, player: "p1" | "p2") =>
  game.state.players[player].board.map((card) => card.instanceId);

const handNumbers = (game: Game, player: "p1" | "p2") =>
  game.state.players[player].hand.map((card) => card.cardNumber);

const fillerTrash = (count: number, cardNumber = "ST38-002") =>
  Array.from({ length: count }, (_, i) => instance(`tr-${i}`, cardNumber));

describe("ST38-001 Mr.0(Crocodile)", () => {
  covers("ST38-001", "[When Attacking]");
  covers("ST38-001", "[Activate: Main]");

  it("cycles 1 card from hand when attacking", () => {
    const game = table("st38-001-attack")
      .withHand("p1", [instance("discard-me", "ST38-002")])
      .withDeckTop("p1", [instance("drawn-card", "ST38-014")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    applyOptional(game);
    game.play({ type: "resolve-effect", optionId: "discard-me" });
    declineDefence(game);

    expect(handNumbers(game, "p1")).toContain("ST38-014");
    expect(game.state.players.p1.trash.map((c) => c.instanceId)).toContain(
      "discard-me",
    );
  });

  it("K.O.s a base-cost 3+ Baroque Works Character to draw 1 once per turn", () => {
    const game = table("st38-001-main")
      .withBoard("p1", [
        character("cheap", "ST32-001"),
        character("sac", "ST38-006"),
      ])
      .withDeckTop("p1", [
        instance("d1", "ST38-014"),
        instance("d2", "ST38-002"),
        instance("d3", "ST38-002"),
      ])
      .build();

    const handBefore = game.state.players.p1.hand.length;
    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    expect(effectOptions(game.state)).toContain("sac");
    expect(effectOptions(game.state)).not.toContain("cheap");
    game.play({ type: "resolve-effect", optionId: "sac" });
    settle(game);

    expect(boardIds(game, "p1")).not.toContain("sac");
    expect(game.state.players.p1.hand.length).toBe(handBefore + 3);
    expect(
      getLegalActions(game.state, "p1").some(
        (a) => a.type === "activate-main" && a.sourceInstanceId === "p1-leader",
      ),
    ).toBe(false);
  });
});

describe("ST38-003 Ms. All Sunday", () => {
  covers("ST38-003", "[On Play]");
  covers("ST38-003", "[On K.O.]");

  it("makes opponent trash 1 on play and plays a Baroque Works body + debuffs -2000 on K.O.", () => {
    const game = table("st38-003-both")
      .withHand("p1", [
        instance("sunday", "ST38-003"),
        instance("sunday-copy", "ST38-003"),
        instance("ally", "ST38-002"),
      ])
      .withHand("p2", [instance("opp-h1", "ST32-002")])
      .withBoard("p2", [character("opp-b1", "ST32-003")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST38-003" });
    game.play({ type: "resolve-effect", optionId: "opp-h1" });
    expect(game.state.players.p2.trash.map((c) => c.instanceId)).toContain(
      "opp-h1",
    );

    const baseOppPower = currentPower(game.state, "p2", "opp-b1");
    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "sunday" });
    expect(effectOptions(game.state)).toContain("ally");
    expect(effectOptions(game.state)).not.toContain("sunday-copy");
    game.play({ type: "resolve-effect", optionId: "ally" });
    game.play({ type: "resolve-effect", optionId: "opp-b1" });
    settle(game);

    expect(boardIds(game, "p1")).toContain("ally");
    expect(currentPower(game.state, "p2", "opp-b1")).toBe(baseOppPower - 2000);
  });
});

describe("ST38-004", () => {
  covers("ST38-004", "[On Play]");
  covers("ST38-004", "[On K.O.]");

  it("bounces a cost-2-or-less Character on play and on K.O.", () => {
    const game = table("st38-004-both")
      .withHand("p1", [
        instance("bouncer", "ST38-004"),
        instance("poison", "ST38-017"),
      ])
      .withBoard("p2", [
        character("opp-two-1", "ST32-001"),
        character("opp-two-2", "ST32-001"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST38-004" });
    game.play({ type: "resolve-effect", optionId: "opp-two-1" });
    expect(boardIds(game, "p2")).not.toContain("opp-two-1");

    game.play({ type: "activate-main", cardNumber: "ST38-017" });
    game.play({ type: "resolve-effect", optionId: "done" });
    game.play({ type: "resolve-effect", optionId: "bouncer" });
    game.play({ type: "resolve-effect", optionId: "opp-two-2" });
    settle(game);

    expect(boardIds(game, "p2")).not.toContain("opp-two-2");
  });
});

describe("ST38-005 Miss Doublefinger(Zala)", () => {
  covers("ST38-005", "[Blocker]");
  covers("ST38-005", "[On Play]");
  covers("ST38-005", "[On K.O.]");

  it("scries 3 and cycles 1 on play and on K.O., and blocks attacks", () => {
    const game = table("st38-005-play-ko")
      .withHand("p1", [instance("zala", "ST38-005")])
      .withDeckTop("p1", [
        instance("top1", "ST38-002"),
        instance("top2", "ST38-014"),
        instance("top3", "ST38-006"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST38-005" });
    settle(game);
    expect(boardIds(game, "p1")).toContain("zala");

    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "zala" });
    settle(game);
    expect(boardIds(game, "p1")).not.toContain("zala");

    const def = defending("st38-005-block")
      .withBoard("p1", [character("zala-blk", "ST38-005")])
      .build();
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.play({ type: "block", blockerInstanceId: "zala-blk" });
    expect(
      def.state.players.p1.board.find((c) => c.instanceId === "zala-blk")
        ?.rested,
    ).toBe(true);
  });
});

describe("ST38-006", () => {
  covers("ST38-006", "[On K.O.]");

  it("draws 2 when K.O.'d under a Baroque Works Leader", () => {
    const game = table("st38-006-ko")
      .withBoard("p1", [character("draw2", "ST38-006")])
      .build();

    const before = game.state.players.p1.hand.length;
    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "draw2" });
    settle(game);
    expect(game.state.players.p1.hand.length).toBe(before + 3);
  });
});

describe("ST38-007 Miss.MerryChristmas(Drophy)", () => {
  covers("ST38-007", "[Blocker]");
  covers("ST38-007", "[On K.O.]");

  it("blocks and draws 1 on K.O. when hand has 4 or fewer cards", () => {
    const def = defending("st38-007-block-ko")
      .withHand("p1", [instance("h1", "ST38-002")])
      .withBoard("p1", [character("drophy", "ST38-007")])
      .withBoard("p2", [character("big", "ST38-002")])
      .build();

    const before = def.state.players.p1.hand.length;
    def.play({
      type: "attack",
      attackerInstanceId: "big",
      targetInstanceId: "p1-leader",
    });
    def.play({ type: "block", blockerInstanceId: "drophy" });
    declineDefence(def);
    settle(def);

    expect(boardIds(def, "p1")).not.toContain("drophy");
    expect(def.state.players.p1.hand.length).toBe(before + 1);
  });
});

describe("ST38-008 Mr.0(Crocodile)", () => {
  covers("ST38-008", "[On Play]");
  covers("ST38-008", "[On K.O.]");

  it("replays a cost <= 5 Baroque Works Character from trash on play and K.O.s opponent cost <= 5 on K.O.", () => {
    const game = table("st38-008-both")
      .withHand("p1", [instance("croc", "ST38-008")])
      .withTrash("p1", [instance("revive", "ST38-002")])
      .withBoard("p2", [character("opp-body", "ST32-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST38-008" });
    game.play({ type: "resolve-effect", optionId: "play-from-trash" });
    game.play({ type: "resolve-effect", optionId: "revive" });
    settle(game);
    expect(boardIds(game, "p1")).toContain("revive");

    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "croc" });
    game.play({ type: "resolve-effect", optionId: "ko-opponent" });
    game.play({ type: "resolve-effect", optionId: "opp-body" });
    settle(game);
    expect(boardIds(game, "p2")).not.toContain("opp-body");
  });
});

describe("ST38-009 Mr.1(Daz.Bonez)", () => {
  covers("ST38-009", "static");

  it("gains [Rush] at 10+ cards in trash and not at 9", () => {
    const nine = table("st38-009-nine")
      .withHand("p1", [instance("mr1", "ST38-009")])
      .withTrash("p1", fillerTrash(9))
      .build();
    nine.play({ type: "play-card", cardNumber: "ST38-009" });
    expect(
      getLegalActions(nine.state, "p1").some(
        (a) => a.type === "attack" && a.attackerInstanceId === "mr1",
      ),
    ).toBe(false);

    const ten = table("st38-009-ten")
      .withHand("p1", [instance("mr1", "ST38-009")])
      .withTrash("p1", fillerTrash(10))
      .build();
    ten.play({ type: "play-card", cardNumber: "ST38-009" });
    expect(
      getLegalActions(ten.state, "p1").some(
        (a) => a.type === "attack" && a.attackerInstanceId === "mr1",
      ),
    ).toBe(true);
  });
});

describe("ST38-010 Mr.2.Bon.Kurei(Bentham)", () => {
  covers("ST38-010", "[On K.O.]");

  it("plays a cost <= 5 Baroque Works Character from hand on K.O.", () => {
    const game = table("st38-010-ko")
      .withBoard("p1", [character("bon", "ST38-010")])
      .withHand("p1", [instance("from-hand", "ST38-002")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "bon" });
    game.play({ type: "resolve-effect", optionId: "from-hand" });
    settle(game);

    expect(boardIds(game, "p1")).toContain("from-hand");
  });
});

describe("ST38-011 Mr.3(Galdino)", () => {
  covers("ST38-011", "[On Play]");
  covers("ST38-011", "[On K.O.]");

  it("draws 1 and trashes 1 on play, and K.O.s opponent cost <= 2 on K.O.", () => {
    const game = table("st38-011-both")
      .withHand("p1", [
        instance("mr3", "ST38-011"),
        instance("drop", "ST38-002"),
      ])
      .withBoard("p2", [character("opp-two", "ST32-001")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST38-011" });
    game.play({ type: "resolve-effect", optionId: "drop" });
    expect(game.state.players.p1.trash.map((c) => c.instanceId)).toContain(
      "drop",
    );

    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "mr3" });
    game.play({ type: "resolve-effect", optionId: "opp-two" });
    settle(game);
    expect(boardIds(game, "p2")).not.toContain("opp-two");
  });
});

describe("ST38-012", () => {
  covers("ST38-012", "[Activate: Main]");

  it("bottom-decks 2 Baroque Works cards from trash for +2000 through opponent's next turn", () => {
    const game = table("st38-012-main")
      .withBoard("p1", [character("mr4", "ST38-012")])
      .withTrash("p1", [
        instance("bw1", "ST38-002"),
        instance("bw2", "ST38-014"),
      ])
      .build();

    const base = currentPower(game.state, "p1", "mr4");
    game.play({ type: "activate-main", cardNumber: "ST38-012" });
    game.play({ type: "resolve-effect", optionId: "bw1" });
    game.play({ type: "resolve-effect", optionId: "bw2" });
    settle(game);

    expect(currentPower(game.state, "p1", "mr4")).toBe(base + 2000);
    expect(game.state.players.p1.trash.length).toBe(0);

    game.pass();
    expect(currentPower(game.state, "p1", "mr4")).toBe(base + 2000);
  });
});

describe("ST38-013 Mr.5(Gem)", () => {
  covers("ST38-013", "[On Play]");
  covers("ST38-013", "[On K.O.]");

  it("K.O.s opponent cost <= 5 when opponent has 2+ base-cost 4+ bodies, and discards 2 on K.O. at 6+ hand", () => {
    const game = table("st38-013-both")
      .withHand("p1", [instance("mr5", "ST38-013")])
      .withBoard("p2", [
        character("opp4a", "ST38-003"),
        character("opp4b", "ST38-005"),
      ])
      .withHand("p2", [
        instance("oh1", "ST32-002"),
        instance("oh2", "ST32-002"),
        instance("oh3", "ST32-002"),
        instance("oh4", "ST32-002"),
        instance("oh5", "ST32-002"),
        instance("oh6", "ST32-002"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST38-013" });
    game.play({ type: "resolve-effect", optionId: "opp4a" });
    settle(game);
    expect(boardIds(game, "p2")).not.toContain("opp4a");

    const oppHandBefore = game.state.players.p2.hand.length;
    game.play({ type: "activate-main", cardNumber: "ST38-001" });
    game.play({ type: "resolve-effect", optionId: "mr5" });
    settle(game);
    expect(game.state.players.p2.hand.length).toBe(oppHandBefore - 2);
  });
});

describe("ST38-015 Don't Be So Full of Yourself. Fish Bait.", () => {
  covers("ST38-015", "[Main]");
  covers("ST38-015", "[Counter]");

  it("bottom-decks a cost <= 2 Character as Main and gives +3000 to Leader as Counter", () => {
    const game = table("st38-015-main")
      .withHand("p1", [instance("ev15", "ST38-015")])
      .withBoard("p2", [character("opp-two", "ST32-001")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST38-015" });
    game.play({ type: "resolve-effect", optionId: "opp-two" });
    game.play({ type: "resolve-effect", optionId: "to-deck-bottom" });
    expect(boardIds(game, "p2")).not.toContain("opp-two");

    const def = defending("st38-015-counter")
      .withHand("p1", [
        instance("ev15-c", "ST38-015"),
        instance("spare", "ST38-004"),
      ])
      .build();
    const lifeBefore = def.state.players.p1.life.length;
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.pass();
    def.play({ type: "activate-counter-event", cardNumber: "ST38-015" });
    declineDefence(def);
    expect(def.state.players.p1.life.length).toBe(lifeBefore);
  });
});

describe("ST38-016 Do You Realize Who I Am?!", () => {
  covers("ST38-016", "[Main]");
  covers("ST38-016", "[Counter]");

  it("recovers a Baroque Works card from trash as Main and gives +4000 Counter at 10+ trash", () => {
    const game = table("st38-016-main")
      .withHand("p1", [instance("ev16", "ST38-016")])
      .withTrash("p1", [instance("prize", "ST38-008")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST38-016" });
    game.play({ type: "resolve-effect", optionId: "prize" });
    expect(handNumbers(game, "p1")).toContain("ST38-008");

    const def = defending("st38-016-counter")
      .withHand("p1", [
        instance("ev16-c", "ST38-016"),
        instance("spare", "ST38-004"),
      ])
      .withTrash("p1", fillerTrash(10))
      .build();
    const lifeBefore = def.state.players.p1.life.length;
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.pass();
    def.play({ type: "activate-counter-event", cardNumber: "ST38-016" });
    declineDefence(def);
    expect(def.state.players.p1.life.length).toBe(lifeBefore);
  });
});

describe("ST38-017 I've Won. Soon the Poison Will Start to Take Effect.", () => {
  covers("ST38-017", "[Main]");
  covers("ST38-017", "[Trigger]");

  it("K.O.s opponent cost <= 5 and own Baroque Works Character as Main", () => {
    const game = table("st38-017-main")
      .withHand("p1", [instance("ev17", "ST38-017")])
      .withBoard("p1", [character("own-bw", "ST38-002")])
      .withBoard("p2", [character("opp-5", "ST32-002")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST38-017" });
    game.play({ type: "resolve-effect", optionId: "opp-5" });
    game.play({ type: "resolve-effect", optionId: "own-bw" });
    expect(boardIds(game, "p2")).not.toContain("opp-5");
    expect(boardIds(game, "p1")).not.toContain("own-bw");
  });

  it("activates its Main effect as a Trigger from Life", () => {
    const def = defending("st38-017-trigger")
      .withLife("p1", [instance("life-poison", "ST38-017")])
      .withBoard("p2", [character("opp-5", "ST32-002")])
      .build();

    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    declineDefence(def);
    def.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    def.play({ type: "resolve-effect", optionId: "opp-5" });
    settle(def);

    expect(boardIds(def, "p2")).not.toContain("opp-5");
  });
});
