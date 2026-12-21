import { describe, expect, it } from "vitest";
import { loadDeck, requireSupportedDeck } from "@one-piece-sim/decks";
import {
  currentPower,
  getLegalActions,
  hasKeyword,
} from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import { character, covers, instance, scenario } from "./support/index.js";

const DECK = "(Red/Green) Luffy & Ace - Starter Deck 30";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";
const COMMUNITY_LIST =
  "(Red/Green) Luffy & Ace - 2nd Place CDMX Regional 2026-09-19";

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

const declineDefence = (game: {
  state: { phase: string };
  pass: () => void;
}) => {
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
};

describe("OP-17 Red/Green Luffy & Ace deck list", () => {
  it("loads a 50-card list behind ST30-001", () => {
    const manifest = requireSupportedDeck(DECK);
    expect(manifest.leader).toBe("ST30-001");
    expect(loadDeck(DECK)).toHaveLength(50);
  });
});

describe("(Red/Green) Luffy & Ace - 2nd Place CDMX Regional 2026-09-19", () => {
  it("loads a 50-card list behind ST30-001", () => {
    const manifest = requireSupportedDeck(COMMUNITY_LIST);
    expect(manifest.leader).toBe("ST30-001");
    expect(loadDeck(COMMUNITY_LIST)).toHaveLength(50);
  });
});

describe("ST30-001 Luffy & Ace (Leader)", () => {
  covers("ST30-001", "static", "[Opponent's Turn]");

  it("stays 6000 while every Character is printed at 6000 or less", () => {
    const game = table("st30-001-clean")
      .withBoard("p1", [character("luffy", "ST30-012")])
      .build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(6000);
  });

  it("drops to 4000 next to a 7000-base-power Character", () => {
    const game = table("st30-001-penalty")
      .withBoard("p1", [character("vista", "OP16-011")])
      .build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(4000);
  });

  it("reads the opponent's board, not its own, for the penalty", () => {
    const game = table("st30-001-their-body")
      .withBoard("p2", [character("vista", "OP16-011")])
      .build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(6000);
  });

  it("gives every [Monkey.D.Luffy] +3000 on the opponent's turn", () => {
    const game = defending("st30-001-defence")
      .withBoard("p1", [
        character("rush-luffy", "ST21-014"),
        character("nami", "EB02-017"),
      ])
      .build();

    expect(currentPower(game.state, "p1", "rush-luffy")).toBe(9000);
    expect(currentPower(game.state, "p1", "nami")).toBe(2000);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(6000);
  });

  it("gives nothing on its controller's own turn", () => {
    const game = table("st30-001-own-turn")
      .withBoard("p1", [character("rush-luffy", "ST21-014")])
      .build();

    expect(currentPower(game.state, "p1", "rush-luffy")).toBe(6000);
  });
});

describe("ST21-014 Monkey.D.Luffy", () => {
  covers("ST21-014", "[Rush]", "[When Attacking]");

  it("attacks the turn it is played and banks a rested DON!!", () => {
    const game = table("st21-014-rush")
      .withHand("p1", [instance("luffy", "ST21-014")])
      .withDon("p1", { rested: 1 })
      .build();

    game.play({ type: "play-card", cardNumber: "ST21-014" });
    game.play({ type: "attack", attackerInstanceId: "luffy" });

    finish(game);
    declineDefence(game);

    expect(game.state.players.p1.leaderAttachedDon.length).toBe(1);
  });
});

describe("ST30-012 Monkey.D.Luffy", () => {
  covers("ST30-012", "[On Play]", "[When Attacking]");

  it("buys [Rush] for one rested DON!!", () => {
    const game = table("st30-012-rush")
      .withHand("p1", [instance("luffy", "ST30-012")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST30-012" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    finish(game);

    expect(game.state.players.p1.restedDon).toHaveLength(5);
    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "luffy",
        ),
    ).toBe(true);
  });

  it("declining the cost leaves it unable to attack", () => {
    const game = table("st30-012-no-rush")
      .withHand("p1", [instance("luffy", "ST30-012")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST30-012" });
    game.play({ type: "resolve-effect", optionId: "skip" });
    finish(game);

    expect(game.state.players.p1.restedDon).toHaveLength(4);
    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "luffy",
        ),
    ).toBe(false);
  });

  it("offers only the opponent's [Blocker] Characters when it attacks", () => {
    const game = table("st30-012-blocker")
      .withBoard("p1", [character("luffy", "ST30-012")])
      .withBoard("p2", [
        character("jinbe", "ST31-002"),
        character("sanji", "ST31-001"),
      ])
      .build();

    game.play({ type: "attack", attackerInstanceId: "luffy" });

    expect(effectOptions(game.state)).toEqual(["jinbe", "done"]);
    game.play({ type: "resolve-effect", optionId: "jinbe" });
    finish(game);

    expect(
      game.state.players.p2.board.find((card) => card.instanceId === "jinbe")
        ?.rested,
    ).toBe(true);
    expect(
      game.state.players.p2.board.find((card) => card.instanceId === "sanji")
        ?.rested,
    ).toBe(false);
  });

  it("names [Blocker] as its target, and is not one itself", () => {
    const game = defending("st30-012-not-blocker")
      .withBoard("p1", [character("luffy", "ST30-012")])
      .build();

    expect(hasKeyword(game.state, "p1", "luffy", "Blocker")).toBe(false);
    game.play({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
    expect(
      game.legalActions("p1").some((action) => action.type === "block"),
    ).toBe(false);
  });

  it("offers nothing when the opponent has no [Blocker] to rest", () => {
    const game = table("st30-012-no-blocker")
      .withBoard("p1", [character("luffy", "ST30-012")])
      .withBoard("p2", [character("sanji", "ST31-001")])
      .build();

    game.play({ type: "attack", attackerInstanceId: "luffy" });
    finish(game);
    declineDefence(game);

    expect(
      game.state.players.p2.board.find((card) => card.instanceId === "sanji")
        ?.rested,
    ).toBe(false);
  });
});

describe("ST21-003 Sanji", () => {
  covers("ST21-003", "[On Play]");

  const sanjiTable = (seed: string) =>
    scenario()
      .decks(COMMUNITY_LIST, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable();

  it("takes [Blocker] away from the chosen 6000's attack", () => {
    const game = sanjiTable("st21-003-silence")
      .withHand("p1", [instance("sanji", "ST21-003")])
      .withBoard("p1", [
        character("luffy", "ST21-014"),
        character("small", "ST31-001"),
      ])
      .withBoard("p2", [character("jinbe", "ST31-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST21-003" });
    expect(effectOptions(game.state)).toEqual(["luffy", "done"]);
    game.play({ type: "resolve-effect", optionId: "luffy" });
    finish(game);

    game.play({ type: "attack", attackerInstanceId: "luffy" });
    finish(game);
    expect(
      game.legalActions("p2").some((action) => action.type === "block"),
    ).toBe(false);
  });

  it("leaves [Blocker] live against a Character it did not choose", () => {
    const game = sanjiTable("st21-003-unchosen")
      .withHand("p1", [instance("sanji", "ST21-003")])
      .withBoard("p1", [
        character("luffy", "ST21-014"),
        character("other", "ST30-012"),
      ])
      .withBoard("p2", [character("jinbe", "ST31-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST21-003" });
    game.play({ type: "resolve-effect", optionId: "luffy" });
    finish(game);

    game.play({ type: "attack", attackerInstanceId: "other" });
    // Decline ST30-012's [When Attacking] so it does not rest the Blocker before the block step.
    if (game.state.pendingEffect) {
      game.play({ type: "resolve-effect", optionId: "done" });
    }
    finish(game);
    expect(
      game
        .legalActions("p2")
        .some(
          (action) =>
            action.type === "block" && action.blockerInstanceId === "jinbe",
        ),
    ).toBe(true);
  });
});

describe("OP12-015 Monkey.D.Luffy", () => {
  covers("OP12-015", "static", "[On Play]");

  it("gains +2000 once two DON!! are given anywhere on the field", () => {
    const game = table("op12-015-buff")
      .withBoard("p1", [character("luffy", "OP12-015")])
      .withDon("p1", { leaderAttached: 2 })
      .build();

    expect(currentPower(game.state, "p1", "luffy")).toBe(6000);
  });

  it("stays 4000 one given DON!! short", () => {
    const game = table("op12-015-short")
      .withBoard("p1", [character("luffy", "OP12-015")])
      .withDon("p1", { leaderAttached: 1 })
      .build();

    expect(currentPower(game.state, "p1", "luffy")).toBe(4000);
  });

  it("reveals two Events to play a small red body and bank a DON!!", () => {
    const game = table("op12-015-on-play")
      .withHand("p1", [
        instance("luffy", "OP12-015"),
        instance("kick", "OP04-016"),
        instance("haki", "OP12-018"),
        instance("nami", "OP01-016"),
      ])
      .withDon("p1", { rested: 1 })
      .build();

    game.play({ type: "play-card", cardNumber: "OP12-015" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    finish(game);

    const hand = game.state.players.p1.hand.map((card) => card.instanceId);
    expect(hand).toContain("kick");
    expect(hand).toContain("haki");
    expect(hand).not.toContain("nami");
    expect(
      game.state.players.p1.board.map((card) => card.instanceId),
    ).toContain("nami");
    expect(game.state.players.p1.leaderAttachedDon).toHaveLength(1);
  });

  it("is not offered on a hand holding one Event", () => {
    const game = table("op12-015-one-event")
      .withHand("p1", [
        instance("luffy", "OP12-015"),
        instance("kick", "OP04-016"),
        instance("nami", "OP01-016"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP12-015" });
    finish(game);

    expect(
      game.state.players.p1.board.map((card) => card.instanceId),
    ).not.toContain("nami");
  });
});

describe("EB02-017 Nami", () => {
  covers("EB02-017", "[On Play]");

  it("digs five deep for a {Straw Hat Crew} card that is not a [Nami]", () => {
    const game = table("eb02-017-search")
      .withHand("p1", [instance("nami", "EB02-017")])
      .withDeckTop("p1", [
        instance("other-nami", "OP01-016"),
        instance("sanji", "ST31-001"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "EB02-017" });

    expect(effectOptions(game.state)).toContain("sanji");
    expect(effectOptions(game.state)).not.toContain("other-nami");
    game.play({ type: "resolve-effect", optionId: "sanji" });
    finish(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "sanji",
    );
    expect(game.state.players.p1.deck.map((card) => card.instanceId)).toContain(
      "other-nami",
    );
  });
});

describe("EB04-002 Jewelry Bonney", () => {
  covers("EB04-002", "[On Play]");

  it("digs four deep across {Egghead} and {Straw Hat Crew}", () => {
    const game = table("eb04-002-search")
      .withHand("p1", [instance("bonney", "EB04-002")])
      .withDeckTop("p1", [
        instance("sanji", "ST31-001"),
        instance("other-bonney", "EB04-002"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "EB04-002" });

    expect(effectOptions(game.state)).toContain("sanji");
    expect(effectOptions(game.state)).not.toContain("other-bonney");
    game.play({ type: "resolve-effect", optionId: "sanji" });
    finish(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "sanji",
    );
  });
});

describe("P-135 Monkey.D.Luffy", () => {
  covers("P-135", "[On Play]", "[Blocker]");

  it("rests a cost-5-or-less Character on the way in", () => {
    const game = table("p-135-rest")
      .withHand("p1", [instance("luffy", "P-135")])
      .withBoard("p2", [character("sanji", "ST31-001")])
      .build();

    game.play({ type: "play-card", cardNumber: "P-135" });
    game.play({ type: "resolve-effect", optionId: "sanji" });
    finish(game);

    expect(game.state.players.p2.board[0]?.rested).toBe(true);
  });

  it("offers nothing above the printed cost ceiling", () => {
    const game = table("p-135-too-big")
      .withHand("p1", [instance("luffy", "P-135")])
      .withBoard("p2", [character("thatch", "OP16-005")])
      .build();

    game.play({ type: "play-card", cardNumber: "P-135" });
    finish(game);

    expect(game.state.players.p2.board[0]?.rested).toBe(false);
  });

  it("is offered as a [Blocker] when the Leader is attacked", () => {
    const game = defending("p-135-blocker")
      .withBoard("p1", [character("luffy", "P-135")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();

    game.play({ type: "attack", attackerInstanceId: "attacker" });

    expect(
      game
        .legalActions("p1")
        .some(
          (action) =>
            action.type === "block" && action.blockerInstanceId === "luffy",
        ),
    ).toBe(true);
  });
});

describe("ST21-017 Gum-Gum Mole Pistol", () => {
  covers("ST21-017", "[Main]", "[Trigger]");

  it("shrinks a body into range and then K.O.s it", () => {
    const game = table("st21-017-combo")
      .withBoard("p1", [character("luffy", "ST30-012")])
      .withBoard("p2", [character("target", "OP12-031")])
      .withHand("p1", [instance("pistol", "ST21-017")])
      .build();

    game.play({ summary: "Activate Gum-Gum Mole Pistol" });
    game.play({ type: "resolve-effect", optionId: "target" });
    game.play({ type: "resolve-effect", optionId: "target" });
    finish(game);

    expect(game.state.players.p2.board).toHaveLength(0);
  });

  it("still debuffs when the 6000-power gate is not met", () => {
    const game = table("st21-017-no-gate")
      .withBoard("p1", [character("nami", "EB02-017")])
      .withBoard("p2", [character("target", "OP12-031")])
      .withHand("p1", [instance("pistol", "ST21-017")])
      .build();

    game.play({ summary: "Activate Gum-Gum Mole Pistol" });
    game.play({ type: "resolve-effect", optionId: "target" });
    finish(game);

    expect(game.state.players.p2.board).toHaveLength(1);
    expect(currentPower(game.state, "p2", "target")).toBe(2000);
  });

  it("runs the same program off a Life card", () => {
    const game = defending("st21-017-trigger")
      .withBoard("p1", [character("luffy", "ST30-012")])
      .withBoard("p2", [
        character("attacker", "OP16-011"),
        character("target", "OP12-031"),
      ])
      .withLife("p1", [instance("pistol", "ST21-017")])
      .build();

    game.play({ type: "attack", attackerInstanceId: "attacker" });
    declineDefence(game);
    game.play({ type: "resolve-trigger", optionId: "activate" });
    game.play({ type: "resolve-effect", optionId: "target" });
    game.play({ type: "resolve-effect", optionId: "target" });
    finish(game);

    expect(
      game.state.players.p2.board.map((card) => card.instanceId),
    ).not.toContain("target");
  });
});

describe("OP12-018 Color of the Supreme King Haki", () => {
  covers("OP12-018", "[Counter]");

  const ATTACK = {
    attackerPlayerId: "p2",
    defenderPlayerId: "p1",
    attackerInstanceId: "attacker",
    targetInstanceId: "wall",
    attackPower: 6000,
    counterPower: 0,
  } as const;

  const underAttack = (seed: string) =>
    defending(seed)
      .withHand("p1", [instance("haki", "OP12-018")])
      .withBoard("p1", [character("wall", "ST21-014")])
      .withBoard("p2", [
        character("attacker", "ST31-002"),
        character("bystander", "ST31-001"),
      ])
      .withActiveAttack(ATTACK, "counter")
      .build();

  it("adds +2000 to the Character being attacked", () => {
    const game = underAttack("op12-018-counter");

    game.play({ type: "activate-counter-event", eventInstanceId: "haki" });
    game.play({ type: "resolve-effect", optionId: "skip" });
    finish(game);

    expect(game.state.activeAttack?.counterPower).toBe(2000);
  });

  it("rests a DON!! to shrink the opponent's whole side for the turn", () => {
    const game = underAttack("op12-018-sweep");
    const restedBefore = game.state.players.p1.restedDon.length;

    game.play({ type: "activate-counter-event", eventInstanceId: "haki" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    finish(game);

    expect(game.state.players.p1.restedDon.length).toBe(restedBefore + 1);
    expect(currentPower(game.state, "p2", "p2-leader")).toBe(4000);
    expect(currentPower(game.state, "p2", "bystander")).toBe(2000);
  });
});
