import { describe, expect, it } from "vitest";
import { currentPower, getLegalActions } from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import { deckManifests, validateDeck } from "@one-piece-sim/decks";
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
    .withLeader("p1", "ST37-001");

const defending = (seed: string) =>
  scenario()
    .decks(P1, P2)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .withLeader("p1", "ST37-001");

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

describe("ST37-001 Monkey.D.Luffy", () => {
  covers("ST37-001", "[When Attacking]");
  covers("ST37-001", "static");

  it("draws 2 on attack and trashes down to 7 cards at end of turn", () => {
    const game = table("st37-001-attack")
      .withHand("p1", [
        instance("h1", "ST37-004"),
        instance("h2", "ST37-004"),
        instance("h3", "ST37-004"),
        instance("h4", "ST37-004"),
        instance("h5", "ST37-004"),
        instance("h6", "ST37-004"),
        instance("h7", "ST37-004"),
      ])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    declineDefence(game);
    expect(game.state.players.p1.hand.length).toBe(9);

    game.pass();
    settle(game);
    expect(game.state.players.p1.hand.length).toBe(7);
  });

  it("restricts the deck to {Alabasta} cards", () => {
    const manifest =
      deckManifests["(Red/Blue) Monkey.D.Luffy - Starter Deck 37"]!;
    const { errors } = validateDeck({
      leader: manifest.leader,
      cards: { ...manifest.cards, "ST37-004": 3, "ST21-014": 1 },
    });
    expect(errors).toContain(
      "ST21-014 is not a {Alabasta} type card, which ST37-001 restricts the deck to.",
    );
  });
});

describe("ST37-002 Usopp", () => {
  covers("ST37-002", "[Blocker]");
  covers("ST37-002", "[On K.O.]");

  it("blocks and K.O.s an opposing Character with 2000 power or less on K.O.", () => {
    const def = defending("st37-002-block-ko")
      .withBoard("p1", [character("usopp", "ST37-002")])
      .withBoard("p2", [character("opp-small", "ST37-005")])
      .build();

    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.play({ type: "block", blockerInstanceId: "usopp" });
    declineDefence(def);
    def.play({ type: "resolve-effect", optionId: "opp-small" });
    settle(def);

    expect(boardIds(def, "p1")).not.toContain("usopp");
    expect(boardIds(def, "p2")).not.toContain("opp-small");
  });
});

describe("ST37-003 Sanji", () => {
  covers("ST37-003", "[On Play]");

  it("K.O.s an opposing Character with 4000 base power or less under an Alabasta Leader", () => {
    const game = table("st37-003-play")
      .withHand("p1", [instance("sanji", "ST37-003")])
      .withBoard("p2", [
        character("opp-4k", "ST37-008"),
        character("opp-6k", "ST37-004"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST37-003" });
    expect(effectOptions(game.state)).toContain("opp-4k");
    expect(effectOptions(game.state)).not.toContain("opp-6k");
    game.play({ type: "resolve-effect", optionId: "opp-4k" });

    expect(boardIds(game, "p2")).not.toContain("opp-4k");
  });
});

describe("ST37-005 Nami", () => {
  covers("ST37-005", "[Activate: Main]");

  it("trashes itself to give an opposing Character -2000 power this turn", () => {
    const game = table("st37-005-main")
      .withBoard("p1", [character("nami", "ST37-005")])
      .withBoard("p2", [character("opp-b", "ST37-004")])
      .build();

    const base = currentPower(game.state, "p2", "opp-b");
    game.play({ type: "activate-main", cardNumber: "ST37-005" });
    game.play({ type: "resolve-effect", optionId: "opp-b" });

    expect(boardIds(game, "p1")).not.toContain("nami");
    expect(currentPower(game.state, "p2", "opp-b")).toBe(base - 2000);
  });
});

describe("ST37-006 Portgas.D.Ace", () => {
  covers("ST37-006", "[Blocker]");
  covers("ST37-006", "[On Play]");

  it("gives an opposing Character -3000 on play and blocks attacks", () => {
    const game = table("st37-006-play")
      .withHand("p1", [instance("ace", "ST37-006")])
      .withBoard("p2", [character("opp-b", "ST37-004")])
      .build();

    const base = currentPower(game.state, "p2", "opp-b");
    game.play({ type: "play-card", cardNumber: "ST37-006" });
    game.play({ type: "resolve-effect", optionId: "opp-b" });
    expect(currentPower(game.state, "p2", "opp-b")).toBe(base - 3000);

    const def = defending("st37-006-block")
      .withBoard("p1", [character("ace-blk", "ST37-006")])
      .build();
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.play({ type: "block", blockerInstanceId: "ace-blk" });
    expect(
      def.state.players.p1.board.find((c) => c.instanceId === "ace-blk")
        ?.rested,
    ).toBe(true);
  });
});

describe("ST37-007 Monkey.D.Luffy", () => {
  covers("ST37-007", "[Rush]");
  covers("ST37-007", "[Activate: Main]");

  it("has [Rush] and trashes 1 to negate an opposing 10000-or-less Character", () => {
    const game = table("st37-007-rush-main")
      .withHand("p1", [
        instance("luffy", "ST37-007"),
        instance("cost-card", "ST37-004"),
      ])
      .withBoard("p2", [character("opp-blk", "ST37-006")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST37-007" });
    expect(
      getLegalActions(game.state, "p1").some(
        (a) => a.type === "attack" && a.attackerInstanceId === "luffy",
      ),
    ).toBe(true);

    game.play({ type: "activate-main", cardNumber: "ST37-007" });
    game.play({ type: "resolve-effect", optionId: "cost-card" });
    game.play({ type: "resolve-effect", optionId: "opp-blk" });
    game.play({
      type: "attack",
      attackerInstanceId: "luffy",
      targetInstanceId: "p2-leader",
    });
    expect(
      getLegalActions(game.state, "p2").some(
        (a) => a.type === "block" && a.blockerInstanceId === "opp-blk",
      ),
    ).toBe(false);
  });
});

describe("ST37-008 Roronoa Zoro", () => {
  covers("ST37-008", "static");

  it("gains +1000 power with 1 DON!! attached", () => {
    const game = table("st37-008-don")
      .withBoard("p1", [character("zoro", "ST37-008")])
      .build();

    expect(currentPower(game.state, "p1", "zoro")).toBe(4000);
    game.play({ type: "attach-don", targetInstanceId: "zoro" });
    expect(currentPower(game.state, "p1", "zoro")).toBe(6000);
  });
});

describe("ST37-009 Igaram", () => {
  covers("ST37-009", "static");

  it("places itself at bottom of deck to save an Alabasta Character from opponent removal", () => {
    const def = defending("st37-009-replace")
      .withBoard("p1", [
        character("igaram", "ST37-009"),
        character("protected", "ST37-003"),
      ])
      .withHand("p2", [instance("opp-ko", "ST38-017")])
      .build();

    def.play({ type: "activate-main", cardNumber: "ST38-017" });
    def.play({ type: "resolve-effect", optionId: "protected" });
    def.play({
      type: "resolve-effect",
      summary: "Place Igaram at the bottom of your deck to save Sanji",
    });
    settle(def);

    expect(boardIds(def, "p1")).toContain("protected");
    expect(boardIds(def, "p1")).not.toContain("igaram");
    expect(def.state.players.p1.deck.at(-1)?.instanceId).toBe("igaram");
  });
});

describe("ST37-010 Koza", () => {
  covers("ST37-010", "[On Play]");
  covers("ST37-010", "[On K.O.]");

  it("draws 1 and trashes 1 on play, and makes opponent trash 1 on K.O.", () => {
    const game = table("st37-010-play")
      .withHand("p1", [
        instance("koza", "ST37-010"),
        instance("drop", "ST37-004"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST37-010" });
    game.play({ type: "resolve-effect", optionId: "drop" });
    expect(game.state.players.p1.trash.map((c) => c.instanceId)).toContain(
      "drop",
    );

    const def = defending("st37-010-ko")
      .withBoard("p1", [character("koza-b", "ST37-010", { rested: true })])
      .withHand("p2", [instance("opp-h1", "ST32-001")])
      .build();
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "koza-b",
    });
    declineDefence(def);
    def.play({ type: "resolve-effect", optionId: "opp-h1" });
    expect(def.state.players.p2.trash.map((c) => c.instanceId)).toContain(
      "opp-h1",
    );
  });
});

describe("ST37-012 Chaka & Pell", () => {
  covers("ST37-012", "[Rush]");
  covers("ST37-012", "[On Your Opponent's Attack]");

  it("has [Rush] and redirects an opponent's attack by trashing 1 from hand", () => {
    const game = table("st37-012-rush")
      .withHand("p1", [instance("cp", "ST37-012")])
      .build();
    game.play({ type: "play-card", cardNumber: "ST37-012" });
    expect(
      getLegalActions(game.state, "p1").some(
        (a) => a.type === "attack" && a.attackerInstanceId === "cp",
      ),
    ).toBe(true);

    const def = defending("st37-012-redirect")
      .withBoard("p1", [character("cp-def", "ST37-012")])
      .withHand("p1", [instance("cost-h", "ST37-004")])
      .build();
    const lifeBefore = def.state.players.p1.life.length;
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    applyOptional(def);
    def.play({ type: "resolve-effect", optionId: "cost-h" });
    declineDefence(def);

    expect(def.state.players.p1.life.length).toBe(lifeBefore);
    expect(def.state.players.p1.trash.map((c) => c.instanceId)).toContain(
      "cost-h",
    );
  });
});

describe("ST37-013 Nefeltari Vivi & Karoo", () => {
  covers("ST37-013", "[Activate: Main]");
  covers("ST37-013", "[On K.O.]");

  it("gives 1 rested DON!! and forces opponent discard at 5+ hand, and plays cost <= 5 on K.O.", () => {
    const game = table("st37-013-main")
      .withBoard("p1", [character("vk", "ST37-013")])
      .withHand("p1", [instance("c1", "ST37-004"), instance("c2", "ST37-005")])
      .withHand("p2", [
        instance("oh1", "ST32-001"),
        instance("oh2", "ST32-001"),
        instance("oh3", "ST32-001"),
        instance("oh4", "ST32-001"),
        instance("oh5", "ST32-001"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST37-005" });
    game.play({ type: "activate-main", cardNumber: "ST37-013" });
    game.play({ type: "resolve-effect", optionId: "c1" });
    settle(game);
    expect(game.state.players.p2.hand.length).toBe(4);

    const def = defending("st37-013-ko")
      .withBoard("p1", [character("vk-b", "ST37-013", { rested: true })])
      .withHand("p1", [instance("from-hand", "ST37-004")])
      .build();
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "vk-b",
    });
    declineDefence(def);
    def.play({ type: "resolve-effect", optionId: "from-hand" });
    expect(boardIds(def, "p1")).toContain("from-hand");
  });
});

describe("ST37-014 Eyelashes", () => {
  covers("ST37-014", "static");

  it("gains [Blocker] only when all own Characters are Alabasta", () => {
    const pure = defending("st37-014-pure")
      .withBoard("p1", [
        character("camel", "ST37-014"),
        character("ally", "ST37-004"),
      ])
      .build();
    pure.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    expect(
      getLegalActions(pure.state, "p1").some(
        (a) => a.type === "block" && a.blockerInstanceId === "camel",
      ),
    ).toBe(true);

    const mixed = defending("st37-014-mixed")
      .withBoard("p1", [
        character("camel", "ST37-014"),
        character("outsider", "ST32-001"),
      ])
      .build();
    mixed.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    expect(
      getLegalActions(mixed.state, "p1").some(
        (a) => a.type === "block" && a.blockerInstanceId === "camel",
      ),
    ).toBe(false);
  });
});

describe("ST37-015 You're the One Who's a Minnow!!!", () => {
  covers("ST37-015", "[Counter]");
  covers("ST37-015", "[Trigger]");

  it("gives +4000 Counter with only Alabasta Characters and trashes <= 5000 on Trigger", () => {
    const def = defending("st37-015-counter")
      .withBoard("p1", [character("ally", "ST37-004")])
      .withHand("p1", [
        instance("ev15", "ST37-015"),
        instance("spare", "ST37-004"),
      ])
      .build();
    const lifeBefore = def.state.players.p1.life.length;
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.pass();
    def.play({ type: "activate-counter-event", cardNumber: "ST37-015" });
    declineDefence(def);
    expect(def.state.players.p1.life.length).toBe(lifeBefore);

    const trig = defending("st37-015-trigger")
      .withLife("p1", [instance("life15", "ST37-015")])
      .withBoard("p2", [character("opp-5k", "ST37-008")])
      .build();
    trig.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    declineDefence(trig);
    trig.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    trig.play({ type: "resolve-effect", optionId: "opp-5k" });
    expect(boardIds(trig, "p2")).not.toContain("opp-5k");
  });
});

describe("ST37-016 You Still Don't Get It!!", () => {
  covers("ST37-016", "[Main]");
  covers("ST37-016", "[Counter]");

  it("K.O.s <= 3000 base power as Main and gives +3000 to Leader as Counter", () => {
    const game = table("st37-016-main")
      .withHand("p1", [instance("ev16", "ST37-016")])
      .withBoard("p2", [
        character("opp-3k", "ST37-003"),
        character("opp-4k", "ST37-008"),
      ])
      .build();
    game.play({ type: "activate-main", cardNumber: "ST37-016" });
    expect(effectOptions(game.state)).toContain("opp-3k");
    expect(effectOptions(game.state)).not.toContain("opp-4k");
    game.play({ type: "resolve-effect", optionId: "opp-3k" });
    expect(boardIds(game, "p2")).not.toContain("opp-3k");

    const def = defending("st37-016-counter")
      .withHand("p1", [
        instance("ev16-c", "ST37-016"),
        instance("spare", "ST37-004"),
      ])
      .build();
    const lifeBefore = def.state.players.p1.life.length;
    def.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    def.pass();
    def.play({ type: "activate-counter-event", cardNumber: "ST37-016" });
    declineDefence(def);
    expect(def.state.players.p1.life.length).toBe(lifeBefore);
  });
});

describe("ST37-017 I'm Gonna Defeat You!!!", () => {
  covers("ST37-017", "[Main]");
  covers("ST37-017", "[Trigger]");

  it("trashes <= 10000 base power as Main and debuffs opponent Leader or Character -3000 on Trigger", () => {
    const game = table("st37-017-main")
      .withHand("p1", [instance("ev17", "ST37-017")])
      .withBoard("p1", [character("ally", "ST37-004")])
      .withBoard("p2", [character("opp-big", "ST37-007")])
      .build();
    game.play({ type: "activate-main", cardNumber: "ST37-017" });
    game.play({ type: "resolve-effect", optionId: "opp-big" });
    expect(boardIds(game, "p2")).not.toContain("opp-big");

    const trig = defending("st37-017-trigger")
      .withLife("p1", [instance("life17", "ST37-017")])
      .withBoard("p2", [character("opp-b", "ST37-004")])
      .build();
    const base = currentPower(trig.state, "p2", "opp-b");
    trig.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    declineDefence(trig);
    trig.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    trig.play({ type: "resolve-effect", optionId: "opp-b" });
    expect(currentPower(trig.state, "p2", "opp-b")).toBe(base - 3000);
  });
});
