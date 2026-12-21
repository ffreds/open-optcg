import { describe, expect, it } from "vitest";
import {
  currentPower,
  effectiveCost,
  hasKeyword,
  observe,
} from "@one-piece-sim/engine-core";

import {
  character,
  copies,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

export const NOT_ENGINE_QUESTIONS: Readonly<Record<string, string>> = {};

const ALL_NAMES_LEADER = "SEALED-LUFFY";

const table = (seed: string, active: "p1" | "p2" = "p1") =>
  scenario().seed(seed).atTurn(5, { active }).bareTable();

function offers(game: Game, player = game.player): string[] {
  return game
    .legalActions(player)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

function settle(game: Game): void {
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
}

function attack(game: Game, attacker: string, target: string): void {
  game.play({
    type: "attack",
    attackerInstanceId: attacker,
    targetInstanceId: target,
  });
}

function settleBySkipping(game: Game): void {
  while (game.state.pendingEffect) {
    game.play({ type: "resolve-effect", optionId: "skip" });
  }
}

function undefended(game: Game): void {
  while (
    (game.state.phase === "block" || game.state.phase === "counter") &&
    game.state.pendingEffect === null
  ) {
    game.pass();
  }
}

const ids = (cards: readonly { instanceId: string }[]): string[] =>
  cards.map((card) => card.instanceId);

function costOf(game: Game, player: "p1" | "p2", instanceId: string): number {
  const card = game.state.players[player].board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  if (!card) throw new Error(`${player} has no board card ${instanceId}`);
  return effectiveCost(game.state, player, card);
}

function getOutOfHere(game: Game, targets: readonly string[]): void {
  game.play({ summary: "Activate Get Out of Here!" });
  for (const target of targets) {
    game.play({ type: "resolve-effect", optionId: target });
  }
  if (game.player === "p2" && game.state.pendingEffect) {
    game.play({ type: "resolve-effect", optionId: "done" });
  }
}

function muggyBall(game: Game, target: string): void {
  game.play({ summary: "Activate Special Muggy Ball" });
  game.play({ type: "resolve-effect", optionId: target });
}

describe("FAQ OP-17 red", () => {
  it("OP17-001#1: the Newgate Leader cannot buy +4000 with an empty hand", () => {
    const build = (hand: number) =>
      table(`faq-op17-001-1-${hand}`, "p2")
        .withLeader("p1", "OP17-001")
        .withHand("p1", copies(hand, "FIX-001", "p1-hand"))
        .withBoard("p2", [character("attacker", "ST31-002")])
        .build();

    const empty = build(0);
    attack(empty, "attacker", "p1-leader");
    expect(empty.state.pendingEffect).toBeNull();

    const one = build(1);
    attack(one, "attacker", "p1-leader");
    expect(one.state.pendingEffect?.sourceCardNumber).toBe("OP17-001");
  });

  it("OP17-005#1: 'monocolored Leader' is a Leader of exactly one colour", () => {
    const play = (leader: string) => {
      const game = table(`faq-op17-005-1-${leader}`)
        .withLeader("p1", leader)
        .withHand("p1", [instance("newgate", "OP17-005")])
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-005" });
      settle(game);
      return currentPower(game.state, "p1", "p1-leader");
    };
    expect(play("OP17-001")).toBe(8000);
    expect(play("OP13-004")).toBe(5000);
  });

  const zeffSetsSeven = (seed: string, leader: string, hand: string) => {
    const game = table(seed)
      .withLeader("p1", leader)
      .withBoard("p1", [character("zeff", "EB04-004")])
      .withHand("p1", [instance("setter", hand)])
      .withLife("p2", copies(2, "FIX-001", "p2-life"))
      .withDeckTop("p1", copies(2, "FIX-001", "p1-deck"))
      .build();
    attack(game, "zeff", "p2-leader");
    settle(game);
    undefended(game);
    while (game.state.phase === "trigger") game.pass();
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
    return game;
  };

  it("OP17-008#1: Jozu over a 7000 base-power setter leaves the Leader at 8000", () => {
    const game = zeffSetsSeven("faq-op17-008-1", "OP17-001", "OP17-008");
    game.play({ type: "play-card", cardNumber: "OP17-008" });
    settle(game);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(8000);
  });

  it("OP17-010#1: Fossa grants nothing under a Leader with every card name", () => {
    const build = (leader?: string) => {
      const setup = table(`faq-op17-010-1-${leader ?? "plain"}`)
        .withBoard("p1", [character("fossa", "OP17-010")])
        .withBoard("p2", [character("big", "OP17-064")]);
      return (leader ? setup.withLeader("p1", leader) : setup).build();
    };
    for (const [leader, granted] of [
      [ALL_NAMES_LEADER, false],
      [undefined, true],
    ] as const) {
      const game = build(leader);
      game.play(
        (action) =>
          action.type === "activate-main" && action.actionId.includes("fossa"),
      );
      settle(game);
      expect(hasKeyword(game.state, "p1", "fossa", "Blocker")).toBe(granted);
      expect(currentPower(game.state, "p1", "fossa")).toBe(
        granted ? 5000 : 3000,
      );
    }
  });

  describe("OP17-015 Marco", () => {
    it("OP17-015#1: K.O.ing Marco in place of a removal that takes Marco and another together saves the other", () => {
      const game = table("faq-op17-015-1", "p2")
        .withLeader("p2", "OP17-099")
        .withHand("p2", [instance("conquest", "OP08-077")])
        .withBoard("p1", [
          character("fossa", "OP17-010"),
          character("marco", "OP17-015"),
        ])
        .build();

      game.play({ type: "activate-main", sourceCardNumber: "OP08-077" });
      while (game.player === "p2" && game.state.pendingEffect) {
        const options = offers(game, "p2");
        game.play({
          type: "resolve-effect",
          optionId:
            ["apply", "fossa", "marco"].find((id) => options.includes(id)) ??
            options[0],
        });
      }
      expect(offers(game)).toContain("replace:marco");
      game.play({ type: "resolve-effect", optionId: "replace:marco" });
      while (game.state.pendingEffect && game.player === "p1") {
        game.play({ type: "resolve-effect" });
      }

      expect(ids(game.state.players.p1.board)).toEqual(["fossa"]);
      expect(ids(game.state.players.p1.trash)).toEqual(["marco"]);
    });

    it("OP17-015#2: Marco answers a bounce, and a bottom-deck, of itself by being K.O.'d", () => {
      const bounced = table("faq-op17-015-2-bounce", "p2")
        .withHand("p2", [instance("muggy", "OP09-058")])
        .withBoard("p1", [character("marco", "OP17-015")])
        .build();
      muggyBall(bounced, "marco");
      expect(offers(bounced)).toContain("replace:marco");
      bounced.play({ type: "resolve-effect", optionId: "replace:marco" });
      while (bounced.state.pendingEffect && bounced.player === "p1") {
        bounced.play({ type: "resolve-effect" });
      }
      expect(ids(bounced.state.players.p1.hand)).toEqual([]);
      expect(ids(bounced.state.players.p1.trash)).toEqual(["marco"]);

      const bottomed = table("faq-op17-015-2-bottom", "p2")
        .withHand("p2", [instance("gloriosa", "OP17-046")])
        .withBoard("p1", [character("marco", "OP17-015")])
        .build();
      bottomed.play({ type: "play-card", cardNumber: "OP17-046" });
      bottomed.play({
        type: "resolve-effect",
        summary: "Bottom your opponent's cost-5-or-less Character",
      });
      bottomed.play({ type: "resolve-effect", optionId: "marco" });
      expect(offers(bottomed)).toContain("replace:marco");
      bottomed.play({ type: "resolve-effect", optionId: "replace:marco" });
      while (bottomed.state.pendingEffect && bottomed.player === "p1") {
        bottomed.play({ type: "resolve-effect" });
      }
      expect(ids(bottomed.state.players.p1.deck)).toEqual([]);
      expect(ids(bottomed.state.players.p1.trash)).toEqual(["marco"]);
    });
  });
});

describe("FAQ OP-17 green", () => {
  it("OP17-020#1: the Shanks Leader pays by resting a DON!! with an empty hand", () => {
    const game = table("faq-op17-020-1")
      .withLeader("p1", "OP17-020")
      .withBoard("p2", [character("target", "ST31-002", { rested: true })])
      .build();
    expect(game.state.players.p1.hand).toEqual([]);

    game.play(
      (action) =>
        action.type === "activate-main" &&
        action.sourceInstanceId === "p1-leader",
    );
    game.play({ type: "resolve-effect", optionId: "don" });
    if (offers(game).includes("target")) {
      game.play({ type: "resolve-effect", optionId: "target" });
    }

    expect(game.state.players.p1.restedDon).toHaveLength(1);
    expect(
      game.state.players.p2.board[0]?.cannotRefreshUntilTurn,
    ).toBeDefined();
  });

  describe("OP17-021 Crone Oli", () => {
    const haruta = (seed: string, board: ReturnType<typeof character>[]) => {
      const game = table(seed, "p2")
        .withHand("p2", [instance("haruta", "OP17-009")])
        .withBoard("p1", board)
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-009" });
      return game;
    };

    it("OP17-021#1: Oli's replacement answers a removal of Oli herself", () => {
      const game = haruta("faq-op17-021-1", [
        character("oli", "OP17-021"),
        character("fugar", "OP17-026"),
      ]);
      game.play({ type: "resolve-effect", optionId: "oli" });
      expect(offers(game)).toContain("replace:oli");
      game.play({ type: "resolve-effect", optionId: "replace:oli" });
      game.play({ type: "resolve-effect", optionId: "fugar" });
      expect(ids(game.state.players.p1.board)).toEqual(["oli", "fugar"]);
    });

    it("OP17-021#2: Oli may rest herself as the card the replacement rests", () => {
      const game = haruta("faq-op17-021-2", [character("oli", "OP17-021")]);
      game.play({ type: "resolve-effect", optionId: "oli" });
      game.play({ type: "resolve-effect", optionId: "replace:oli" });
      if (game.player === "p1" && game.state.pendingEffect) {
        expect(offers(game)).toContain("oli");
        game.play({ type: "resolve-effect", optionId: "oli" });
      }
      expect(game.state.players.p1.board).toEqual([
        expect.objectContaining({ instanceId: "oli", rested: true }),
      ]);
    });

    it("OP17-021#3: one rest saves two {Red-Haired Pirates} Characters removed together", () => {
      const game = table("faq-op17-021-3", "p2")
        .withHand("p2", [instance("gooh", "OP09-018")])
        .withBoard("p1", [
          character("oli", "OP17-021"),
          character("fugar", "OP17-026"),
          character("spare", "OP17-006"),
        ])
        .build();
      getOutOfHere(game, ["oli", "fugar"]);
      game.play({ type: "resolve-effect", optionId: "replace:oli" });
      game.play({ type: "resolve-effect", optionId: "spare" });

      expect(game.state.pendingEffect).toBeNull();
      expect(ids(game.state.players.p1.board)).toEqual([
        "oli",
        "fugar",
        "spare",
      ]);
      expect(
        game.state.players.p1.board.filter((card) => card.rested),
      ).toHaveLength(1);
    });
  });

  describe("OP17-023 Nami", () => {
    it("OP17-023#1: Nami rests herself in place of her own K.O.", () => {
      const game = table("faq-op17-023-1", "p2")
        .withHand("p2", [instance("haruta", "OP17-009")])
        .withBoard("p1", [character("nami", "OP17-023")])
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-009" });
      game.play({ type: "resolve-effect", optionId: "nami" });
      game.play({ type: "resolve-effect", optionId: "replace:nami" });
      expect(game.state.players.p1.board).toEqual([
        expect.objectContaining({ instanceId: "nami", rested: true }),
      ]);
    });

    it("OP17-023#2: one rest of Nami saves two Characters K.O.'d together", () => {
      const game = table("faq-op17-023-2", "p2")
        .withHand("p2", [instance("gooh", "OP09-018")])
        .withBoard("p1", [
          character("nami", "OP17-023"),
          character("sanji", "OP17-082"),
        ])
        .build();
      getOutOfHere(game, ["nami", "sanji"]);
      game.play({ type: "resolve-effect", optionId: "replace:nami" });
      expect(game.state.pendingEffect).toBeNull();
      expect(ids(game.state.players.p1.board)).toEqual(["nami", "sanji"]);
    });
  });

  it("OP17-034#1: Rockstar leaves the Leader's base power alone while the opponent's Leader is under 6000", () => {
    const game = table("faq-op17-034-1")
      .withLeader("p1", "OP17-020")
      .withBoard("p1", [character("rockstar", "OP17-034")])
      .withDon("p1", { rested: 1 })
      .build();
    expect(currentPower(game.state, "p2", "p2-leader")).toBe(5000);
    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "rockstar",
        ),
    ).toBe(false);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5000);
  });
});

describe("FAQ OP-17 blue", () => {
  describe("OP17-039 Rocks.D.Xebec", () => {
    const xebec = (seed: string, top: string) => {
      const game = table(seed)
        .withLeader("p1", "OP17-039")
        .withHand("p1", [instance("pitch", "FIX-001")])
        .withDeckTop("p1", [
          instance("revealed", top),
          instance("second", "FIX-002"),
          instance("third", "FIX-002"),
        ])
        .build();
      attack(game, "p1-leader", "p2-leader");
      game.play({ type: "resolve-effect", optionId: "apply" });
      game.play({ type: "resolve-effect", optionId: "pitch" });
      settle(game);
      return game;
    };

    it("OP17-039#1: a {Rocks Pirates} reveal is drawn as one of the 2 cards", () => {
      const game = xebec("faq-op17-039-1-rocks", "OP17-045");
      expect(ids(game.state.players.p1.hand)).toEqual(["revealed", "second"]);
      expect(ids(game.state.players.p1.deck)).toEqual(["third"]);
    });

    it("OP17-039#1: any other reveal goes back on top of the deck", () => {
      const game = xebec("faq-op17-039-1-other", "FIX-001");
      expect(game.state.players.p1.hand).toEqual([]);
      expect(ids(game.state.players.p1.deck)).toEqual([
        "revealed",
        "second",
        "third",
      ]);
    });
  });

  it("OP17-040#1: Newgate's 'when attacked' is offered before [Blocker] and Counter", () => {
    const game = table("faq-op17-040-1", "p2")
      .withLeader("p1", "OP17-039")
      .withBoard("p1", [
        character("newgate", "OP17-040"),
        character("blocker", "OP17-041"),
      ])
      .withHand("p1", [instance("pitch", "FIX-001")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();
    attack(game, "attacker", "p1-leader");

    expect(game.player).toBe("p1");
    expect(game.state.phase).toBe("block");
    expect(game.state.pendingEffect?.sourceInstanceId).toBe("newgate");
    expect(game.legalActions().some((action) => action.type === "block")).toBe(
      false,
    );
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "pitch" });
    expect(game.state.activeAttack?.counterPower).toBe(3000);
    expect(game.legalActions().some((action) => action.type === "block")).toBe(
      true,
    );
  });

  it("OP17-043#1: Ganzui's 6000 loses to a 7000 base-power setter already applied", () => {
    const game = zeffSetsSevenForGanzui();
    game.play({ type: "play-card", cardNumber: "OP17-043" });
    settle(game);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
  });

  describe("OP17-044 Captain John", () => {
    // P-067 is not in the card pool, so two rested Captain Johns pose the two-taunt board.
    for (const leader of ["OP17-039", ALL_NAMES_LEADER]) {
      it(`OP17-044#1: under ${leader}, the opponent may attack either rested taunt`, () => {
        const game = table(`faq-op17-044-1-${leader}`, "p2")
          .withLeader("p1", leader)
          .withBoard("p1", [
            character("john-a", "OP17-044", { rested: true }),
            character("john-b", "OP17-044", { rested: true }),
            character("other", "ST31-002", { rested: true }),
          ])
          .build();
        const targets = new Set(
          game
            .legalActions()
            .flatMap((action) =>
              action.type === "attack" ? [action.targetInstanceId] : [],
            ),
        );
        expect([...targets].sort()).toEqual(["john-a", "john-b"]);
      });
    }
  });

  it("OP17-045#1: Kyo's replacement is not offered on a hand of 0 or 1 card", () => {
    for (const hand of [0, 1]) {
      const game = table(`faq-op17-045-1-${hand}`, "p2")
        .withHand("p2", [instance("haruta", "OP17-009")])
        .withHand("p1", copies(hand, "FIX-001", "p1-hand"))
        .withBoard("p1", [
          character("kyo", "OP17-045"),
          character("sanji", "OP17-082"),
        ])
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-009" });
      game.play({ type: "resolve-effect", optionId: "sanji" });
      expect(game.state.pendingEffect).toBeNull();
      expect(ids(game.state.players.p1.board)).toEqual(["kyo"]);
    }
  });

  it("OP17-047#1: the opponent picks which of their own cards Shiki bottoms", () => {
    const game = table("faq-op17-047-1")
      .withBoard("p1", [character("shiki", "OP17-047")])
      .withHand("p2", copies(3, "FIX-001", "p2-hand"))
      .withDeckTop("p2", copies(2, "FIX-002", "p2-deck"))
      .build();
    game.pass();
    expect(game.player).toBe("p2");
    expect(game.state.pendingEffect?.playerId).toBe("p2");
    expect(offers(game, "p1")).toEqual([]);
    expect(offers(game, "p2").sort()).toEqual([
      "p2-hand-1",
      "p2-hand-2",
      "p2-hand-3",
    ]);
    game.play({ type: "resolve-effect", optionId: "p2-hand-2" });
    expect(game.state.players.p2.deck.at(-1)?.instanceId).toBe("p2-hand-2");
    expect(game.state.pendingEffect).toBeNull();
    expect(game.state.turnPlayerId).toBe("p2");
    expect(game.player).toBe("p2");
  });

  describe("OP17-049 Charlotte Linlin", () => {
    const linlin = (seed: string, opponentHand: number) => {
      const game = table(seed)
        .withHand("p1", [instance("linlin", "OP17-049")])
        .withDeckTop("p1", copies(2, "FIX-002", "p1-deck"))
        .withHand("p2", copies(opponentHand, "FIX-001", "p2-hand"))
        .withDeckTop("p2", copies(2, "FIX-002", "p2-deck"))
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-049" });
      expect(game.player).toBe("p2");
      return game;
    };

    it("OP17-049#1: the draw branch draws for Linlin's controller", () => {
      const game = linlin("faq-op17-049-1", 3);
      game.play({ type: "resolve-effect", optionId: "draw" });
      expect(ids(game.state.players.p1.hand)).toEqual([
        "p1-deck-1",
        "p1-deck-2",
      ]);
      expect(game.state.players.p2.hand).toHaveLength(3);
    });

    it("OP17-049#2: the discard branch has the opponent pick 2 of their own cards", () => {
      const game = linlin("faq-op17-049-2", 3);
      game.play({ type: "resolve-effect", optionId: "opponent-discards" });
      expect(game.player).toBe("p2");
      expect(offers(game, "p2").sort()).toEqual([
        "p2-hand-1",
        "p2-hand-2",
        "p2-hand-3",
      ]);
      game.play({ type: "resolve-effect", optionId: "p2-hand-3" });
      game.play({ type: "resolve-effect", optionId: "p2-hand-1" });
      expect(ids(game.state.players.p2.trash).sort()).toEqual([
        "p2-hand-1",
        "p2-hand-3",
      ]);
    });

    it("OP17-049#3: the discard branch can be chosen on 1 or 0 cards, trashing what there is", () => {
      const one = linlin("faq-op17-049-3-one", 1);
      one.play({ type: "resolve-effect", optionId: "opponent-discards" });
      expect(one.state.pendingEffect).toBeNull();
      expect(ids(one.state.players.p2.trash)).toEqual(["p2-hand-1"]);

      const none = linlin("faq-op17-049-3-none", 0);
      expect(offers(none, "p2")).toContain("opponent-discards");
      none.play({ type: "resolve-effect", optionId: "opponent-discards" });
      expect(none.state.pendingEffect).toBeNull();
      expect(none.state.players.p2.trash).toEqual([]);
      expect(none.state.players.p1.hand).toEqual([]);
    });
  });

  it("OP17-050#1: Streusen sends both cards to the same end of the deck", () => {
    const game = table("faq-op17-050-1")
      .withHand("p1", [instance("streusen", "OP17-050")])
      .withDeckTop("p1", [
        instance("a", "FIX-001"),
        instance("b", "FIX-002"),
        instance("c", "FIX-001"),
      ])
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-050" });
    const summaries = game
      .legalActions()
      .filter((action) => action.type === "resolve-effect")
      .map((action) => action.summary);
    expect(summaries.length).toBeGreaterThan(0);
    settle(game);
    const deck = ids(game.state.players.p1.deck);
    const hand = ids(game.state.players.p1.hand);
    if (hand[0] === "c") {
      expect(deck.slice(-2).sort()).toEqual(["a", "b"]);
    } else {
      expect(["a", "b"]).toContain(hand[0]);
      expect(deck.at(-1)).toBe("c");
    }
  });

  it("OP17-053#1: the opponent picks which 2 of their own cards Barbell bottoms", () => {
    const game = table("faq-op17-053-1", "p2")
      .withBoard("p1", [character("barbell", "OP17-053", { rested: true })])
      .withHand("p2", copies(3, "FIX-001", "p2-hand"))
      .withBoard("p2", [character("attacker", "OP17-022")])
      .build();
    attack(game, "attacker", "barbell");
    undefended(game);
    expect(game.state.pendingEffect?.playerId).toBe("p2");
    expect(offers(game, "p2").sort()).toEqual([
      "p2-hand-1",
      "p2-hand-2",
      "p2-hand-3",
    ]);
    expect(offers(game, "p1")).toEqual([]);
    game.play({ type: "resolve-effect", optionId: "p2-hand-3" });
    settle(game);
    expect(ids(game.state.players.p2.hand)).toHaveLength(1);
    expect(ids(game.state.players.p2.deck)).toContain("p2-hand-3");
  });
});

function zeffSetsSevenForGanzui(): Game {
  const game = table("faq-op17-043-1")
    .withLeader("p1", "OP17-039")
    .withBoard("p1", [character("zeff", "EB04-004")])
    .withHand("p1", [instance("ganzui", "OP17-043")])
    .withLife("p2", copies(2, "FIX-001", "p2-life"))
    .build();
  attack(game, "zeff", "p2-leader");
  settle(game);
  undefended(game);
  while (game.state.phase === "trigger") game.pass();
  expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);
  return game;
}

describe("FAQ OP-17 purple", () => {
  function declineThenAgain(seed: string, offered: (game: Game) => boolean) {
    const game = table(seed, "p2")
      .withLeader("p1", "OP17-058")
      .withBoard("p1", [character("maria", "OP17-072")])
      .withHand("p1", copies(2, "FIX-001", "p1-hand"))
      .withLife("p1", copies(3, "FIX-001", "p1-life"))
      .withBoard("p2", [
        character("first", "ST31-002"),
        character("second", "ST31-002"),
      ])
      .build();
    const skipUntilOffered = (): boolean => {
      while (game.state.pendingEffect && !offered(game)) {
        game.play({ type: "resolve-effect", optionId: "skip" });
      }
      return offered(game);
    };

    attack(game, "first", "p1-leader");
    expect(skipUntilOffered()).toBe(true);
    settleBySkipping(game);
    undefended(game);
    expect(game.state.players.p1.life).toHaveLength(2);

    attack(game, "second", "p1-leader");
    return skipUntilOffered();
  }

  it("OP17-058#1: the Kaido Leader declined on one attack is offered on the next", () => {
    expect(
      declineThenAgain(
        "faq-op17-058-1",
        (game) => game.state.pendingEffect?.sourceInstanceId === "p1-leader",
      ),
    ).toBe(true);
  });

  it("OP17-063#1: with OP16-118 Ace beside Kaido, an 8000+ no-Counter Character in hand counts +2000", () => {
    const game = table("faq-op17-063-1")
      .withBoard("p1", [
        character("kaido", "OP17-063"),
        character("ace", "OP16-118"),
      ])
      .withHand("p1", [
        instance("big", "OP17-005"),
        instance("small", "OP17-045"),
      ])
      .build();
    const hand = observe(game.state, "p1").self.hand;
    const counter = (id: string) =>
      hand.find((card) => card.instanceId === id)?.currentCounter;
    expect(counter("big")).toBe(2000);
    expect(counter("small")).toBe(1000);
  });

  it("OP17-072#1: Black Maria declined on one attack is offered on the next", () => {
    expect(
      declineThenAgain(
        "faq-op17-072-1",
        (game) => game.state.pendingEffect?.sourceInstanceId === "maria",
      ),
    ).toBe(true);
  });

  it("OP17-075#1: X.Drake's controller picks the card out of the opponent's hand, face-down", () => {
    const game = table("faq-op17-075-1")
      .withHand("p1", [instance("drake", "OP17-075")])
      .withHand("p2", copies(3, "FIX-001", "p2-hand"))
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-075" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    while (offers(game, "p1").some((id) => id.startsWith("return-don"))) {
      game.play({ type: "resolve-effect" });
    }
    expect(game.player).toBe("p1");
    expect(offers(game, "p2")).toEqual([]);
    const picks = offers(game, "p1");
    expect(picks).toHaveLength(3);
    game.play({ type: "resolve-effect", optionId: picks[1] });
    settle(game);
    expect(game.state.players.p2.hand).toHaveLength(2);
    expect(game.state.players.p2.trash).toHaveLength(1);
  });
});

describe("FAQ OP-17 black", () => {
  const teachAttacks = (
    seed: string,
    board: ReturnType<typeof character>[],
  ) => {
    const game = table(seed, "p2")
      .withLeader("p1", "OP17-079")
      .withBoard("p1", board)
      .withBoard("p2", [character("teach", "P-100")])
      .build();
    attack(game, "teach", "p1-leader");
    settle(game);
    return game;
  };

  it("OP17-079#1: with the Luffy Leader negated, cost-12 Characters lose [Blocker]", () => {
    // Control uses a board P-100 cannot reach because P-100 also negates Loki/Saul's own +12 cost
    const control = table("faq-op17-079-1-control")
      .withLeader("p1", "OP17-079")
      .withBoard("p1", [character("loki", "OP17-119")])
      .build();
    expect(hasKeyword(control.state, "p1", "loki", "Blocker")).toBe(true);

    const game = teachAttacks("faq-op17-079-1", [
      character("loki", "OP17-119"),
    ]);
    expect(hasKeyword(game.state, "p1", "loki", "Blocker")).toBe(false);
    expect(
      game.legalActions("p1").some((action) => action.type === "block"),
    ).toBe(false);
  });

  it("OP17-079#2: a Character whose own +12 cost is negated drops under 12 and loses [Blocker]", () => {
    const game = table("faq-op17-079-2")
      .withLeader("p1", "OP17-079")
      .withBoard("p1", [
        character("saul", "OP17-089"),
        character("attacker", "ST31-002"),
      ])
      .withLife("p2", [instance("vortex", "OP09-097")])
      .build();
    expect(costOf(game, "p1", "saul")).toBe(16);
    expect(hasKeyword(game.state, "p1", "saul", "Blocker")).toBe(true);

    attack(game, "attacker", "p2-leader");
    undefended(game);
    expect(game.state.phase).toBe("trigger");
    game.play({ type: "resolve-trigger", optionId: "activate" });
    game.play({ type: "resolve-effect", optionId: "saul" });
    settle(game);

    expect(costOf(game, "p1", "saul")).toBe(4);
    expect(hasKeyword(game.state, "p1", "saul", "Blocker")).toBe(false);
  });

  const handAndField = (seed: string, cardNumber: string) => {
    const game = table(seed)
      .withLeader("p1", "OP17-079")
      .withHand("p1", [instance("in-hand", cardNumber)])
      .withBoard("p1", [character("on-field", cardNumber)])
      .withTrash("p1", [instance("in-trash", cardNumber)])
      .build();
    const inHand = observe(game.state, "p1").self.hand.find(
      (card) => card.instanceId === "in-hand",
    );
    return {
      hand: inHand?.currentCost,
      field: costOf(game, "p1", "on-field"),
    };
  };

  for (const [qa, cardNumber, printed] of [
    ["OP17-085#1", "OP17-085", 5],
    ["OP17-089#1", "OP17-089", 4],
    ["OP17-092#1", "OP17-092", 5],
    ["OP17-094#1", "OP17-094", 1],
    ["OP17-119#3", "OP17-119", 6],
  ] as const) {
    it(`${qa}: the +12 cost applies on the field only, not in hand`, () => {
      expect(handAndField(`faq-${qa}`, cardNumber)).toEqual({
        hand: printed,
        field: printed + 12,
      });
    });
  }

  it("OP17-091#1: the opponent picks which of their own cards Brook trashes", () => {
    const game = table("faq-op17-091-1")
      .withLeader("p1", "OP17-079")
      .withBoard("p1", [character("loki", "OP17-119")])
      .withHand("p1", [instance("brook", "OP17-091")])
      .withHand("p2", copies(3, "FIX-001", "p2-hand"))
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-091" });
    expect(game.player).toBe("p2");
    expect(offers(game, "p2").sort()).toEqual([
      "p2-hand-1",
      "p2-hand-2",
      "p2-hand-3",
    ]);
    game.play({ type: "resolve-effect", optionId: "p2-hand-2" });
    expect(ids(game.state.players.p2.trash)).toEqual(["p2-hand-2"]);
  });

  describe("OP17-095 Roronoa Zoro", () => {
    it("OP17-095#1: Zoro's replacement answers a removal of Zoro himself", () => {
      const game = table("faq-op17-095-1", "p2")
        .withHand("p2", [instance("haruta", "OP17-009")])
        .withTrash("p1", copies(3, "FIX-001", "dead"))
        .withBoard("p1", [character("zoro", "OP17-095")])
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-009" });
      game.play({ type: "resolve-effect", optionId: "zoro" });
      expect(offers(game)).toContain("replace:zoro");
      game.play({ type: "resolve-effect", optionId: "replace:zoro" });
      for (const id of ["dead-1", "dead-2", "dead-3"]) {
        if (game.state.pendingEffect) {
          game.play({ type: "resolve-effect", optionId: id });
        }
      }
      expect(ids(game.state.players.p1.board)).toEqual(["zoro"]);
      expect(game.state.players.p1.trash).toEqual([]);
    });

    it("OP17-095#2: one bury of 3 saves two Characters removed together", () => {
      const game = table("faq-op17-095-2", "p2")
        .withHand("p2", [instance("gooh", "OP09-018")])
        .withTrash("p1", copies(6, "FIX-001", "dead"))
        .withBoard("p1", [
          character("zoro", "OP17-095"),
          character("sanji", "OP17-082"),
        ])
        .build();
      getOutOfHere(game, ["zoro", "sanji"]);
      game.play({ type: "resolve-effect", optionId: "replace:zoro" });
      for (const id of ["dead-1", "dead-2", "dead-3"]) {
        game.play({ type: "resolve-effect", optionId: id });
      }
      expect(game.state.pendingEffect).toBeNull();
      expect(ids(game.state.players.p1.board)).toEqual(["zoro", "sanji"]);
      expect(game.state.players.p1.trash).toHaveLength(3);
    });
  });

  it("OP17-097#1: the −1 cost does not reach a Character the opponent plays later that turn", () => {
    const game = table("faq-op17-097-1")
      .withHand("p1", [instance("rage", "OP17-097")])
      .withBoard("p1", [character("attacker", "ST31-002")])
      .withBoard("p2", [character("early", "OP17-108")])
      .withLife("p2", [instance("daifuku", "OP17-107")])
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "OP17-097" });
    settle(game);
    expect(costOf(game, "p2", "early")).toBe(2);

    attack(game, "attacker", "p2-leader");
    undefended(game);
    expect(game.state.phase).toBe("trigger");
    game.play({ type: "resolve-trigger", optionId: "activate" });
    settle(game);

    expect(ids(game.state.players.p2.board)).toContain("daifuku");
    expect(costOf(game, "p2", "daifuku")).toBe(3);
    expect(costOf(game, "p2", "early")).toBe(2);
  });
});

describe("FAQ OP-17 yellow", () => {
  describe("OP17-099 Charlotte Linlin", () => {
    const linlinAttacks = (
      seed: string,
      hand: ReturnType<typeof instance>[],
      opponentHand = 3,
    ) => {
      const game = table(seed)
        .withLeader("p1", "OP17-099")
        .withHand("p1", hand)
        .withDeckTop("p1", [instance("banked", "FIX-002")])
        .withHand("p2", copies(opponentHand, "FIX-001", "p2-hand"))
        .build();
      attack(game, "p1-leader", "p2-leader");
      game.play({ type: "resolve-effect", optionId: "apply" });
      game.play({ type: "resolve-effect", optionId: "pitch" });
      expect(game.state.pendingEffect?.playerId).toBe("p2");
      return game;
    };

    it("OP17-099#1: the mill-and-Life branch trashes and banks for Linlin's controller", () => {
      const game = linlinAttacks("faq-op17-099-1", [
        instance("pitch", "FIX-001"),
        instance("milled", "FIX-002"),
      ]);
      game.play({ type: "resolve-effect", optionId: "mill-then-life" });
      while (game.state.pendingEffect) {
        expect(game.state.pendingEffect.playerId).toBe("p1");
        const options = offers(game, "p1");
        game.play({
          type: "resolve-effect",
          optionId: options.includes("milled")
            ? "milled"
            : options.includes("banked")
              ? "banked"
              : options[0],
        });
      }
      expect(ids(game.state.players.p1.trash).sort()).toEqual([
        "milled",
        "pitch",
      ]);
      expect(ids(game.state.players.p1.life)).toEqual(["banked"]);
      expect(game.state.players.p2.hand).toHaveLength(3);
    });

    it("OP17-099#2: with nothing left to mill the branch still banks the Life card", () => {
      const game = linlinAttacks("faq-op17-099-2", [
        instance("pitch", "FIX-001"),
      ]);
      expect(offers(game, "p2")).toContain("mill-then-life");
      game.play({ type: "resolve-effect", optionId: "mill-then-life" });
      while (game.state.pendingEffect) {
        const options = offers(game, "p1");
        game.play({
          type: "resolve-effect",
          optionId: options.includes("banked") ? "banked" : options[0],
        });
      }
      expect(ids(game.state.players.p1.trash)).toEqual(["pitch"]);
      expect(ids(game.state.players.p1.life)).toEqual(["banked"]);
    });

    it("OP17-099#3: the opponent-discard branch takes a card at random, asking no one", () => {
      const game = linlinAttacks("faq-op17-099-3", [
        instance("pitch", "FIX-001"),
      ]);
      game.play({ type: "resolve-effect", optionId: "opponent-discards" });
      expect(game.state.pendingEffect).toBeNull();
      expect(game.state.players.p2.hand).toHaveLength(2);
      expect(game.state.players.p2.trash).toHaveLength(1);
    });
  });

  const playedFromTrigger = (
    seed: string,
    lifeCard: string,
    leader = "OP17-099",
  ) => {
    const game = table(seed, "p2")
      .withLeader("p1", leader)
      .withLife("p1", [instance("from-life", lifeCard)])
      .withDeckTop("p1", copies(2, "FIX-002", "p1-deck"))
      .withHand("p1", copies(3, "FIX-001", "p1-hand"))
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withHand("p2", copies(2, "FIX-001", "p2-hand"))
      .build();
    attack(game, "attacker", "p1-leader");
    undefended(game);
    expect(game.state.phase).toBe("trigger");
    game.play({ type: "resolve-trigger", optionId: "activate" });
    return game;
  };

  const yourTurnOnly = (qa: string, cardNumber: string): void => {
    it(`${qa}: played by its [Trigger] on the opponent's turn, its [Your Turn] [On Play] does not activate`, () => {
      const game = playedFromTrigger(`faq-${qa}`, cardNumber);
      expect(ids(game.state.players.p1.board)).toContain("from-life");
      expect(game.state.pendingEffect).toBeNull();
      expect(game.state.players.p1.life).toEqual([]);
      expect(game.state.players.p1.hand).toHaveLength(3);
      expect(game.state.players.p1.restedDon).toEqual([]);
      expect(game.state.players.p2.hand).toHaveLength(2);
    });
  };

  describe("OP17-103 Charlotte Katakuri", () => {
    it("OP17-103#1: banks the Life card with no opponent Character to debuff", () => {
      const game = table("faq-op17-103-1")
        .withLeader("p1", "OP17-099")
        .withHand("p1", [instance("katakuri", "OP17-103")])
        .withDeckTop("p1", [instance("banked", "FIX-002")])
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-103" });
      if (offers(game).includes("banked")) {
        game.play({ type: "resolve-effect", optionId: "banked" });
      }
      settle(game);
      expect(ids(game.state.players.p1.life)).toEqual(["banked"]);
    });

    yourTurnOnly("OP17-103#2", "OP17-103");
  });

  yourTurnOnly("OP17-104#1", "OP17-104");

  it("OP17-105#1: Chiffon cannot return a Character that only mentions [Trigger]", () => {
    const game = table("faq-op17-105-1")
      .withHand("p1", [
        instance("chiffon", "OP17-105"),
        instance("fuel", "OP17-107"),
      ])
      .withBoard("p2", [
        character("mentions", "OP17-112"),
        character("has", "OP17-107"),
      ])
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-105" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "fuel" });
    expect(offers(game)).toContain("has");
    expect(offers(game)).not.toContain("mentions");
  });

  describe("OP17-106 Charlotte Smoothie", () => {
    it("OP17-106#1: the opponent picks which of their own cards is trashed", () => {
      const game = table("faq-op17-106-1")
        .withHand("p1", [instance("smoothie", "OP17-106")])
        .withDeckTop("p1", [instance("banked", "FIX-002")])
        .withHand("p2", copies(3, "FIX-001", "p2-hand"))
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-106" });
      game.play({ type: "resolve-effect", optionId: "apply" });
      while (game.state.pendingEffect && game.player === "p1") {
        const options = offers(game, "p1");
        game.play({
          type: "resolve-effect",
          optionId: options.includes("banked") ? "banked" : options[0],
        });
      }
      expect(game.player).toBe("p2");
      expect(offers(game, "p2").sort()).toEqual([
        "p2-hand-1",
        "p2-hand-2",
        "p2-hand-3",
      ]);
      game.play({ type: "resolve-effect", optionId: "p2-hand-3" });
      expect(ids(game.state.players.p2.trash)).toEqual(["p2-hand-3"]);
    });

    yourTurnOnly("OP17-106#2", "OP17-106");
  });

  describe("OP17-110 Charlotte Perospero", () => {
    it("OP17-110#1: Perospero itself gains [Rush], not the Character it plays", () => {
      const game = table("faq-op17-110-1")
        .withLeader("p1", "OP17-099")
        .withHand("p1", [
          instance("perospero", "OP17-110"),
          instance("daifuku", "OP17-107"),
        ])
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-110" });
      game.play({ type: "resolve-effect", optionId: "daifuku" });
      settle(game);
      expect(ids(game.state.players.p1.board)).toEqual([
        "perospero",
        "daifuku",
      ]);
      expect(hasKeyword(game.state, "p1", "perospero", "Rush")).toBe(true);
      expect(hasKeyword(game.state, "p1", "daifuku", "Rush")).toBe(false);
    });

    yourTurnOnly("OP17-110#2", "OP17-110");
  });

  describe("OP17-112 Charlotte Linlin", () => {
    it("OP17-112#1: Linlin's controller chooses the mode", () => {
      const game = table("faq-op17-112-1")
        .withHand("p1", [instance("linlin", "OP17-112")])
        .withDeckTop("p1", copies(2, "FIX-002", "p1-deck"))
        .withLife("p2", copies(1, "FIX-001", "p2-life"))
        .build();
      game.play({ type: "play-card", cardNumber: "OP17-112" });
      expect(game.player).toBe("p1");
      expect(offers(game, "p1")).toEqual(
        expect.arrayContaining(["life", "steal"]),
      );
      expect(offers(game, "p2")).toEqual([]);
    });

    it("OP17-112#2: a 4000 [Trigger] Character raised to 8000 is no longer a 4000 base-power Character", () => {
      const options = (board: ReturnType<typeof character>[]) => {
        const game = table(`faq-op17-112-2-${board.length}`)
          .withLeader("p1", "OP12-001")
          .withHand("p1", copies(2, "OP12-019", "event"))
          .withBoard("p1", board)
          .build();
        game.play({ summary: "Activate Silvers Rayleigh [OP12-001]" });
        game.play({ type: "resolve-effect", optionId: "event-1" });
        game.play({ type: "resolve-effect", optionId: "event-2" });
        return offers(game);
      };
      const bodies = [
        character("sweet", "OP17-114"),
        character("hongo", "OP17-029"),
      ];
      expect(options(bodies)).toEqual(
        expect.arrayContaining(["sweet", "hongo"]),
      );
      const withLinlin = options([character("linlin", "OP17-112"), ...bodies]);
      expect(withLinlin).toContain("hongo");
      expect(withLinlin).not.toContain("sweet");
    });
  });

  yourTurnOnly("OP17-114#1", "OP17-114");

  it("OP17-117#1: the opponent decides whether to trash 3; if not, Maser Saber's owner K.O.s", () => {
    const game = table("faq-op17-117-1")
      .withBoard("p1", [
        character("attacker", "ST31-002"),
        character("victim", "OP17-045"),
      ])
      .withHand("p1", copies(4, "FIX-001", "p1-hand"))
      .withLife("p2", [instance("saber", "OP17-117")])
      .build();
    attack(game, "attacker", "p2-leader");
    undefended(game);
    expect(game.state.phase).toBe("trigger");
    game.play({ type: "resolve-trigger", optionId: "activate" });
    expect(game.player).toBe("p1");
    expect(game.state.pendingEffect?.playerId).toBe("p1");
    expect(offers(game, "p2")).toEqual([]);
    game.play({ type: "resolve-effect", summary: "Do not trash" });
    expect(game.player).toBe("p2");
    expect(offers(game, "p2")).toContain("victim");
    game.play({ type: "resolve-effect", optionId: "victim" });
    settle(game);
    expect(ids(game.state.players.p1.board)).toEqual(["attacker"]);
    expect(game.state.players.p1.hand).toHaveLength(4);
  });
});

describe("FAQ OP-17 Rocks.D.Xebec and Loki", () => {
  it("OP17-118#1: with no Characters at all, Xebec in hand has no +2000 Counter", () => {
    const counter = (board: ReturnType<typeof character>[]) => {
      const game = table(`faq-op17-118-1-${board.length}`)
        .withBoard("p1", board)
        .withHand("p1", [instance("xebec", "OP17-118")])
        .build();
      return observe(game.state, "p1").self.hand.find(
        (card) => card.instanceId === "xebec",
      )?.currentCounter;
    };
    expect(counter([])).toBe(0);
    expect(counter([character("kyo", "OP17-045")])).toBe(2000);
  });

  it("OP17-118#2: Xebec's [On Play] may play just 1 {Rocks Pirates} card", () => {
    const game = table("faq-op17-118-2")
      .withHand("p1", [
        instance("xebec", "OP17-118"),
        instance("gloriosa", "OP17-046"),
        instance("barbell", "OP17-053"),
      ])
      .withDeckTop("p1", [instance("drawn", "FIX-002")])
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-118" });
    game.play({ type: "resolve-effect", optionId: "barbell" });
    expect(offers(game)).toContain("done");
    game.play({ type: "resolve-effect", optionId: "done" });
    expect(game.state.pendingEffect).toBeNull();
    expect(ids(game.state.players.p1.board).sort()).toEqual([
      "barbell",
      "xebec",
    ]);
    expect(ids(game.state.players.p1.hand).sort()).toEqual([
      "drawn",
      "gloriosa",
    ]);
  });

  it("OP17-119#1: Loki can K.O. a Character whose cost was reduced to 0", () => {
    const game = table("faq-op17-119-1")
      .withHand("p1", [
        instance("rage", "OP17-097"),
        instance("loki", "OP17-119"),
      ])
      .withBoard("p2", [
        character("zero", "OP17-010"),
        character("costly", "OP17-042"),
      ])
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "OP17-097" });
    settle(game);
    expect(costOf(game, "p2", "zero")).toBe(0);

    game.play({ type: "play-card", cardNumber: "OP17-119" });
    expect(offers(game)).toEqual(expect.arrayContaining(["zero", "costly"]));
    game.play({ type: "resolve-effect", optionId: "zero" });
    expect(offers(game)).toContain("costly");
    game.play({ type: "resolve-effect", optionId: "costly" });
    settle(game);
    expect(game.state.players.p2.board).toEqual([]);
  });

  it("OP17-119#2: Loki can K.O. 2 or more Characters within the total of 4", () => {
    const game = table("faq-op17-119-2")
      .withHand("p1", [instance("loki", "OP17-119")])
      .withBoard("p2", [
        character("a", "OP17-010"),
        character("b", "OP17-010"),
        character("c", "OP17-045"),
      ])
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-119" });
    for (const id of ["a", "b", "c"]) {
      game.play({ type: "resolve-effect", optionId: id });
    }
    settle(game);
    expect(game.state.players.p2.board).toEqual([]);
  });
});

describe("FAQ OP-17 rulings on OP-16 cards", () => {
  it("OP16-040#3: Gum-Gum Hammer Rifle's name check is met by a Leader with every name", () => {
    const game = table("faq-op16-040-3")
      .withLeader("p1", ALL_NAMES_LEADER)
      .withHand("p1", [instance("rifle", "OP16-040")])
      .withBoard("p2", [character("target", "ST31-002", { rested: true })])
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "OP16-040" });
    if (offers(game).includes("target")) {
      game.play({ type: "resolve-effect", optionId: "target" });
    }
    expect(
      game.state.players.p2.board[0]?.cannotRefreshUntilTurn,
    ).toBeDefined();
  });

  it("OP16-048#3: Buggy can give [Blocker] to a Leader with every name", () => {
    const game = table("faq-op16-048-3", "p2")
      .withLeader("p1", ALL_NAMES_LEADER)
      .withBoard("p1", [
        character("buggy", "OP16-048"),
        character("vista", "OP16-011", { rested: true }),
      ])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .build();
    attack(game, "attacker", "vista");
    expect(offers(game, "p1")).toContain("p1-leader");
    game.play({ type: "resolve-effect", optionId: "p1-leader" });
    expect(observe(game.state, "p1").self.leader.effectiveKeywords).toContain(
      "Blocker",
    );
  });
});
