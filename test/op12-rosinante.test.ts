import { describe, expect, it } from "vitest";
import { cardNames, hasCardName } from "@one-piece-sim/cards";
import { resolveDeck } from "@one-piece-sim/decks";
import {
  applyAction,
  createGame,
  currentPower,
  fieldDonCount,
  getLegalActions,
  observe,
  type BoardCard,
  type GameState,
} from "@one-piece-sim/engine-core";
import { covers, setTurnPlayer } from "./support/index.js";

const character = (
  instanceId: string,
  cardNumber: string,
  overrides: Partial<BoardCard> = {},
): BoardCard => ({
  instanceId,
  cardNumber,
  rested: false,
  playedTurn: 1,
  attachedDon: [],
  powerModifiers: [],
  ...overrides,
});

const inHand = (instanceId: string, cardNumber: string) => ({
  instanceId,
  cardNumber,
});

function actions(state: GameState) {
  return getLegalActions(state, state.activePlayer);
}

function submit(
  state: GameState,
  predicate: (action: ReturnType<typeof getLegalActions>[number]) => boolean,
  label = "no matching legal action",
): GameState {
  const action = actions(state).find(predicate);
  expect(
    action,
    `${label}: ${actions(state)
      .map((candidate) => candidate.summary)
      .join(" | ")}`,
  ).toBeDefined();
  return applyAction(state, { ...action!, revision: state.revision }).state;
}

function scenario(donCount = 8): GameState {
  const state = createGame({
    gameId: "op12-rosinante",
    p1: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
    p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
    seed: "op12-rosinante-seed",
  });
  state.players.p1.leaderCardNumber = "OP12-061";
  state.phase = "main";
  state.turn = 6;
  setTurnPlayer(state, "p1");
  for (const playerId of ["p1", "p2"] as const) {
    Object.assign(state.players[playerId], {
      hand: [],
      board: [],
      stage: null,
      activeDon: [],
      restedDon: [],
      leaderAttachedDon: [],
      leaderPowerModifiers: [],
      leaderRested: false,
    });
    state.players[playerId].life = state.players[playerId].deck.splice(0, 4);
  }
  state.players.p1.activeDon = Array.from(
    { length: donCount },
    (_, index) => `p1-don-${index}`,
  );
  return state;
}

describe("EB04-038 answers to three names", () => {
  covers("EB04-038", "static");
  it("reads the alias clause off the printed text", () => {
    expect(cardNames("EB04-038")).toEqual([
      "Rosinante & Law",
      "Trafalgar Law",
      "Donquixote Rosinante",
    ]);
  });

  it("leaves a card without the clause with only its printed name", () => {
    expect(cardNames("OP12-073")).toEqual(["Trafalgar Law"]);
    expect(hasCardName("OP12-108", "Trafalgar Law")).toBe(false);
  });

  covers("OP12-108", "[On Play]");
  it("is found by OP12-108's search for a [Trafalgar Law]", () => {
    const state = scenario();
    const player = state.players.p1;
    player.hand = [inHand("p1-rosi", "OP12-108")];
    player.deck = [
      inHand("p1-deck-0", "OP05-077"),
      inHand("p1-deck-1", "EB04-038"),
      inHand("p1-deck-2", "OP05-077"),
      inHand("p1-deck-3", "OP05-077"),
      inHand("p1-deck-4", "OP05-077"),
      ...player.deck,
    ];
    const played = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-rosi",
    );
    const added = submit(
      played,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "p1-deck-1",
      "EB04-038 was not offered to the [Trafalgar Law] search",
    );
    expect(added.players.p1.hand.map((card) => card.cardNumber)).toContain(
      "EB04-038",
    );
  });

  it("reveals only the added card to the opponent", () => {
    const state = scenario();
    const player = state.players.p1;
    player.hand = [inHand("p1-rosi", "OP12-108")];
    player.deck = [
      inHand("p1-deck-0", "OP05-077"),
      inHand("p1-deck-1", "EB04-038"),
      inHand("p1-deck-2", "OP05-077"),
      inHand("p1-deck-3", "OP05-077"),
      inHand("p1-deck-4", "OP05-077"),
      ...player.deck,
    ];

    const played = applyAction(state, {
      ...getLegalActions(state, "p1").find(
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "p1-rosi",
      )!,
      revision: state.revision,
    });
    const chosen = applyAction(played.state, {
      ...getLegalActions(played.state, "p1").find(
        (action) =>
          action.type === "resolve-effect" && action.optionId === "p1-deck-1",
      )!,
      revision: played.state.revision,
    });

    const looks = played.events.filter(
      (event) => event.type === "card-revealed",
    );
    expect(looks).toHaveLength(5);
    expect(looks.every((event) => event.visibleTo === "p1")).toBe(true);

    const reveal = chosen.events.find(
      (event) => event.type === "card-revealed",
    );
    expect(reveal).toMatchObject({
      playerId: "p1",
      cardNumber: "EB04-038",
      sourceCardNumber: "OP12-108",
    });
    expect(reveal).not.toHaveProperty("visibleTo");
    expect(
      observe(chosen.state, "p1").publicEvents.filter(
        (event) =>
          event.type === "card-revealed" && event.cardNumber === "EB04-038",
      ),
    ).toHaveLength(2);
    expect(
      observe(chosen.state, "p2").publicEvents.filter(
        (event) =>
          event.type === "card-revealed" && event.cardNumber === "EB04-038",
      ),
    ).toHaveLength(1);
  });
});

describe("the catch-up ramp reads both fields", () => {
  covers("EB04-038", "[On Play]");
  it("gates EB04-038's draw and ramp on the same catch-up clause", () => {
    const aheadState = scenario(8);
    aheadState.players.p2.activeDon = ["p2-don-0", "p2-don-1"];
    aheadState.players.p1.hand = [inHand("p1-eb04", "EB04-038")];
    const hand = aheadState.players.p1.hand.length;
    const donDeck = aheadState.players.p1.donDeck.length;
    const ahead = submit(
      aheadState,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-eb04",
    );
    expect(ahead.players.p1.hand.length).toBe(hand - 1);
    expect(ahead.players.p1.donDeck.length).toBe(donDeck);

    const levelState = scenario(8);
    levelState.players.p2.activeDon = Array.from(
      { length: 8 },
      (_, index) => `p2-don-${index}`,
    );
    levelState.players.p1.hand = [inHand("p1-eb04", "EB04-038")];
    const levelDeck = levelState.players.p1.donDeck.length;
    const catching = submit(
      levelState,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-eb04",
    );
    expect(catching.players.p1.hand.length).toBe(hand);
    expect(catching.players.p1.donDeck.length).toBe(levelDeck - 1);
  });
});

describe("OP12-073 buffs a disjunction once", () => {
  covers("OP12-073", "[On Play]");
  // Per Bandai OP12-073#1 (pinned in test/faq-op12.test.ts), the buff requires the same catch-up DON!! condition.
  const level = (state: GameState) => {
    state.players.p2.activeDon = state.players.p2.donDeck.splice(0);
  };

  it("raises [Donquixote Rosinante] and {Heart Pirates} alike", () => {
    const state = scenario(8);
    level(state);
    state.players.p1.hand = [inHand("p1-law", "OP12-073")];
    state.players.p1.board = [
      character("p1-p093", "ST10-010"),
      character("p1-eb04", "EB04-038"),
      character("p1-uso", "ST18-001"),
    ];
    const played = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-law",
    );
    expect(currentPower(played, "p1", "p1-p093")).toBe(6_000);
    expect(currentPower(played, "p1", "p1-eb04")).toBe(9_000);
    expect(currentPower(played, "p1", "p1-uso")).toBe(3_000);
  });

  it("buffs itself, because it is on the board when its own clause runs", () => {
    const state = scenario(8);
    level(state);
    state.players.p1.hand = [inHand("p1-law", "OP12-073")];
    const played = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-law",
    );
    const self = played.players.p1.board.find(
      (card) => card.cardNumber === "OP12-073",
    );
    expect(self).toBeDefined();
    expect(currentPower(played, "p1", self!.instanceId)).toBe(9_000);
  });
});

describe("the Leader's cost reduction", () => {
  const withLeaderAndTarget = (): GameState => {
    const state = scenario(8);
    state.players.p1.hand = [inHand("p1-eb04", "EB04-038")];
    return state;
  };

  covers("OP12-061", "[Activate: Main]");
  it("discounts the next [Trafalgar Law] of cost 4 or more by 2", () => {
    const state = withLeaderAndTarget();
    const donDeck = state.players.p1.donDeck.length;
    const activated = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.optionId === "mechanic-main:p1-leader",
    );
    expect(activated.players.p1.donDeck.length).toBe(donDeck + 1);
    expect(fieldDonCount(activated, "p1")).toBe(7);
    const play = actions(activated).find(
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-eb04",
    );
    expect(play?.summary).toContain("cost 4 DON!!");
    const played = applyAction(activated, {
      ...play!,
      revision: activated.revision,
    }).state;
    expect(played.players.p1.activeDon.length).toBe(3);
  });

  it("is spent by the first qualifying play and not the second", () => {
    const state = withLeaderAndTarget();
    state.players.p1.hand.push(inHand("p1-eb04-b", "EB04-038"));
    const activated = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.optionId === "mechanic-main:p1-leader",
    );
    const first = submit(
      activated,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-eb04",
    );
    expect(first.players.p1.playDiscount).toBeUndefined();
    const second = actions(first).find(
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-eb04-b",
    );
    expect(second).toBeUndefined();
  });

  it("is not offered without a qualifying [Trafalgar Law] in hand", () => {
    const state = scenario(8);
    state.players.p1.hand = [inHand("p1-law", "OP09-069")];
    expect(
      actions(state).some(
        (action) =>
          action.type === "activate-main" &&
          action.optionId === "mechanic-main:p1-leader",
      ),
    ).toBe(false);
  });

  // Count offers rather than only checking none remain after use, so a duplicate generator with a separate once-per-turn key is caught.
  it("is offered once, and is once per turn", () => {
    const state = withLeaderAndTarget();
    const offers = (position: GameState) =>
      actions(position).filter(
        (action) =>
          action.type === "activate-main" &&
          action.sourceInstanceId === "p1-leader",
      );
    expect(offers(state)).toHaveLength(1);
    const activated = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.optionId === "mechanic-main:p1-leader",
    );
    expect(offers(activated)).toHaveLength(0);
  });
});

describe("the Leader's K.O. protection", () => {
  covers("OP12-061", "static");
  it("offers a Life card instead when a [Trafalgar Law] loses a battle", () => {
    const state = scenario(4);
    state.turn = 7;
    setTurnPlayer(state, "p2");
    state.players.p2.leaderAttachedDon = ["p2-don-0", "p2-don-1"];
    state.players.p1.board = [
      character("p1-p093", "ST10-010", { rested: true }),
    ];
    const declared = submit(
      state,
      (action) =>
        action.type === "attack" &&
        action.targetInstanceId === "p1-p093" &&
        action.attackerInstanceId === "p2-leader",
    );
    let resolved = declared;
    while (
      resolved.pendingEffect?.kind !== "battle-ko-replacement" &&
      resolved.phase !== "main"
    ) {
      resolved = submit(resolved, (action) => action.type === "pass");
    }
    expect(resolved.pendingEffect?.kind).toBe("battle-ko-replacement");
    expect(resolved.activePlayer).toBe("p1");
    const life = resolved.players.p1.life.length;
    const saved = submit(
      resolved,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "apply",
    );
    expect(saved.players.p1.life.length).toBe(life - 1);
    expect(saved.players.p1.hand.length).toBe(1);
    expect(
      saved.players.p1.board.some((card) => card.instanceId === "p1-p093"),
    ).toBe(true);
    expect(saved.players.p1.trash).toHaveLength(0);
  });

  it("K.O.s the Character when the protection is declined", () => {
    const state = scenario(4);
    state.turn = 7;
    setTurnPlayer(state, "p2");
    state.players.p2.leaderAttachedDon = ["p2-don-0", "p2-don-1"];
    state.players.p1.board = [
      character("p1-p093", "ST10-010", { rested: true }),
    ];
    let resolved = submit(
      state,
      (action) =>
        action.type === "attack" &&
        action.targetInstanceId === "p1-p093" &&
        action.attackerInstanceId === "p2-leader",
    );
    while (
      resolved.pendingEffect?.kind !== "battle-ko-replacement" &&
      resolved.phase !== "main"
    ) {
      resolved = submit(resolved, (action) => action.type === "pass");
    }
    const lost = submit(
      resolved,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "skip",
    );
    expect(
      lost.players.p1.board.some((card) => card.instanceId === "p1-p093"),
    ).toBe(false);
    expect(lost.players.p1.trash.map((card) => card.cardNumber)).toContain(
      "ST10-010",
    );
    expect(lost.oncePerTurn).not.toContain(
      `${lost.turn}:p1:OP12-061:replacement`,
    );
  });

  it("is not offered for a Character that is not a [Trafalgar Law]", () => {
    const state = scenario(4);
    state.turn = 7;
    setTurnPlayer(state, "p2");
    state.players.p1.board = [
      character("p1-uso", "ST18-001", { rested: true }),
    ];
    let resolved = submit(
      state,
      (action) =>
        action.type === "attack" &&
        action.targetInstanceId === "p1-uso" &&
        action.attackerInstanceId === "p2-leader",
    );
    while (resolved.phase !== "main" && resolved.pendingEffect === null) {
      resolved = submit(resolved, (action) => action.type === "pass");
    }
    expect(resolved.pendingEffect?.kind).not.toBe("battle-ko-replacement");
    expect(
      resolved.players.p1.board.some((card) => card.instanceId === "p1-uso"),
    ).toBe(false);
  });

  it("is not offered at zero Life, because the replacement cannot be paid", () => {
    const state = scenario(4);
    state.turn = 7;
    setTurnPlayer(state, "p2");
    state.players.p1.life = [];
    state.players.p2.leaderAttachedDon = ["p2-don-0", "p2-don-1"];
    state.players.p1.board = [
      character("p1-p093", "ST10-010", { rested: true }),
    ];
    let resolved = submit(
      state,
      (action) =>
        action.type === "attack" &&
        action.targetInstanceId === "p1-p093" &&
        action.attackerInstanceId === "p2-leader",
    );
    while (resolved.phase !== "main" && resolved.pendingEffect === null) {
      resolved = submit(resolved, (action) => action.type === "pass");
    }
    expect(resolved.pendingEffect?.kind).not.toBe("battle-ko-replacement");
  });
});

describe("ST10-010 trashes two cards its controller picks face-down", () => {
  const scene = (opponentHand: number): GameState => {
    const state = scenario(8);
    state.players.p1.hand = [inHand("p1-law", "ST10-010")];
    state.players.p2.hand = Array.from({ length: opponentHand }, (_, index) =>
      inHand(`p2-hand-${index}`, "ST31-001"),
    );
    return state;
  };

  covers("ST10-010", "[On Play]");
  it("has its controller pick two cards face-down and takes them", () => {
    const state = scene(7);
    const donDeck = state.players.p1.donDeck.length;
    const played = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-law",
    );
    const paid = submit(
      played,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "apply",
    );
    expect(paid.players.p1.donDeck.length).toBe(donDeck + 1);
    expect(paid.activePlayer).toBe("p1");
    expect(paid.pendingEffect?.kind).toBe("return-don");
    const placed = submit(
      paid,
      (action) =>
        action.type === "resolve-effect" &&
        action.optionId === "return-don:rested",
    );
    // Law's controller picks, by position only (Bandai's ST10-010#1).
    expect(placed.activePlayer).toBe("p1");
    const first = submit(
      placed,
      (action) =>
        action.type === "resolve-effect" &&
        action.optionId.startsWith("face-down:"),
    );
    expect(first.activePlayer).toBe("p1");
    const second = submit(
      first,
      (action) =>
        action.type === "resolve-effect" &&
        action.optionId.startsWith("face-down:"),
    );
    expect(second.players.p2.hand).toHaveLength(5);
    expect(second.players.p2.trash).toHaveLength(2);
    expect(second.activePlayer).toBe("p1");
    expect(second.phase).toBe("main");
  });

  it("does not offer the DON!! cost against a hand under seven", () => {
    const state = scene(6);
    const played = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "p1-law",
    );
    expect(played.pendingEffect).toBeNull();
    expect(played.activePlayer).toBe("p1");
  });
});

describe("OP12-115 I Love You!! as a Counter Event", () => {
  const underAttack = (life: number): GameState => {
    const state = scenario(4);
    state.turn = 7;
    setTurnPlayer(state, "p2");
    state.players.p1.life = state.players.p1.life.slice(0, life);
    state.players.p1.hand = [inHand("p1-love", "OP12-115")];
    state.players.p1.activeDon = ["p1-don-0", "p1-don-1"];
    state.players.p1.trash = [inHand("p1-trash-law", "ST10-010")];
    state.players.p2.leaderAttachedDon = ["p2-don-0"];
    return submit(
      state,
      (action) =>
        action.type === "attack" &&
        action.targetInstanceId === "p1-leader" &&
        action.attackerInstanceId === "p2-leader",
    );
  };

  covers("OP12-115", "[Counter]");
  it("adds its power and recovers a [Trafalgar Law] at 2 or less Life", () => {
    let state = underAttack(2);
    while (state.phase !== "counter") {
      state = submit(state, (action) => action.type === "pass");
    }
    const countered = submit(
      state,
      (action) =>
        action.type === "activate-counter-event" &&
        action.eventInstanceId === "p1-love",
    );
    expect(countered.activeAttack?.counterPower).toBe(2_000);
    const recovered = submit(
      countered,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "p1-trash-law",
      "the trash [Trafalgar Law] was not offered",
    );
    expect(recovered.players.p1.hand.map((card) => card.cardNumber)).toContain(
      "ST10-010",
    );
    expect(recovered.phase).toBe("counter");
    expect(recovered.activePlayer).toBe("p1");
  });

  it("adds only its power above 2 Life", () => {
    let state = underAttack(4);
    while (state.phase !== "counter") {
      state = submit(state, (action) => action.type === "pass");
    }
    const countered = submit(
      state,
      (action) =>
        action.type === "activate-counter-event" &&
        action.eventInstanceId === "p1-love",
    );
    expect(countered.activeAttack?.counterPower).toBe(2_000);
    expect(countered.pendingEffect).toBeNull();
    expect(countered.players.p1.trash.map((card) => card.cardNumber)).toContain(
      "OP12-115",
    );
  });
});
