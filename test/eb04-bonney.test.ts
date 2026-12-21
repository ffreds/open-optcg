import { describe, expect, it } from "vitest";
import { loadDeck, requireSupportedDeck } from "@one-piece-sim/decks";
import {
  currentPower,
  effectiveCost,
  getLegalActions,
  hasKeyword,
  observe,
  playCostFromHand,
} from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import { character, covers, instance, scenario } from "./support/index.js";

const DECK = "(Red/Yellow) Jewelry Bonney - Official Feature Deck";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

const table = (seed: string) =>
  scenario().decks(DECK, OPPONENT).seed(seed).atTurn(11, { active: "p1" });

const defending = (seed: string) =>
  scenario().decks(DECK, OPPONENT).seed(seed).atTurn(12, { active: "p2" });

const triggering = (seed: string) =>
  scenario().decks(OPPONENT, DECK).seed(seed).atTurn(11, { active: "p1" });

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

function settle(game: {
  state: GameState;
  play: (matcher: { type: "resolve-effect" }) => unknown;
}) {
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
}

const declineDefence = (game: {
  state: { phase: string };
  pass: () => void;
}) => {
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
};

const attackTargets = (
  game: {
    legalActions: (
      player: "p1" | "p2",
    ) => { type: string; attackerInstanceId?: string }[];
  },
  player: "p1" | "p2",
  attackerInstanceId: string,
): (string | undefined)[] =>
  game
    .legalActions(player)
    .filter(
      (action) =>
        action.type === "attack" &&
        action.attackerInstanceId === attackerInstanceId,
    )
    .map(
      (action) => (action as { targetInstanceId?: string }).targetInstanceId,
    );

describe("EB-04 Red/Yellow Jewelry Bonney deck list", () => {
  it("loads a 50-card list behind EB04-001", () => {
    const manifest = requireSupportedDeck(DECK);
    expect(manifest.leader).toBe("EB04-001");
    expect(loadDeck(DECK)).toHaveLength(50);
  });
});

describe("EB04-001 Jewelry Bonney (Leader)", () => {
  covers("EB04-001", "[Opponent's Turn]");

  it("defends at 7000 once its own Life is down to one", () => {
    const game = defending("eb04-001-low").withLife("p1", 1).build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
  });

  it("stays 5000 one Life card above the line", () => {
    const game = defending("eb04-001-high").withLife("p1", 2).build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5000);
  });

  it("gains nothing on its controller's own turn", () => {
    const game = table("eb04-001-own-turn").withLife("p1", 1).build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5000);
  });
});

describe("EB04-001 Jewelry Bonney's activation", () => {
  covers("EB04-001", "[Activate: Main]");

  it("debuffs a Character and trades a Life card for a card in hand", () => {
    const game = table("eb04-001-activate")
      .withLife("p1", 2)
      .withBoard("p2", [character("target", "ST31-002")])
      .build();

    const handBefore = game.state.players.p1.hand.length;
    const lifeCard = game.state.players.p1.life[0]!.instanceId;
    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    game.play({ type: "resolve-effect", optionId: "target" });
    settle(game);

    expect(currentPower(game.state, "p2", "target")).toBe(5000);
    expect(game.state.players.p1.life).toHaveLength(1);
    expect(game.state.players.p1.hand).toHaveLength(handBefore + 1);
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      lifeCard,
    );
  });

  it("stops trading Life at one card, and still lands the debuff", () => {
    const game = table("eb04-001-no-trade")
      .withLife("p1", 1)
      .withBoard("p2", [character("target", "ST31-002")])
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    game.play({ type: "resolve-effect", optionId: "target" });
    settle(game);

    expect(currentPower(game.state, "p2", "target")).toBe(5000);
    expect(game.state.players.p1.life).toHaveLength(1);
  });

  it("is offered once a turn", () => {
    const game = table("eb04-001-once").withLife("p1", 2).build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    settle(game);

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "p1-leader",
        ),
    ).toBe(false);
  });
});

describe("EB04-007 Roronoa Zoro", () => {
  covers("EB04-007", "[On Play]");

  it("hands the Leader +2000 that is still up on the opponent's turn", () => {
    const game = table("eb04-007-on-play")
      .withLife("p1", 2)
      .withHand("p1", [instance("zoro", "EB04-007")])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-007" });
    settle(game);

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
    game.pass();
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
  });
});

describe("EB04-007 Roronoa Zoro's activation", () => {
  covers("EB04-007", "[Activate: Main]");

  it("buys [Rush: Character] against an 8000 and swings the turn it lands", () => {
    const game = table("eb04-007-rush")
      .withHand("p1", [instance("zoro", "EB04-007")])
      .withBoard("p2", [character("vista", "OP16-011", { rested: true })])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-007" });
    settle(game);
    expect(attackTargets(game, "p1", "zoro")).toEqual([]);

    game.play({ type: "activate-main", sourceInstanceId: "zoro" });
    settle(game);

    expect(attackTargets(game, "p1", "zoro")).toEqual(["vista"]);
  });

  it("reports the granted [Rush: Character] to every observer of the board", () => {
    const game = table("eb04-007-rush-observed")
      .withHand("p1", [instance("zoro", "EB04-007")])
      .withBoard("p2", [character("vista", "OP16-011", { rested: true })])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-007" });
    settle(game);
    game.play({ type: "activate-main", sourceInstanceId: "zoro" });
    settle(game);

    expect(hasKeyword(game.state, "p1", "zoro", "Rush: Character")).toBe(true);
    const board = observe(game.state, "p1").self.board;
    const zoro = board.find((card) => card.instanceId === "zoro")!;
    expect(zoro.effectiveKeywords).toContain("Rush: Character");
    expect(zoro.effectiveKeywords).not.toContain("Rush");
  });

  it("is not offered when the opponent's biggest body is under 8000", () => {
    const game = table("eb04-007-no-target")
      .withBoard("p1", [character("zoro", "EB04-007", { playedTurn: 1 })])
      .withBoard("p2", [character("jinbe", "ST31-002")])
      .build();

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "zoro",
        ),
    ).toBe(false);
  });

  it("reads current power, so the Leader's own −1000 switches it off", () => {
    const game = table("eb04-007-current-power")
      .withBoard("p1", [character("zoro", "EB04-007", { playedTurn: 1 })])
      .withBoard("p2", [character("vista", "OP16-011", { rested: true })])
      .build();

    const zoroOffered = () =>
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "zoro",
        );

    expect(currentPower(game.state, "p2", "vista")).toBe(8000);
    expect(zoroOffered()).toBe(true);

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    game.play({ type: "resolve-effect", optionId: "vista" });
    settle(game);

    expect(currentPower(game.state, "p2", "vista")).toBe(7000);
    expect(zoroOffered()).toBe(false);
  });
});

describe("EB04-052 Sanji", () => {
  covers("EB04-052", "[When Attacking]");

  it("attacks as whatever the opponent's Leader currently is", () => {
    const game = table("eb04-052-attacking")
      .withBoard("p1", [character("sanji", "EB04-052", { playedTurn: 1 })])
      .build();

    expect(currentPower(game.state, "p1", "sanji")).toBe(4000);
    game.play({ type: "attack", attackerInstanceId: "sanji" });
    settle(game);

    expect(currentPower(game.state, "p1", "sanji")).toBe(
      currentPower(game.state, "p2", "p2-leader"),
    );
    expect(currentPower(game.state, "p1", "sanji")).toBe(5000);
  });

  it("copies 5000 from a Leader holding DON!! it was given last turn", () => {
    const game = table("eb04-052-defender-don")
      .withBoard("p1", [character("sanji", "EB04-052", { playedTurn: 1 })])
      .withGivenDon("p2", "p2-leader", 2)
      .build();

    game.play({ type: "attack", attackerInstanceId: "sanji" });
    settle(game);

    // CR 6-5-5-2: attached DON!! grant +1000 only during their controller's turn, so p2's Leader stays 5000 on p1's turn
    expect(currentPower(game.state, "p1", "sanji")).toBe(5000);
  });

  it("copies base power, so DON!! given to Sanji stacks on top", () => {
    const game = table("eb04-052-base")
      .withBoard("p1", [character("sanji", "EB04-052", { playedTurn: 1 })])
      .withGivenDon("p1", "sanji", 2)
      .build();

    game.play({ type: "attack", attackerInstanceId: "sanji" });
    settle(game);

    expect(currentPower(game.state, "p1", "sanji")).toBe(7000);
  });
});

describe("EB04-052 Sanji's On K.O.", () => {
  covers("EB04-052", "[On K.O.]");

  it("replaces itself with a yellow 6000-or-less body out of hand", () => {
    const game = defending("eb04-052-on-ko")
      .withLife("p1", 2)
      .withBoard("p1", [
        character("sanji", "EB04-052", { rested: true, playedTurn: 1 }),
      ])
      .withHand("p1", [
        instance("franky", "ST29-010"),
        instance("zoro", "EB04-007"),
      ])
      .withBoard("p2", [character("jinbe", "ST31-002", { playedTurn: 1 })])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "jinbe",
      targetInstanceId: "sanji",
    });
    declineDefence(game);

    expect(effectOptions(game.state)).toEqual(["franky", "done"]);
    game.play({ type: "resolve-effect", optionId: "franky" });
    settle(game);

    expect(
      game.state.players.p1.board.map((card) => card.instanceId),
    ).toContain("franky");
  });

  it("offers nothing while its controller still holds three Life cards", () => {
    const game = defending("eb04-052-high-life")
      .withLife("p1", 3)
      .withBoard("p1", [
        character("sanji", "EB04-052", { rested: true, playedTurn: 1 }),
      ])
      .withHand("p1", [instance("franky", "ST29-010")])
      .withBoard("p2", [character("jinbe", "ST31-002", { playedTurn: 1 })])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "jinbe",
      targetInstanceId: "sanji",
    });
    declineDefence(game);
    settle(game);

    expect(
      game.state.players.p1.board.map((card) => card.instanceId),
    ).not.toContain("franky");
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "franky",
    );
  });
});

describe("EB04-054 Bartholomew Kuma", () => {
  covers("EB04-054", "[On Play]");

  it("banks the top card of the deck on Life at two Life cards", () => {
    const game = table("eb04-054-on-play")
      .withLife("p1", 2)
      .withHand("p1", [instance("kuma", "EB04-054")])
      .withDeckTop("p1", [instance("banked", "ST29-010")])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-054" });
    settle(game);

    expect(game.state.players.p1.life).toHaveLength(3);
    expect(game.state.players.p1.life[0]?.instanceId).toBe("banked");
    expect(game.state.players.p1.life[0]?.faceUp).toBeFalsy();
  });

  it("banks nothing at three Life cards", () => {
    const game = table("eb04-054-high-life")
      .withLife("p1", 3)
      .withHand("p1", [instance("kuma", "EB04-054")])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-054" });
    settle(game);

    expect(game.state.players.p1.life).toHaveLength(3);
  });
});

describe("EB04-054 Bartholomew Kuma's On K.O.", () => {
  covers("EB04-054", "[On K.O.]");

  it("moves a card off the opponent's Life into their hand, at any Life total", () => {
    const game = defending("eb04-054-on-ko")
      .withBoard("p1", [
        character("kuma", "EB04-054", { rested: true, playedTurn: 1 }),
      ])
      .withBoard("p2", [character("vista", "OP16-011", { playedTurn: 1 })])
      .build();

    const opposingLife = game.state.players.p2.life.length;
    const topLife = game.state.players.p2.life[0]!.instanceId;
    game.play({
      type: "attack",
      attackerInstanceId: "vista",
      targetInstanceId: "kuma",
    });
    declineDefence(game);
    settle(game);

    expect(game.state.players.p2.life).toHaveLength(opposingLife - 1);
    expect(game.state.players.p2.hand.map((card) => card.instanceId)).toContain(
      topLife,
    );
  });
});

describe("EB04-056 Pacifista", () => {
  covers("EB04-056", "static");

  it("blocks once its controller is out of Life under a [Jewelry Bonney]", () => {
    const game = defending("eb04-056-blocker")
      .withLife("p1", 0)
      .withBoard("p1", [character("pacifista", "EB04-056")])
      .withBoard("p2", [character("jinbe", "ST31-002", { playedTurn: 1 })])
      .build();

    expect(hasKeyword(game.state, "p1", "pacifista", "Blocker")).toBe(true);
    game.play({
      type: "attack",
      attackerInstanceId: "jinbe",
      targetInstanceId: "p1-leader",
    });
    game.play({ type: "block", blockerInstanceId: "pacifista" });

    expect(game.state.activeAttack?.targetInstanceId).toBe("pacifista");
  });

  it("does not block with one Life card left", () => {
    const game = defending("eb04-056-one-life")
      .withLife("p1", 1)
      .withBoard("p1", [character("pacifista", "EB04-056")])
      .build();

    expect(hasKeyword(game.state, "p1", "pacifista", "Blocker")).toBe(false);
  });

  it("does not block under a Leader that is not a [Jewelry Bonney]", () => {
    const game = scenario()
      .decks(OPPONENT, OPPONENT)
      .seed("eb04-056-wrong-leader")
      .atTurn(12, { active: "p2" })
      .withLife("p1", 0)
      .withBoard("p1", [character("pacifista", "EB04-056")])
      .build();

    expect(hasKeyword(game.state, "p1", "pacifista", "Blocker")).toBe(false);
  });
});

describe("EB04-061 Monkey.D.Luffy", () => {
  covers("EB04-061", "static");

  it("costs nine from hand with one Life card left and ten above it", () => {
    const discounted = table("eb04-061-discount")
      .withLife("p1", 1)
      .withHand("p1", [instance("luffy", "EB04-061")])
      .build();
    const full = table("eb04-061-full")
      .withLife("p1", 2)
      .withHand("p1", [instance("luffy", "EB04-061")])
      .build();

    expect(playCostFromHand(discounted.state, "p1", "EB04-061", 10)).toBe(9);
    expect(playCostFromHand(full.state, "p1", "EB04-061", 10)).toBe(10);
  });

  it("is still a ten on the board at one Life", () => {
    const game = table("eb04-061-board-cost")
      .withLife("p1", 1)
      .withBoard("p1", [character("luffy", "EB04-061")])
      .build();

    expect(
      effectiveCost(game.state, "p1", {
        instanceId: "luffy",
        cardNumber: "EB04-061",
      }),
    ).toBe(10);
  });
});

describe("EB04-061 Monkey.D.Luffy's On Play", () => {
  covers("EB04-061", "[On Play]");

  it("trashes a card for +2000 on the Leader and [Blocker] on itself", () => {
    const game = table("eb04-061-on-play")
      .withLife("p1", 1)
      .withHand("p1", [
        instance("luffy", "EB04-061"),
        instance("fodder", "ST29-010"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-061" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "fodder" });
    settle(game);

    expect(
      game.state.players.p1.trash.map((card) => card.instanceId),
    ).toContain("fodder");
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
    expect(hasKeyword(game.state, "p1", "luffy", "Blocker")).toBe(true);

    game.pass();
    expect(hasKeyword(game.state, "p1", "luffy", "Blocker")).toBe(true);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(9000);
  });

  it("gives neither half to a hand it has emptied", () => {
    const game = table("eb04-061-no-cost")
      .withHand("p1", [instance("luffy", "EB04-061")])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-061" });
    settle(game);

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5000);
    expect(hasKeyword(game.state, "p1", "luffy", "Blocker")).toBe(false);
  });
});

describe("OP07-107 Franky", () => {
  covers("OP07-107", "[Trigger]");

  it("draws and then plays itself off the second-to-last Life card", () => {
    const game = triggering("op07-107-trigger")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withLife("p2", [
        instance("life-franky", "OP07-107"),
        instance("spare", "ST29-010"),
      ])
      .build();

    const handBefore = game.state.players.p2.hand.length;
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p2.hand).toHaveLength(handBefore + 1);
    expect(
      game.state.players.p2.board.map((card) => card.instanceId),
    ).toContain("life-franky");
  });

  it("replaces a Character when the area is full, and is not played out of the trash", () => {
    const game = triggering("op07-107-full-area")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withBoard("p2", [
        character("a", "ST29-010"),
        character("b", "ST29-010"),
        character("c", "ST29-010"),
        character("d", "ST29-010"),
        character("e", "ST29-010"),
      ])
      .withLife("p2", [
        instance("life-franky", "OP07-107"),
        instance("spare", "ST29-010"),
      ])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    game.play({ type: "resolve-effect", optionId: "c" });

    const p2 = game.state.players.p2;
    expect(p2.board.map((card) => card.instanceId)).toEqual([
      "a",
      "b",
      "d",
      "e",
      "life-franky",
    ]);
    expect(p2.trash.map((card) => card.instanceId)).toEqual(["c"]);
    expect(game.state.activePlayer).toBe("p1");
    expect(game.state.phase).toBe("main");
  });

  it("only draws while two Life cards are still behind the flipped one", () => {
    const game = triggering("op07-107-high-life")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withLife("p2", [
        instance("life-franky", "OP07-107"),
        instance("spare", "ST29-010"),
        instance("spare-2", "ST29-010"),
      ])
      .build();

    const handBefore = game.state.players.p2.hand.length;
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p2.hand).toHaveLength(handBefore + 1);
    expect(game.state.players.p2.board).toHaveLength(0);
  });
});

describe("OP07-114 He Possesses the World's Most Brilliant Mind", () => {
  covers("OP07-114", "[Main]");

  it("digs five deep for an {Egghead} card that is not itself", () => {
    const game = table("op07-114-main")
      .withHand("p1", [instance("search", "OP07-114")])
      .withDeckTop("p1", [
        instance("self-copy", "OP07-114"),
        instance("off-type", "ST31-001"),
        instance("found", "ST29-010"),
        instance("off-type-2", "ST31-001"),
        instance("off-type-3", "ST31-001"),
        instance("deep", "EB04-056"),
      ])
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "search" });
    expect(effectOptions(game.state)).toEqual(["found", "done"]);
    game.play({ type: "resolve-effect", optionId: "found" });
    settle(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "found",
    ]);
    expect(game.state.players.p1.deck[0]?.instanceId).toBe("deep");
  });
});

describe("OP07-114's Life Trigger", () => {
  covers("OP07-114", "[Trigger]");

  it("draws one card", () => {
    const game = triggering("op07-114-trigger")
      .withBoard("p1", [character("attacker", "ST31-002", { playedTurn: 1 })])
      .withLife("p2", [
        instance("life-event", "OP07-114"),
        instance("spare", "ST29-010"),
      ])
      .withDeckTop("p2", [instance("drawn", "ST29-010")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p2.hand.map((card) => card.instanceId)).toContain(
      "drawn",
    );
  });
});

describe("OP12-119 Bartholomew Kuma", () => {
  covers("OP12-119", "[On Play]");

  it("trades a card from hand for a Life card and two turns of protection", () => {
    const game = table("op12-119-on-play")
      .withHand("p1", [
        instance("kuma", "OP12-119"),
        instance("fodder", "ST29-010"),
      ])
      .withDeckTop("p1", [instance("banked", "ST29-010")])
      .build();

    const lifeBefore = game.state.players.p1.life.length;
    game.play({ type: "play-card", cardNumber: "OP12-119" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "fodder" });
    settle(game);

    expect(game.state.players.p1.life).toHaveLength(lifeBefore + 1);
    expect(game.state.players.p1.life[0]?.instanceId).toBe("banked");
    const onBoard = game.state.players.p1.board.find(
      (card) => card.instanceId === "kuma",
    )!;
    expect(effectiveCost(game.state, "p1", onBoard)).toBe(8);
  });

  it("gives nothing to a hand that cannot pay", () => {
    const game = table("op12-119-no-cost")
      .withHand("p1", [instance("kuma", "OP12-119")])
      .build();

    const lifeBefore = game.state.players.p1.life.length;
    game.play({ type: "play-card", cardNumber: "OP12-119" });
    settle(game);

    expect(game.state.players.p1.life).toHaveLength(lifeBefore);
  });
});

describe("OP12-119 Bartholomew Kuma's On K.O.", () => {
  covers("OP12-119", "[Opponent's Turn]", "[On K.O.]");

  it("buys a Life card back when it dies on the opponent's turn", () => {
    const game = defending("op12-119-on-ko")
      .withBoard("p1", [
        character("kuma", "OP12-119", { rested: true, playedTurn: 1 }),
      ])
      .withDeckTop("p1", [instance("banked", "ST29-010")])
      .withBoard("p2", [character("vista", "OP16-011", { playedTurn: 1 })])
      .build();

    const lifeBefore = game.state.players.p1.life.length;
    game.play({
      type: "attack",
      attackerInstanceId: "vista",
      targetInstanceId: "kuma",
    });
    declineDefence(game);
    settle(game);

    expect(game.state.players.p1.life).toHaveLength(lifeBefore + 1);
    expect(game.state.players.p1.life[0]?.instanceId).toBe("banked");
  });
});

describe("OP13-108 Jewelry Bonney", () => {
  covers("OP13-108", "[On Play]");

  it("rushes under an {Egghead} Leader and hands a Life card back", () => {
    const game = table("op13-108-on-play")
      .withHand("p1", [instance("bonney", "OP13-108")])
      .build();

    const opposingLife = game.state.players.p2.life.length;
    const topLife = game.state.players.p2.life[0]!.instanceId;
    game.play({ type: "play-card", cardNumber: "OP13-108" });
    settle(game);

    expect(hasKeyword(game.state, "p1", "bonney", "Rush")).toBe(true);
    expect(game.state.players.p2.life).toHaveLength(opposingLife - 1);
    expect(game.state.players.p2.hand.map((card) => card.instanceId)).toContain(
      topLife,
    );
  });

  // Bandai OP-13 Q&A (OP13-108#1): Life-to-hand is gated with [Rush] behind the {Egghead} Leader.
  it("hands no Life card back without the {Egghead} Leader", () => {
    const game = scenario()
      .decks(OPPONENT, OPPONENT)
      .seed("op13-108-wrong-leader")
      .atTurn(11, { active: "p1" })
      .withHand("p1", [instance("bonney", "OP13-108")])
      .build();

    const opposingLife = game.state.players.p2.life.length;
    game.play({ type: "play-card", cardNumber: "OP13-108" });
    settle(game);

    expect(hasKeyword(game.state, "p1", "bonney", "Rush")).toBe(false);
    expect(game.state.players.p2.life).toHaveLength(opposingLife);
  });
});

describe("OP13-108 Jewelry Bonney's Life Trigger", () => {
  covers("OP13-108", "[Trigger]");

  it("rests a cost-7-or-less Character off the second-to-last Life card", () => {
    const game = triggering("op13-108-trigger")
      .withBoard("p1", [
        character("attacker", "ST31-002", { playedTurn: 1 }),
        character("in-range", "ST31-001", { playedTurn: 1 }),
      ])
      .withLife("p2", [
        instance("life-bonney", "OP13-108"),
        instance("spare", "ST29-010"),
      ])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
    });
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    game.play({ type: "resolve-effect", optionId: "in-range" });
    settle(game);

    expect(
      game.state.players.p1.board.find((card) => card.instanceId === "in-range")
        ?.rested,
    ).toBe(true);
  });
});
