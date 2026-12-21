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

const neverImported = (card: string, set: string): string =>
  `${card} is not in packages/cards: no ${set} card was ever imported.`;

const st03 = (card: string) => neverImported(card, "ST-03");
const st04 = (card: string) => neverImported(card, "ST-04");

export const NOT_IN_POOL: Readonly<Record<string, string>> = {
  "ST03-001#1": st03("ST03-001 Crocodile (Leader)"),
  "ST03-003#1": st03("ST03-003 Crocodile"),
  "ST03-003#2": st03("ST03-003 Crocodile"),
  "ST03-004#1": st03("ST03-004 Gecko Moria"),
  "ST03-005#1": st03("ST03-005 Dracule Mihawk"),
  "ST03-007#1": st03("ST03-007 Sentomaru"),
  "ST03-009#1": st03("ST03-009 Donquixote Doflamingo"),
  "ST03-010#1": st03("ST03-010 Bartholomew Kuma"),
  "ST03-010#2": st03("ST03-010 Bartholomew Kuma"),
  "ST03-014#1": st03("ST03-014 Marshall.D.Teach"),
  "ST03-015#1": st03("ST03-015 Sables"),
  "ST03-016#1": st03("ST03-016 Thrust Pad Cannon"),
  "ST03-016#2": st03("ST03-016 Thrust Pad Cannon"),
  "ST03-016#3": st03("ST03-016 Thrust Pad Cannon"),
  "ST03-017#1": st03("ST03-017 Love-Love Mellow"),
  "ST04-001#1": st04("ST04-001 Kaido (Leader)"),
  "ST04-002#1": st04("ST04-002 Ulti"),
  "ST04-003#1": st04("ST04-003 Kaido"),
  "ST04-008#1": st04("ST04-008 Jack"),
  "ST04-008#2": st04("ST04-008 Jack"),
  "ST04-010#1": st04("ST04-010 Who's.Who"),
  "ST04-014#1": st04('ST04-014 Lead Performer "Disaster"'),
  "ST04-014#2": st04('ST04-014 Lead Performer "Disaster"'),
  "ST04-015#1": st04("ST04-015 Brachio Bomber"),
  "ST04-016#1": st04("ST04-016 Blast Breath"),
  "ST04-017#1": st04("ST04-017 Onigashima Island"),
  "ST04-017#2": st04("ST04-017 Onigashima Island"),
};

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
