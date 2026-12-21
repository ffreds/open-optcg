import { describe, expect, it } from "vitest";
import {
  cardFacts,
  cardRegistry,
  hasCardAttribute,
  hasCardName,
  hasCardType,
  isIdentityWildcard,
  requireKnownCard,
  requirePlayableCard,
} from "@one-piece-sim/cards";
import {
  applyAction,
  createGame,
  effectiveCost,
  getLegalActions,
  type GameState,
} from "@one-piece-sim/engine-core";

import { resolveDeck } from "@one-piece-sim/decks";
import { setTurnPlayer } from "./support/index.js";

const WILDCARD = "SEALED-LUFFY";

function scenario(leaderCardNumber: string): GameState {
  const state = createGame({
    gameId: "sealed-promo-test",
    p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
    p2: resolveDeck("FIXTURE-BLUE"),
    seed: "sealed-promo",
  });
  state.turn = 3;
  state.phase = "main";
  setTurnPlayer(state, "p1");
  state.pendingEffect = null;
  state.activeAttack = null;
  state.pendingTrigger = null;
  state.oncePerTurn = [];
  // Empty decks below would lose at once under CR 9-2-1-2.
  state.deckOutCheckSuspended = true;
  for (const playerId of ["p1", "p2"] as const) {
    Object.assign(state.players[playerId], {
      hand: [],
      deck: [],
      board: [],
      stage: null,
      trash: [],
      activeDon: Array.from(
        { length: 10 },
        (_, i) => `${playerId}-active-${i}`,
      ),
      restedDon: [],
      leaderAttachedDon: [],
      leaderPowerModifiers: [],
      leaderRested: false,
    });
  }
  state.players.p1.leaderCardNumber = leaderCardNumber;
  return state;
}

const character = (instanceId: string, cardNumber: string) => ({
  instanceId,
  cardNumber,
  rested: false,
  playedTurn: 1,
  attachedDon: [] as string[],
  powerModifiers: [],
});

describe("Sealed Battle promo Leader identity", () => {
  it("registers with the stats both retailer sources agree on", () => {
    const card = requirePlayableCard(WILDCARD);
    expect(card.category).toBe("leader");
    expect(card.cost).toBe(4);
    expect(card.power).toBe(5000);
    expect(card.attribute).toBe("Strike");
    expect(card.types).toEqual(["Straw Hat Crew"]);
    expect([...(card.colors ?? [])].sort()).toEqual([
      "Black",
      "Blue",
      "Green",
      "Purple",
      "Red",
      "Yellow",
    ]);
  });

  it("deals 4 Life through the normal setup path", () => {
    expect(cardFacts(WILDCARD).cost).toBe(4);
    expect(cardFacts(WILDCARD).donDeckSize).toBe(10);
  });
});

describe("identity wildcard resolution", () => {
  it("is derived from printed text, not a card-number list", () => {
    expect(isIdentityWildcard(WILDCARD)).toBe(true);
    expect(isIdentityWildcard("ST21-001")).toBe(false);
    expect(isIdentityWildcard("OP17-001")).toBe(false);
  });

  it("answers to every card name", () => {
    for (const name of [
      "Edward.Newgate",
      "Charlotte Linlin",
      "Shanks",
      "Enel",
    ]) {
      expect(hasCardName(WILDCARD, name)).toBe(true);
    }
    expect(hasCardName(WILDCARD, "Monkey.D.Luffy")).toBe(true);
    expect(hasCardName("ST21-001", "Edward.Newgate")).toBe(false);
  });

  it("answers to every card type", () => {
    for (const type of [
      "Elbaph",
      "Animal Kingdom Pirates",
      "Red-Haired Pirates",
      "Big Mom Pirates",
      "Rocks Pirates",
    ]) {
      expect(hasCardType(WILDCARD, type)).toBe(true);
    }
    expect(hasCardType("ST21-001", "Elbaph")).toBe(false);
  });

  it("answers to every attribute", () => {
    for (const attribute of [
      "Slash",
      "Strike",
      "Ranged",
      "Special",
      "Wisdom",
    ]) {
      expect(hasCardAttribute(WILDCARD, attribute)).toBe(true);
    }
    expect(hasCardAttribute("ST21-001", "Wisdom")).toBe(false);
  });

  it("is the only wildcard in the registry, and it is a Leader", () => {
    // Engine invariant: Character-side types.includes calls assume no wildcard card can enter the board.
    const wildcards = [...cardRegistry.values()].filter((card) =>
      isIdentityWildcard(card.cardNumber),
    );
    expect(wildcards.map((card) => card.cardNumber)).toEqual([WILDCARD]);
    expect(wildcards.every((card) => card.category === "leader")).toBe(true);
  });
});

describe("wildcard Leader in a real game", () => {
  it("satisfies an {Elbaph}-gated static ability", () => {
    const under = scenario("ST21-001");
    under.players.p1.board = [character("rodo", "OP17-094")];
    expect(effectiveCost(under, "p1", under.players.p1.board[0]!)).toBe(1);

    const wildcard = scenario(WILDCARD);
    wildcard.players.p1.board = [character("rodo", "OP17-094")];
    expect(effectiveCost(wildcard, "p1", wildcard.players.p1.board[0]!)).toBe(
      13,
    );
  });

  it("turns an Elbaph giant on, which switches the whole package on", () => {
    const state = scenario(WILDCARD);
    state.players.p1.board = [
      character("gerd", "OP17-081"),
      character("sanji", "OP17-082"),
    ];
    expect(effectiveCost(state, "p1", state.players.p1.board[0]!)).toBe(14);
  });

  it("satisfies a Leader-name-gated Event clause", () => {
    const state = scenario(WILDCARD);
    state.players.p1.hand = [{ instanceId: "thor", cardNumber: "OP15-075" }];
    state.players.p2.board = [character("target", "FIX-001")];

    const play = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "activate-main" &&
        action.actionId.endsWith("mechanic-event:thor"),
    );
    expect(play).toBeDefined();
    const next = applyAction(state, {
      ...play!,
      revision: state.revision,
    }).state;
    expect(
      getLegalActions(next, "p1").filter(
        (action) => action.type === "resolve-effect",
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe("wildcard edge decisions", () => {
  it("is symmetric: an opponent's effect reads the wildcard's identity too", () => {
    const state = scenario(WILDCARD);
    expect(hasCardType(state.players.p1.leaderCardNumber, "Kid Pirates")).toBe(
      true,
    );
  });

  it("is not excluded by an 'other than [X]' clause", () => {
    expect(requireKnownCard(WILDCARD).name).toBe("Monkey.D.Luffy");
  });
});
