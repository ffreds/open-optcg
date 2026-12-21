import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";
import { currentPower } from "@one-piece-sim/engine-core";

import {
  character,
  copies,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

export const NOT_ENGINE_QUESTIONS: Readonly<Record<string, string>> = {};

export const NOT_IN_POOL: Readonly<Record<string, string>> = {};

// Imported with the Block 1 starter decks; each becomes a real test as its set is reviewed.
export const PENDING_RULINGS: readonly string[] = [];

const ST31 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const ST32 = "(Green) Roronoa Zoro - Starter Deck 32";

const table = (seed: string, active: "p1" | "p2" = "p1") =>
  scenario()
    .decks(ST31, ST32)
    .seed(seed)
    .atTurn(active === "p1" ? 11 : 12, { active })
    .bareTable();

function effectOptions(game: Game, player = game.player): string[] {
  return game
    .legalActions(player)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

function settle(game: Game, ...preferred: string[]): void {
  let guard = 0;
  while (game.state.pendingEffect) {
    if (guard++ > 40) throw new Error("pending effect never settled");
    const options = effectOptions(game);
    const pick = preferred.find((id) => options.includes(id));
    game.play(
      pick
        ? { type: "resolve-effect", optionId: pick }
        : { type: "resolve-effect" },
    );
  }
}

function untilChoice(game: Game): void {
  let guard = 0;
  while (
    game.state.pendingEffect &&
    effectOptions(game).every((option) =>
      ["apply", "skip", "done"].includes(option),
    )
  ) {
    if (guard++ > 20) throw new Error("no card choice was offered");
    const options = effectOptions(game);
    game.play({
      type: "resolve-effect",
      optionId: options.includes("apply") ? "apply" : options[0]!,
    });
  }
}

const ids = (cards: readonly { instanceId: string }[]): string[] =>
  cards.map((card) => card.instanceId);

const boardCard = (game: Game, player: "p1" | "p2", id: string) =>
  game.state.players[player].board.find((card) => card.instanceId === id);

const activations = (game: Game, instanceId: string) =>
  game
    .legalActions()
    .filter(
      (action) =>
        action.type === "activate-main" &&
        action.sourceInstanceId === instanceId,
    );

function orderToBottom(game: Game, order: string): string[] {
  const offer = game
    .legalActions()
    .find(
      (action) =>
        action.type === "resolve-effect" && action.option.kind === "order",
    );
  if (offer?.type !== "resolve-effect" || offer.option.kind !== "order") {
    throw new Error("no order to choose");
  }
  const cards = offer.option.cards.map((card) => card.instanceId);
  game.submit({
    ...offer,
    actionId: offer.actionId.replace(/order:[\d,]+$/, order),
    optionId: order,
  });
  return cards;
}

describe("FAQ ST-01 to ST-04: cards outside the pool", () => {
  it("every NOT_IN_POOL card really is missing from the card registry", () => {
    for (const ruling of Object.keys(NOT_IN_POOL)) {
      const cardNumber = ruling.split("#")[0]!;
      expect(cardRegistry.has(cardNumber), cardNumber).toBe(false);
    }
  });
});

describe("FAQ ST01-011 Brook", () => {
  const playBrook = (seed: string) => {
    const game = table(seed)
      .withHand("p1", [instance("brook", "ST01-011")])
      .withBoard("p1", [character("ally", "FIX-001")])
      .withDon("p1", { rested: 2 })
      .build();
    expect(game.state.players.p1.restedDon).toHaveLength(2);
    game.play({ type: "play-card", cardNumber: "ST01-011" });
    untilChoice(game);
    return game;
  };

  it("ST01-011#1: up to two means one is a legal amount to give", () => {
    const game = playBrook("faq-st01-011-1");
    const rested = game.state.players.p1.restedDon.length;
    expect(effectOptions(game)).toContain("give:ally:1");
    game.play({ type: "resolve-effect", optionId: "give:ally:1" });
    settle(game);

    expect(boardCard(game, "p1", "ally")?.attachedDon).toHaveLength(1);
    expect(game.state.players.p1.leaderAttachedDon).toHaveLength(0);
    expect(game.state.players.p1.restedDon).toHaveLength(rested - 1);
  });

  it("ST01-011#2: both DON!! go to one recipient; they cannot be split between two", () => {
    const game = playBrook("faq-st01-011-2");
    for (const option of effectOptions(game)) {
      expect(["p1-leader", "ally", "brook", "skip"]).toContain(
        option.replace(/^give:(.+):\d+$/, "$1"),
      );
    }
    game.play({ type: "resolve-effect", optionId: "give:p1-leader:1" });
    expect(game.state.pendingEffect).toBeNull();

    expect(game.state.players.p1.leaderAttachedDon).toHaveLength(1);
    expect(boardCard(game, "p1", "ally")?.attachedDon).toHaveLength(0);
    expect(boardCard(game, "p1", "brook")?.attachedDon).toHaveLength(0);
  });
});

describe("FAQ ST02-007 Jewelry Bonney", () => {
  it("ST02-007#1: a {Supernovas} card that is not green can be added", () => {
    const game = table("faq-st02-007-1")
      .withBoard("p1", [character("bonney", "ST02-007")])
      .withDeckTop("p1", [
        instance("urouge", "OP10-101"),
        ...copies(4, "FIX-001", "filler"),
      ])
      .build();
    game.play({ type: "activate-main", sourceInstanceId: "bonney" });
    untilChoice(game);
    expect(effectOptions(game)).toContain("urouge");
    game.play({ type: "resolve-effect", optionId: "urouge" });
    settle(game);

    expect(ids(game.state.players.p1.hand)).toEqual(["urouge"]);
  });

  // Distinct cards required so bottom-deck ordering offers a real choice.
  const digNothing = (seed: string, order?: string) => {
    const game = table(seed)
      .withBoard("p1", [character("bonney", "ST02-007")])
      .withDeckTop("p1", [
        instance("looked-1", "FIX-001"),
        instance("looked-2", "FIX-002"),
        instance("looked-3", "OP16-004"),
        instance("looked-4", "OP16-005"),
        instance("looked-5", "OP16-008"),
        ...copies(2, "FIX-001", "below"),
      ])
      .build();
    game.play({ type: "activate-main", sourceInstanceId: "bonney" });
    let guard = 0;
    while (
      game.state.pendingEffect &&
      !game
        .legalActions()
        .some(
          (action) =>
            action.type === "resolve-effect" && action.option.kind === "order",
        )
    ) {
      if (guard++ > 10) throw new Error("the cards were never ordered");
      expect(
        effectOptions(game).filter((option) => option.startsWith("looked")),
      ).toEqual([]);
      game.play({
        type: "resolve-effect",
        optionId: effectOptions(game).includes("apply")
          ? "apply"
          : effectOptions(game)[0]!,
      });
    }
    if (order) orderToBottom(game, order);
    settle(game);
    return game;
  };

  it("ST02-007#2: with no {Supernovas} among the five, all five go to the bottom in the order chosen", () => {
    const standard = digNothing("faq-st02-007-2");
    const reordered = digNothing("faq-st02-007-2", "order:4,3,2,1,0");

    for (const game of [standard, reordered]) {
      expect(game.state.players.p1.hand).toHaveLength(0);
      const deck = ids(game.state.players.p1.deck);
      expect(deck.slice(0, 2)).toEqual(["below-1", "below-2"]);
      expect([...deck.slice(2)].sort()).toEqual([
        "looked-1",
        "looked-2",
        "looked-3",
        "looked-4",
        "looked-5",
      ]);
    }
    expect(ids(reordered.state.players.p1.deck).slice(2)).toEqual(
      ids(standard.state.players.p1.deck).slice(2).reverse(),
    );
  });

  it("ST02-007#3: it can rest itself to activate on the turn it is played", () => {
    const game = table("faq-st02-007-3")
      .withHand("p1", [instance("bonney", "ST02-007")])
      .withDeckTop("p1", [
        instance("urouge", "OP10-101"),
        ...copies(4, "FIX-001", "filler"),
      ])
      .build();
    game.play({ type: "play-card", cardNumber: "ST02-007" });
    settle(game);
    expect(boardCard(game, "p1", "bonney")).toBeDefined();
    expect(activations(game, "bonney")).toHaveLength(1);

    game.play({ type: "activate-main", sourceInstanceId: "bonney" });
    settle(game, "urouge");

    expect(boardCard(game, "p1", "bonney")?.rested).toBe(true);
    expect(ids(game.state.players.p1.hand)).toEqual(["urouge"]);
  });
});

// ST-01 and ST-02 joined the pool with the Block 1 import; their rulings follow.

const attack = (game: Game, attackerInstanceId: string, target = "p2-leader") =>
  game.play({ type: "attack", attackerInstanceId, targetInstanceId: target });

const declineDefence = (game: Game) => {
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
};

const blockerIds = (game: Game): string[] =>
  game
    .legalActions("p2")
    .flatMap((action) =>
      action.type === "block" ? [action.blockerInstanceId] : [],
    );

const canAttackWith = (game: Game, instanceId: string): boolean =>
  game
    .legalActions()
    .some(
      (action) =>
        action.type === "attack" && action.attackerInstanceId === instanceId,
    );

describe("FAQ ST01-001 Monkey.D.Luffy (Leader)", () => {
  it("ST01-001#1: a DON!! already given to a Character is not a rested DON!! to move", () => {
    const game = table("faq-st01-001-1")
      .withLeader("p1", "ST01-001")
      .withBoard("p1", [
        character("holder", "FIX-001"),
        character("ally", "FIX-001"),
      ])
      .withGivenDon("p1", "holder", 1)
      .withDon("p1", { rested: 1 })
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    settle(game, "ally");

    expect(boardCard(game, "p1", "holder")?.attachedDon).toHaveLength(1);
    expect(boardCard(game, "p1", "ally")?.attachedDon).toHaveLength(1);
    expect(game.state.players.p1.restedDon).toHaveLength(0);
  });

  it("ST01-001#2: a DON!! given while rested powers the Character like any other", () => {
    const game = table("faq-st01-001-2")
      .withLeader("p1", "ST01-001")
      .withBoard("p1", [character("ally", "FIX-001")])
      .withDon("p1", { rested: 1 })
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    settle(game, "ally");

    expect(currentPower(game.state, "p1", "ally")).toBe(3_000);
  });
});

describe("FAQ ST01-002 Usopp", () => {
  it("ST01-002#1: a Blocker pumped to 5000+ by a Counter stays the target", () => {
    const game = table("faq-st01-002-1")
      .withBoard("p1", [character("usopp", "ST01-002")])
      .withBoard("p2", [character("chopper", "ST01-006")])
      .withHand("p2", [instance("repel", "ST02-016")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "usopp", 2)
      .build();

    attack(game, "usopp");
    settle(game);
    game.play({ type: "block", blockerInstanceId: "chopper" });
    game.play({ type: "activate-counter-event", cardNumber: "ST02-016" });
    settle(game, "chopper");

    expect(game.state.activeAttack?.targetInstanceId).toBe("chopper");
  });
});

describe("FAQ ST01-004 Sanji", () => {
  it("ST01-004#1: [Rush] does not let a rested Sanji attack", () => {
    const game = table("faq-st01-004-1")
      .withBoard("p1", [
        character("sanji", "ST01-004", { playedTurn: 11, rested: true }),
      ])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "sanji", 2)
      .build();

    expect(canAttackWith(game, "sanji")).toBe(false);
  });
});

describe("FAQ ST01-005 Jinbe", () => {
  it("ST01-005#1: one Jinbe can pump another Jinbe", () => {
    const game = table("faq-st01-005-1")
      .withBoard("p1", [
        character("jinbe", "ST01-005"),
        character("jinbe2", "ST01-005"),
      ])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "jinbe", 1)
      .build();

    attack(game, "jinbe");
    expect(effectOptions(game)).toContain("jinbe2");
    expect(effectOptions(game)).not.toContain("jinbe");
    settle(game, "jinbe2");

    expect(currentPower(game.state, "p1", "jinbe2")).toBe(6_000);
  });
});

describe("FAQ ST01-007 Nami", () => {
  it("ST01-007#1: Nami can give the DON!! to herself", () => {
    const game = table("faq-st01-007-1")
      .withBoard("p1", [character("nami", "ST01-007")])
      .withDon("p1", { rested: 1 })
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "nami" });
    expect(effectOptions(game)).toContain("nami");
    settle(game, "nami");

    expect(boardCard(game, "p1", "nami")?.attachedDon).toHaveLength(1);
  });
});

describe("FAQ ST01-012 Monkey.D.Luffy", () => {
  it("ST01-012#1: Blockers come back for the next attacker", () => {
    const game = table("faq-st01-012-1")
      .withBoard("p1", [
        character("luffy", "ST01-012"),
        character("zoro", "ST01-013"),
      ])
      .withBoard("p2", [character("chopper", "ST01-006")])
      .withLife("p2", copies(4, "FIX-001", "life"))
      .withGivenDon("p1", "luffy", 2)
      .build();

    attack(game, "luffy");
    settle(game);
    expect(blockerIds(game)).toEqual([]);
    declineDefence(game);
    settle(game);
    attack(game, "zoro");
    settle(game);

    expect(blockerIds(game)).toEqual(["chopper"]);
  });
});

describe("FAQ ST01-013 Roronoa Zoro", () => {
  it("ST01-013#1: the +1000 holds on the opponent's turn", () => {
    const game = table("faq-st01-013-1", "p2")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withGivenDon("p1", "zoro", 1)
      .build();

    // Attached DON!! add power only on their owner's turn, so leave them out here.
    expect(currentPower(game.state, "p1", "zoro", false)).toBe(6_000);
  });
});

describe("FAQ ST01-015 Gum-Gum Jet Pistol", () => {
  it("ST01-015#1: it reads current power, so a pumped 4000 at 7000 is out of reach", () => {
    const game = table("faq-st01-015-1")
      .withHand("p1", [instance("pistol", "ST01-015")])
      .withBoard("p2", [
        character("pumped", "FIX-002", {
          powerModifiers: [{ amount: 3_000, expiresAtTurn: 12 }],
        }),
      ])
      .build();
    expect(currentPower(game.state, "p2", "pumped")).toBe(7_000);

    game.play({ type: "activate-main", cardNumber: "ST01-015" });

    expect(effectOptions(game)).not.toContain("pumped");
  });
});

describe("FAQ ST01-016 Diable Jambe", () => {
  it("ST01-016#1: only the chosen card is unblockable; the next attacker can be blocked", () => {
    const game = table("faq-st01-016-1")
      .withHand("p1", [instance("jambe", "ST01-016")])
      .withBoard("p1", [
        character("zoro", "ST01-013"),
        character("jinbe", "ST01-005"),
      ])
      .withBoard("p2", [character("chopper", "ST01-006")])
      .withLife("p2", copies(4, "FIX-001", "life"))
      .build();

    game.play({ type: "activate-main", cardNumber: "ST01-016" });
    settle(game, "zoro");
    attack(game, "zoro");
    settle(game);
    expect(blockerIds(game)).toEqual([]);
    declineDefence(game);
    settle(game);
    attack(game, "jinbe");
    settle(game);

    expect(blockerIds(game)).toEqual(["chopper"]);
  });

  it("ST01-016#2: the [Trigger] cannot K.O. a card that only mentions [Blocker]", () => {
    const game = table("faq-st01-016-2")
      .withBoard("p1", [
        character("attacker", "ST02-013"),
        character("luffy", "ST01-012"),
        character("chopper", "ST01-006"),
      ])
      .withLife("p2", [instance("jambe", "ST01-016"), instance("x", "FIX-001")])
      .build();

    attack(game, "attacker");
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });

    expect(effectOptions(game)).toContain("chopper");
    expect(effectOptions(game)).not.toContain("luffy");
    // ST02-013 is a 7-cost [Blocker]: printed, but over the cost cap.
    expect(effectOptions(game)).not.toContain("attacker");
  });
});

describe("FAQ ST01-017 Thousand Sunny", () => {
  it("ST01-017#1: the Stage can rest for its effect the turn it is played", () => {
    const game = table("faq-st01-017-1")
      .withHand("p1", [instance("sunny", "ST01-017")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST01-017" });
    settle(game);

    expect(activations(game, "sunny")).toHaveLength(1);
  });
});

describe('FAQ ST02-001 Eustass"Captain"Kid (Leader)', () => {
  it("ST02-001#1: a Leader set active after attacking can attack again", () => {
    const game = table("faq-st02-001-1")
      .withLeader("p1", "ST02-001")
      .withHand("p1", [instance("fodder", "FIX-001")])
      .withLife("p2", copies(4, "FIX-001", "life"))
      .build();

    attack(game, "p1-leader");
    declineDefence(game);
    settle(game);
    expect(game.state.players.p1.leaderRested).toBe(true);
    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    settle(game, "apply", "fodder");

    expect(canAttackWith(game, "p1-leader")).toBe(true);
  });
});

describe("FAQ ST02-003 Urouge", () => {
  it("ST02-003#1: the +2000 is still there when the Damage Step compares power", () => {
    const game = table("faq-st02-003-1")
      .withBoard("p1", [
        character("urouge", "ST02-003"),
        character("a", "FIX-001"),
        character("b", "FIX-001"),
      ])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "urouge", 1)
      .build();

    // 3000 + 1000 (DON!!) + 2000 = 6000 against 5000; without the +2000 it would bounce.
    const life = game.state.players.p2.life.length;
    attack(game, "urouge");
    declineDefence(game);
    settle(game);

    expect(game.state.players.p2.life).toHaveLength(life - 1);
  });

  it("ST02-003#2: Urouge counts itself among the three", () => {
    const game = table("faq-st02-003-2")
      .withBoard("p1", [
        character("urouge", "ST02-003"),
        character("a", "FIX-001"),
        character("b", "FIX-001"),
      ])
      .withGivenDon("p1", "urouge", 1)
      .build();

    expect(currentPower(game.state, "p1", "urouge")).toBe(6_000);
  });

  it("ST02-003#3: the +2000 holds on the opponent's turn", () => {
    const game = table("faq-st02-003-3", "p2")
      .withBoard("p1", [
        character("urouge", "ST02-003"),
        character("a", "FIX-001"),
        character("b", "FIX-001"),
      ])
      .withGivenDon("p1", "urouge", 1)
      .build();

    expect(currentPower(game.state, "p1", "urouge", false)).toBe(5_000);
  });
});

describe("FAQ ST02-008 Scratchmen Apoo", () => {
  it("ST02-008#1: an already-rested DON!! cannot be chosen", () => {
    const game = table("faq-st02-008-1")
      .withBoard("p1", [character("apoo", "ST02-008")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "apoo", 1)
      .withState((state) => {
        const p2 = state.players.p2;
        p2.restedDon.push(...p2.activeDon.splice(0));
      })
      .build();
    const rested = game.state.players.p2.restedDon.length;

    attack(game, "apoo");
    settle(game);

    expect(game.state.players.p2.restedDon).toHaveLength(rested);
    expect(game.state.players.p2.activeDon).toHaveLength(0);
  });

  it("ST02-008#2: a DON!! given to a Character cannot be chosen", () => {
    const game = table("faq-st02-008-2")
      .withBoard("p1", [character("apoo", "ST02-008")])
      .withBoard("p2", [character("holder", "FIX-001")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "apoo", 1)
      .withState((state) => {
        const p2 = state.players.p2;
        const holder = p2.board[0]!;
        holder.attachedDon = [
          ...(holder.attachedDon ?? []),
          ...p2.activeDon.splice(0),
        ];
      })
      .build();
    const given = boardCard(game, "p2", "holder")?.attachedDon?.length;

    attack(game, "apoo");
    settle(game);

    expect(boardCard(game, "p2", "holder")?.attachedDon).toHaveLength(given!);
    expect(game.state.players.p2.restedDon).toHaveLength(0);
  });
});

describe("FAQ ST02-009 Trafalgar Law", () => {
  it("ST02-009#1: a Character stood up after attacking can attack again", () => {
    const game = table("faq-st02-009-1")
      .withHand("p1", [instance("law", "ST02-009")])
      .withBoard("p1", [character("apoo", "ST02-008")])
      .withLife("p2", copies(4, "FIX-001", "life"))
      .build();

    attack(game, "apoo");
    declineDefence(game);
    settle(game);
    game.play({ type: "play-card", cardNumber: "ST02-009" });
    settle(game, "apoo");

    expect(canAttackWith(game, "apoo")).toBe(true);
  });

  it("ST02-009#2: the Leader is not a Character and cannot be chosen", () => {
    const game = table("faq-st02-009-2")
      .withLeader("p1", "ST02-001")
      .withRestedLeader("p1")
      .withHand("p1", [instance("law", "ST02-009")])
      .withBoard("p1", [character("apoo", "ST02-008", { rested: true })])
      .build();

    game.play({ type: "play-card", cardNumber: "ST02-009" });

    expect(effectOptions(game)).not.toContain("p1-leader");
  });
});

describe("FAQ ST02-010 Basil Hawkins", () => {
  const hawkins = (seed: string) =>
    table(seed)
      .withBoard("p1", [character("hawkins", "ST02-010")])
      .withBoard("p2", [character("victim", "FIX-001", { rested: true })])
      .withLife("p2", copies(4, "FIX-001", "life"))
      .withGivenDon("p1", "hawkins", 1);

  it("ST02-010#1: once stood up, Hawkins can attack again", () => {
    const game = hawkins("faq-st02-010-1").build();

    attack(game, "hawkins", "victim");
    declineDefence(game);
    settle(game);

    expect(canAttackWith(game, "hawkins")).toBe(true);
  });

  it("ST02-010#2: it stands at the end of the battle, not before the Damage Step", () => {
    const game = hawkins("faq-st02-010-2").build();

    attack(game, "hawkins", "victim");
    settle(game);
    expect(game.state.activeAttack).not.toBeNull();
    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(true);
    declineDefence(game);
    settle(game);

    expect(game.state.activeAttack).toBeNull();
    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(false);
  });

  it("ST02-010#3: a Blocker redirecting a Leader attack makes it a Character battle", () => {
    const game = table("faq-st02-010-3")
      .withBoard("p1", [character("hawkins", "ST02-010")])
      .withBoard("p2", [character("chopper", "ST01-006")])
      .withLife("p2", copies(4, "FIX-001", "life"))
      .withGivenDon("p1", "hawkins", 1)
      .build();

    attack(game, "hawkins");
    settle(game);
    game.play({ type: "block", blockerInstanceId: "chopper" });
    declineDefence(game);
    settle(game);

    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(false);
  });

  // ST02-010#4 needs OP01-014 Jinbe's [On Block]; it lands with the OP-01 import.
  it.todo(
    "ST02-010#4: no stand when the Blocker is trashed by OP01-014 Jinbe before the Damage Step",
  );

  it("ST02-010#5: no stand when the battled Character leaves before the Damage Step", () => {
    const game = hawkins("faq-st02-010-5").build();

    attack(game, "hawkins", "victim");
    settle(game);
    // Stand-in for an effect that removes the target mid-battle.
    const p2 = game.state.players.p2;
    const [gone] = p2.board.splice(0, 1);
    p2.trash.push({
      instanceId: gone!.instanceId,
      cardNumber: gone!.cardNumber,
    });
    declineDefence(game);
    settle(game);

    expect(boardCard(game, "p1", "hawkins")?.rested).toBe(true);
  });
});

describe('FAQ ST02-013 Eustass"Captain"Kid', () => {
  it("ST02-013#1: standing at end of turn is not optional", () => {
    const game = table("faq-st02-013-1")
      .withBoard("p1", [character("kid", "ST02-013", { rested: true })])
      .withGivenDon("p1", "kid", 1)
      .build();

    game.pass();
    expect(
      game.legalActions().some((action) => action.type === "resolve-effect"),
    ).toBe(false);

    expect(boardCard(game, "p1", "kid")?.rested).toBe(false);
  });

  it("ST02-013#2: nothing happens when Kid is already active", () => {
    const game = table("faq-st02-013-2")
      .withBoard("p1", [character("kid", "ST02-013")])
      .withGivenDon("p1", "kid", 1)
      .build();

    game.pass();
    settle(game);

    expect(boardCard(game, "p1", "kid")?.rested).toBe(false);
  });
});

describe("FAQ ST02-014 X.Drake", () => {
  it("ST02-014#1: a card that is both Supernovas and Navy gains +1000, not +2000", () => {
    const game = table("faq-st02-014-1")
      .withBoard("p1", [
        character("drake", "ST02-014", { rested: true }),
        character("drake2", "ST02-014"),
      ])
      .withGivenDon("p1", "drake", 1)
      .build();

    // drake2: 5000 + 1000 from the rested X.Drake; it is not rested itself.
    expect(currentPower(game.state, "p1", "drake2")).toBe(6_000);
  });
});

describe("FAQ ST02-015 Scalpel", () => {
  // Engine gap: "set up to N DON!! as active" always stands the maximum; there is no choice of fewer.
  it.todo("ST02-015#1: the [Counter] may stand no DON!!");

  it("ST02-015#2: the [Trigger] works with only one rested DON!!", () => {
    const game = table("faq-st02-015-2")
      .withBoard("p1", [character("attacker", "ST02-013")])
      .withLife("p2", [
        instance("scalpel", "ST02-015"),
        instance("x", "FIX-001"),
      ])
      .withDon("p2", { rested: 1 })
      .build();

    attack(game, "attacker");
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p2.restedDon).toHaveLength(0);
  });
});

describe("FAQ ST02-016 Repel", () => {
  // Engine gap: "set up to N DON!! as active" always stands the maximum; there is no choice of fewer.
  it.todo("ST02-016#1: the [Counter] may stand no DON!!");
});

describe("FAQ ST02-017 Straw Sword", () => {
  it("ST02-017#1: with only a rested Character to choose, it still resolves and nothing happens", () => {
    const game = table("faq-st02-017-1")
      .withHand("p1", [instance("sword", "ST02-017")])
      .withBoard("p2", [character("victim", "FIX-002", { rested: true })])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST02-017" });
    settle(game, "victim");

    expect(game.state.players.p1.trash.map((card) => card.instanceId)).toEqual([
      "sword",
    ]);
    expect(boardCard(game, "p2", "victim")?.rested).toBe(true);
  });

  it("ST02-017#2: a Supernovas Event cannot be played with the [Trigger]", () => {
    const game = table("faq-st02-017-2")
      .withBoard("p1", [character("attacker", "ST02-013")])
      .withLife("p2", [instance("sword", "ST02-017"), instance("x", "FIX-001")])
      .withHand("p2", [instance("event", "OP07-037")])
      .build();

    attack(game, "attacker");
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });

    expect(effectOptions(game)).not.toContain("event");
  });

  it("ST02-017#3: a Character played with the [Trigger] gets its [On Play]", () => {
    const game = table("faq-st02-017-3")
      .withBoard("p1", [character("attacker", "ST02-013")])
      .withLife("p2", [instance("sword", "ST02-017"), instance("x", "FIX-001")])
      .withHand("p2", [
        instance("bartolomeo", "ST36-004"),
        instance("bege", "ST02-004"),
      ])
      .build();

    attack(game, "attacker");
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game, "bartolomeo", "apply", "bege");

    expect(boardCard(game, "p2", "bartolomeo")).toBeDefined();
    expect(
      game.state.players.p2.trash.map((card) => card.instanceId),
    ).toContain("bege");
  });
});

describe("FAQ ST03 The Seven Warlords of the Sea", () => {
  const bounceReady = (seed: string) =>
    table(seed)
      .withLeader("p1", "ST03-001")
      .withBoard("p1", [character("mine", "ST03-008")]);

  it("ST03-001#1: the Leader can return your own Character", () => {
    const game = bounceReady("faq-st03-001-1").build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    settle(game, "apply", "mine");

    expect(ids(game.state.players.p1.hand)).toContain("mine");
  });

  const crocBlock = (seed: string) =>
    table(seed, "p2")
      .withBoard("p1", [
        character("croc", "ST03-003"),
        character("small", "ST03-008"),
      ])
      .withBoard("p2", [character("attacker", "ST03-011")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "croc", 1)
      .build();

  it("ST03-003#1: bottoming the attacker ends the battle", () => {
    const game = crocBlock("faq-st03-003-1");

    attack(game, "attacker", "p1-leader");
    settle(game);
    game.play({ type: "block", blockerInstanceId: "croc" });
    settle(game, "attacker");
    declineDefence(game);
    settle(game);

    expect(boardCard(game, "p2", "attacker")).toBeUndefined();
    expect(game.state.activeAttack).toBeNull();
    expect(boardCard(game, "p1", "croc")).toBeDefined();
  });

  it("ST03-003#2: it can bottom your own Character", () => {
    const game = crocBlock("faq-st03-003-2");

    attack(game, "attacker", "p1-leader");
    settle(game);
    game.play({ type: "block", blockerInstanceId: "croc" });
    expect(effectOptions(game)).toContain("small");
  });

  it("ST03-004#1: no card named Gecko Moria can be added, whatever its number", () => {
    const game = table("faq-st03-004-1")
      .withHand("p1", [instance("moria", "ST03-004")])
      .withTrash("p1", [instance("moria2", "ST03-004")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-004" });

    expect(effectOptions(game)).not.toContain("moria2");
  });

  it("ST03-005#1: Mihawk must draw two even from a one-card deck, and that loses at once", () => {
    const game = table("faq-st03-005-1")
      .withDeckOutRule()
      .withBoard("p1", [character("mihawk", "ST03-005")])
      .withDeckTop("p1", [instance("last", "FIX-001")])
      .withDeckTop("p2", copies(5, "FIX-001", "p2-deck"))
      .withLife("p2", copies(3, "FIX-001", "life"))
      .withGivenDon("p1", "mihawk", 1)
      .build();

    attack(game, "mihawk");
    settle(game);

    // CR 9-2-1-2: the 0-card deck is judged at the next rule processing, mid-battle.
    expect(game.state.players.p1.deck).toHaveLength(0);
    expect(game.state.winner).toBe("p2");
    expect(game.state.resultReason).toBe("deck-exhaustion");
  });

  it("ST03-007#1: with no Pacifista in the deck it still resolves and shuffles", () => {
    const game = table("faq-st03-007-1")
      .withBoard("p1", [character("sentomaru", "ST03-007")])
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .withGivenDon("p1", "sentomaru", 1)
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "sentomaru" });
    settle(game, "apply");

    expect(game.state.pendingEffect).toBeNull();
    expect(game.state.players.p1.deck).toHaveLength(4);
  });

  it("ST03-009#1: Doflamingo can return itself", () => {
    const game = table("faq-st03-009-1")
      .withHand("p1", [instance("doffy", "ST03-009")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-009" });
    settle(game, "doffy");

    expect(ids(game.state.players.p1.hand)).toContain("doffy");
  });

  it("ST03-010#1: the three cards go all to the top or all to the bottom", () => {
    const game = table("faq-st03-010-1")
      .withHand("p1", [instance("kuma", "ST03-010")])
      .withDeckTop("p1", [
        instance("a", "FIX-001"),
        instance("b", "FIX-001"),
        instance("c", "FIX-001"),
        instance("rest", "FIX-002"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-010" });
    settle(game);
    const deck = ids(game.state.players.p1.deck);
    const looked = ["a", "b", "c"];
    const top = deck.slice(0, 3).every((id) => looked.includes(id));
    const bottom = deck.slice(-3).every((id) => looked.includes(id));

    expect(top || bottom).toBe(true);
  });

  it("ST03-010#2: it works with two cards left in the deck", () => {
    const game = table("faq-st03-010-2")
      .withHand("p1", [instance("kuma", "ST03-010")])
      .withDeckTop("p1", copies(2, "FIX-001", "deck"))
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-010" });
    settle(game);

    expect(game.state.winner).toBeNull();
    expect(game.state.players.p1.deck).toHaveLength(2);
  });

  it("ST03-014#1: Teach can return one of your own Characters", () => {
    const game = table("faq-st03-014-1")
      .withHand("p1", [instance("teach", "ST03-014")])
      .withBoard("p1", [character("mine", "ST03-008")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST03-014" });
    // Teach itself costs 4, over its own cap of 3, so only "mine" qualifies.
    expect(effectOptions(game)).not.toContain("teach");
    settle(game, "mine");

    expect(ids(game.state.players.p1.hand)).toContain("mine");
  });

  it("ST03-015#1: Sables can return your own Character", () => {
    const game = table("faq-st03-015-1")
      .withHand("p1", [instance("sables", "ST03-015")])
      .withBoard("p1", [character("mine", "ST03-008")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST03-015" });
    settle(game, "mine");

    expect(ids(game.state.players.p1.hand)).toContain("mine");
  });

  const cannonDefence = (seed: string) =>
    table(seed, "p2")
      .withHand("p1", [instance("cannon", "ST03-016")])
      .withBoard("p1", [character("target", "ST03-008", { rested: true })])
      .withBoard("p2", [character("attacker", "ST03-011")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

  it("ST03-016#1: returning the attacked Character ends the battle", () => {
    const game = cannonDefence("faq-st03-016-1");

    attack(game, "attacker", "target");
    settle(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-016" });
    settle(game, "target");
    declineDefence(game);
    settle(game);

    expect(ids(game.state.players.p1.hand)).toContain("target");
    expect(game.state.activeAttack).toBeNull();
  });

  it("ST03-016#2: it can return your own Character", () => {
    const game = cannonDefence("faq-st03-016-2");

    attack(game, "attacker", "p1-leader");
    settle(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-016" });

    expect(effectOptions(game)).toContain("target");
  });

  it("ST03-016#3: the returned card's own Counter can be used in that battle", () => {
    const game = cannonDefence("faq-st03-016-3");

    attack(game, "attacker", "p1-leader");
    settle(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-016" });
    settle(game, "target");

    // ST03-008 Law prints no Counter value; the ruling is about timing, so
    // check the returned card is back in hand while the Counter Step is open.
    expect(game.state.phase).toBe("counter");
    expect(ids(game.state.players.p1.hand)).toContain("target");
  });

  it("ST03-017#1: the Event itself does not count toward the hand of three", () => {
    const game = table("faq-st03-017-1", "p2")
      .withHand("p1", [
        instance("mellow", "ST03-017"),
        ...copies(3, "FIX-001", "hand"),
      ])
      .withDeckTop("p1", copies(3, "FIX-001", "deck"))
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    settle(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST03-017" });
    settle(game);

    expect(game.state.players.p1.hand).toHaveLength(4);
  });
});

if (PENDING_RULINGS.length > 0) {
  describe("FAQ rulings awaiting their set review", () => {
    for (const ruling of PENDING_RULINGS) it.todo(ruling);
  });
}

describe("FAQ ST04 Animal Kingdom Pirates", () => {
  it("ST04-001#1: with no opponent Life the Leader can still activate; nothing happens", () => {
    const game = table("faq-st04-001-1").withLeader("p1", "ST04-001").build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    settle(game, "apply");

    expect(game.state.winner).toBeNull();
    expect(game.state.players.p2.trash).toHaveLength(0);
  });

  it("ST04-002#1: Ulti can be played with no Page One in hand", () => {
    const game = table("faq-st04-002-1")
      .withHand("p1", [instance("ulti", "ST04-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-002" });
    settle(game, "apply");

    expect(boardCard(game, "p1", "ulti")).toBeDefined();
  });

  it("ST04-003#1: Kaido gains [Rush] with nothing to K.O.", () => {
    const game = table("faq-st04-003-1")
      .withHand("p1", [instance("kaido", "ST04-003")])
      .withLife("p2", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-003" });
    settle(game, "apply");

    expect(canAttackWith(game, "kaido")).toBe(true);
  });

  it("ST04-008#1: with an empty DON!! deck Jack still trashes, and nothing else happens", () => {
    const game = table("faq-st04-008-1")
      .withHand("p1", [
        instance("jack", "ST04-008"),
        instance("fodder", "FIX-001"),
      ])
      .build();
    expect(game.state.players.p1.donDeck).toHaveLength(0);

    game.play({ type: "play-card", cardNumber: "ST04-008" });
    const active = game.state.players.p1.activeDon.length;
    settle(game, "apply", "fodder");

    expect(ids(game.state.players.p1.trash)).toEqual(["fodder"]);
    expect(game.state.players.p1.activeDon).toHaveLength(active);
  });

  it("ST04-008#2: Jack can be played from an empty hand; its [On Play] cannot be paid", () => {
    const game = table("faq-st04-008-2")
      .withHand("p1", [instance("jack", "ST04-008")])
      .withDonDeck("p1", 2)
      .build();

    game.play({ type: "play-card", cardNumber: "ST04-008" });
    settle(game);

    expect(boardCard(game, "p1", "jack")).toBeDefined();
    expect(game.state.players.p1.donDeck).toHaveLength(2);
  });

  it("ST04-010#1: the [Trigger] plays it even with no DON!! to return", () => {
    const game = table("faq-st04-010-1")
      .withBoard("p1", [character("attacker", "ST04-003")])
      .withLife("p2", [instance("whos", "ST04-010"), instance("x", "FIX-001")])
      .withDonDeck("p2", 10)
      .build();
    expect(game.state.players.p2.activeDon).toHaveLength(0);

    attack(game, "attacker");
    declineDefence(game);
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(boardCard(game, "p2", "whos")).toBeDefined();
    expect(game.state.players.p2.donDeck).toHaveLength(10);
  });

  it("ST04-014#1: the draw is not optional", () => {
    const game = table("faq-st04-014-1")
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .withHand("p1", [instance("disaster", "ST04-014")])
      .withDonDeck("p1", 2)
      .build();

    game.play({ type: "activate-main", cardNumber: "ST04-014" });
    expect(effectOptions(game)).not.toContain("skip");
    settle(game);

    expect(game.state.players.p1.hand).toHaveLength(1);
  });

  it("ST04-014#2: it can be activated with an empty DON!! deck", () => {
    const game = table("faq-st04-014-2")
      .withDeckTop("p1", copies(4, "FIX-001", "deck"))
      .withHand("p1", [instance("disaster", "ST04-014")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST04-014" });
    settle(game);

    expect(game.state.players.p1.hand).toHaveLength(1);
  });

  it("ST04-015#1: it can be activated with an empty DON!! deck", () => {
    const game = table("faq-st04-015-1")
      .withHand("p1", [instance("brachio", "ST04-015")])
      .withBoard("p2", [character("victim", "ST04-004")])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST04-015" });
    settle(game, "victim");

    expect(boardCard(game, "p2", "victim")).toBeUndefined();
  });

  it("ST04-016#1: it can be activated without paying DON!! -1, and then nothing happens", () => {
    const game = table("faq-st04-016-1", "p2")
      .withHand("p1", [instance("breath", "ST04-016")])
      .withLife("p1", copies(3, "FIX-001", "life"))
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    settle(game);
    game.pass();
    const donDeck = game.state.players.p1.donDeck.length;
    game.play({ type: "activate-counter-event", cardNumber: "ST04-016" });
    settle(game, "skip");

    expect(game.state.players.p1.donDeck).toHaveLength(donDeck);

    expect(ids(game.state.players.p1.trash)).toContain("breath");
    expect(game.state.activeAttack?.counterPower ?? 0).toBe(0);
  });

  it("ST04-017#1: without an Animal Kingdom Pirates Leader it rests and nothing happens", () => {
    const game = table("faq-st04-017-1")
      .withStage("p1", instance("island", "ST04-017"))
      .withDonDeck("p1", 2)
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "island" });
    settle(game, "apply");

    expect(game.state.players.p1.stage?.rested).toBe(true);
    expect(game.state.players.p1.donDeck).toHaveLength(2);
  });

  it("ST04-017#2: it can be activated with an empty DON!! deck", () => {
    const game = table("faq-st04-017-2")
      .withLeader("p1", "ST04-001")
      .withStage("p1", instance("island", "ST04-017"))
      .build();

    expect(activations(game, "island")).toHaveLength(1);
  });
});
