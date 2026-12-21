import { describe, expect, it } from "vitest";
import { hasPrintedText } from "./support/printed-text.js";
import { cardFacts } from "@one-piece-sim/cards";
import { type PublicEvent } from "@one-piece-sim/protocol";
import {
  loadDeck,
  requireSupportedDeck,
  resolveDeck,
} from "@one-piece-sim/decks";
import {
  applyAction,
  createGame,
  currentPower,
  effectiveCost,
  fieldDonCount,
  getLegalActions,
  hasKeyword,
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

function submit(
  state: GameState,
  predicate: (action: ReturnType<typeof getLegalActions>[number]) => boolean,
): GameState {
  const action = getLegalActions(state, state.activePlayer).find(predicate);
  expect(action, "no matching legal action").toBeDefined();
  return applyAction(state, { ...action!, revision: state.revision }).state;
}

function placeReturnedDon(state: GameState): GameState {
  let next = state;
  while (next.pendingEffect?.kind === "return-don") {
    next = submit(
      next,
      (action) =>
        action.type === "resolve-effect" && action.option.kind === "don-return",
    );
  }
  return next;
}

function scenario(): GameState {
  const state = createGame({
    gameId: "op16-enel",
    p1: resolveDeck("(Purple) Enel - Official Feature Deck"),
    p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
    seed: "op16-enel-seed",
  });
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
  }
  state.players.p1.life = state.players.p1.deck.splice(0, 4);
  state.players.p2.life = state.players.p2.deck.splice(0, 4);
  return state;
}

describe("OP-16 Purple Enel deck", () => {
  it("loads the published 50-card list", () => {
    const manifest = requireSupportedDeck(
      "(Purple) Enel - Official Feature Deck",
    );
    expect(manifest.leader).toBe("OP15-058");
    expect(loadDeck(manifest.id)).toHaveLength(50);
  });
});

describe("the Leader rewrites the DON!! deck size", () => {
  covers("OP15-058", "static");
  it("reads the size off the Leader's printed text", () => {
    expect(cardFacts("OP15-058").donDeckSize).toBe(6);
    expect(cardFacts("ST21-001").donDeckSize).toBe(10);
  });

  it("deals Enel six DON!! and everyone else ten", () => {
    const enel = createGame({
      gameId: "don-size",
      p1: resolveDeck("(Purple) Enel - Official Feature Deck"),
      p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      seed: "don-size",
    });
    const total = (state: GameState, playerId: "p1" | "p2") =>
      state.players[playerId].donDeck.length +
      state.players[playerId].activeDon.length;
    expect(total(enel, "p1")).toBe(6);
    expect(total(enel, "p2")).toBe(10);
  });
});

describe("DON!! −N as a cost", () => {
  it("declines the effect rather than giving it away at zero DON!!", () => {
    const state = scenario();
    state.players.p1.activeDon = ["d1"];
    state.players.p1.hand = [{ instanceId: "ohm", cardNumber: "OP15-061" }];
    state.players.p1.donDeck = [];

    const played = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "ohm",
    );

    expect(fieldDonCount(played, "p1")).toBe(1);
    const offered = getLegalActions(played, "p1").filter(
      (action) => action.type === "resolve-effect",
    );
    expect(offered.length).toBeGreaterThan(0);
    const declined = submit(
      played,
      (action) =>
        action.type === "resolve-effect" && action.option.kind !== "confirm",
    );
    expect(fieldDonCount(declined, "p1")).toBe(1);
    expect(declined.players.p1.hand).toHaveLength(0);
  });

  it("returns the DON!! to the DON!! deck when the cost is paid", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2", "d3"];
    state.players.p1.hand = [{ instanceId: "ohm", cardNumber: "OP15-061" }];
    const donDeckBefore = state.players.p1.donDeck.length;

    state = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "ohm",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.optionId !== "skip",
    );

    expect(state.players.p1.donDeck).toHaveLength(donDeckBefore + 1);
    expect(state.players.p1.hand).toHaveLength(1);
  });
});

describe("the DON!! ceiling gates five cards", () => {
  covers("OP15-067", "static");
  it("gives Shura [Rush] only at 6 or less DON!! on the field", () => {
    const state = scenario();
    state.players.p1.board = [
      character("shura", "OP15-067", { playedTurn: state.turn }),
    ];
    state.players.p1.activeDon = Array.from(
      { length: 6 },
      (_, index) => `d${index}`,
    );

    const underCeiling = getLegalActions(state, "p1").filter(
      (action) =>
        action.type === "attack" && action.attackerInstanceId === "shura",
    );
    expect(underCeiling.length).toBeGreaterThan(0);

    state.players.p1.activeDon.push("d6", "d7");
    expect(
      getLegalActions(state, "p1").filter(
        (action) =>
          action.type === "attack" && action.attackerInstanceId === "shura",
      ),
    ).toHaveLength(0);
  });

  covers("OP15-118", "static");
  it("makes the 6-cost Enel 10000 power under the ceiling", () => {
    const state = scenario();
    state.players.p1.board = [character("enel", "OP15-118")];
    state.players.p1.activeDon = ["d1", "d2"];
    expect(currentPower(state, "p1", "enel")).toBe(10_000);
    state.players.p1.activeDon.push("d3", "d4", "d5", "d6", "d7");
    expect(currentPower(state, "p1", "enel")).toBe(8_000);
  });
});

describe("removal immunity", () => {
  it("hides the 6-cost Enel from an opponent's K.O. effect", () => {
    let state = scenario();
    setTurnPlayer(state, "p2");
    state.players.p2.activeDon = ["d1", "d2", "d3", "d4", "d5", "d6"];
    state.players.p1.activeDon = ["e1"];
    state.players.p1.board = [
      character("enel", "OP15-118"),
      character("ohm", "OP15-061"),
    ];
    state.players.p2.board = [character("ryuma", "OP15-036")];
    state.players.p1.board[1]!.rested = true;

    state = submit(
      state,
      (action) =>
        action.type === "attack" && action.attackerInstanceId === "ryuma",
    );

    const koOptions = getLegalActions(state, state.activePlayer).filter(
      (action) => action.type === "resolve-effect",
    );
    expect(koOptions.some((action) => action.optionId === "ohm")).toBe(true);
    expect(koOptions.some((action) => action.optionId === "enel")).toBe(false);
  });
});

describe("Events carry the card that sources them", () => {
  it("names the Event on its activate-main action", () => {
    const state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "thor", cardNumber: "OP15-075" }];

    const activation = getLegalActions(state, "p1").find(
      (action) => action.type === "activate-main",
    );

    expect(activation).toBeDefined();
    if (activation?.type !== "activate-main") throw new Error("wrong type");
    expect(activation.sourceCardNumber).toBe("OP15-075");
    expect(activation.sourceInstanceId).toBe("thor");
    if (!hasPrintedText()) {
      expect(activation.summary).toBe("Activate El Thor [OP15-075]");
    } else
      expect(activation.summary).toBe(
        "Activate El Thor [OP15-075]: DON!! −1: If your Leader is [Enel], up " +
          "to 1 of your Leader or Character cards gains +1000 power during " +
          "this turn. Then, K.O. up to 1 of your opponent's Characters with " +
          "3000 power or less.",
      );
  });

  it("states the cost and the effect of a board activation", () => {
    const state = scenario();
    state.players.p1.board = [character("enel", "OP15-060")];
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "pitch", cardNumber: "OP15-075" }];

    const activation = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-060",
    );

    expect(activation).toBeDefined();
    if (activation?.type !== "activate-main") throw new Error("wrong type");
    if (!hasPrintedText()) {
      expect(activation.summary).toBe("Activate Enel [OP15-060]");
    } else
      expect(activation.summary).toBe(
        "Activate Enel [OP15-060]: DON!! −1: This Character gains [Blocker] " +
          "until the end of your opponent's next End Phase. Then, trash 1 card " +
          "from your hand.",
      );
  });

  it("pays the Event's DON!! −N and K.O.s a small Character", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "thor", cardNumber: "OP15-075" }];
    state.players.p1.board = [character("ohm", "OP15-061")];
    state.players.p2.board = [character("nami", "OP01-016")];
    const donDeckBefore = state.players.p1.donDeck.length;

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-075",
    );
    expect(state.players.p1.donDeck).toHaveLength(donDeckBefore + 1);
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.option.kind === "confirm",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "card" &&
        action.option.card.instanceId === "nami",
    );

    expect(state.players.p2.board).toHaveLength(0);
  });

  covers("OP15-075", "[Main]");
  it("offers the Leader for El Thor's Main power boost", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "thor", cardNumber: "OP15-075" }];
    const before = currentPower(state, "p1", "p1-leader");

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-075",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "card" &&
        action.option.card.instanceId === "p1-leader",
    );

    expect(currentPower(state, "p1", "p1-leader")).toBe(before + 1_000);
  });

  it("reads a target's power without the DON!! it was given last turn", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "thor", cardNumber: "OP15-075" }];
    state.players.p1.board = [character("ohm", "OP15-061")];
    state.players.p2.board = [
      character("sanji", "OP10-005", { attachedDon: ["od1", "od2"] }),
    ];

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-075",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.option.kind === "confirm",
    );

    const koOptions = getLegalActions(state, "p1").filter(
      (action) => action.type === "resolve-effect",
    );
    const sanji = koOptions.find(
      (action) =>
        action.option.kind === "card" &&
        action.option.card.instanceId === "sanji",
    );
    expect(sanji, "Sanji was not offered as a K.O. target").toBeDefined();
    if (sanji?.option.kind !== "card") throw new Error("wrong option shape");
    expect(sanji.option.currentPower).toBe(3_000);

    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "card" &&
        action.option.card.instanceId === "sanji",
    );
    expect(state.players.p2.board).toHaveLength(0);
    expect(state.players.p2.restedDon).toContain("od1");
  });

  covers("OP15-077", "[Main]");
  it("reports the Character Lightning Dragon holds down", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "dragon", cardNumber: "OP15-077" }];
    state.players.p2.board = [character("nami", "OP01-016", { rested: true })];

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-077",
    );
    const choice = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "card" &&
        action.option.card.instanceId === "nami",
    );
    expect(choice, "the rested Character was not offered").toBeDefined();
    const applied = applyAction(state, {
      ...choice!,
      revision: state.revision,
    });

    const prevented = applied.events.find(
      (event) => event.type === "refresh-prevented",
    );
    expect(prevented).toEqual({
      type: "refresh-prevented",
      playerId: "p2",
      targetInstanceId: "nami",
      targetCardNumber: "OP01-016",
      expiresAtTurn: state.turn + 1,
      sourceCardNumber: "OP15-077",
    });

    const held = observe(applied.state, "p2").self.board.find(
      (card) => card.instanceId === "nami",
    );
    expect(held?.cannotRefreshUntilTurn).toBe(state.turn + 1);
  });

  it("still counts DON!! given this turn when the controller is targeting", () => {
    const state = scenario();
    setTurnPlayer(state, "p2");
    state.players.p2.board = [
      character("sanji", "OP10-005", { attachedDon: ["od1", "od2"] }),
    ];

    expect(currentPower(state, "p2", "sanji")).toBe(8_000);
  });
});

describe("the Enel Leader ability", () => {
  const rampLegalOn = (turn: number, seat: "p1" | "p2") => {
    const state = scenario();
    state.turn = turn;
    state.activePlayer = seat;
    state.players[seat].leaderCardNumber = "OP15-058";
    state.players[seat].board = [character("ohm", "OP15-061")];
    state.players[seat].donDeck = ["a", "b", "c", "d", "e"];
    return getLegalActions(state, seat).some(
      (action) =>
        action.type === "activate-main" &&
        action.optionId.startsWith("enel-leader:"),
    );
  };

  it("waits for the controller's own second turn, from either seat", () => {
    // state.turn counts player-turns (1-2 are each player's first turn; 3-4 are their second)
    expect(rampLegalOn(1, "p1")).toBe(false);
    expect(rampLegalOn(2, "p2")).toBe(false);
    expect(rampLegalOn(3, "p1")).toBe(true);
    expect(rampLegalOn(4, "p2")).toBe(true);
  });

  it("prices the gift on the action, and only where a recipient is named", () => {
    const state = scenario();
    state.turn = 5;
    setTurnPlayer(state, "p1");
    state.players.p1.leaderCardNumber = "OP15-058";
    state.players.p1.donDeck = ["a", "b", "c", "d", "e"];
    state.players.p1.board = [
      { ...character("ohm", "OP15-061"), playedTurn: 3 },
    ];

    const targeted = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "activate-main" &&
        action.optionId.startsWith("enel-leader:"),
    );
    expect(targeted).toMatchObject({
      donGift: { count: 4, from: "rested" },
      targetInstanceId: "ohm",
    });

    state.players.p1.board = [];
    const boardless = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "activate-main" && action.optionId === "enel-leader",
    );
    expect(boardless).toBeDefined();
    expect(boardless).not.toHaveProperty("donGift");
  });

  it("reports the DON!! it pulls, with or without a body to give them to", () => {
    const activate = (board: ReturnType<typeof character>[]): PublicEvent[] => {
      const state = scenario();
      state.turn = 5;
      setTurnPlayer(state, "p1");
      state.players.p1.leaderCardNumber = "OP15-058";
      state.players.p1.donDeck = ["a", "b", "c", "d", "e"];
      state.players.p1.board = board.map((card) => ({
        ...card,
        playedTurn: 3,
      }));
      const action = getLegalActions(state, "p1").find(
        (candidate) =>
          candidate.type === "activate-main" &&
          candidate.optionId.startsWith("enel-leader"),
      );
      return applyAction(state, { ...action!, revision: state.revision })
        .events;
    };

    expect(activate([character("ohm", "OP15-061")])).toEqual([
      {
        type: "ability-activated",
        playerId: "p1",
        sourceCardNumber: "OP15-058",
        sourceInstanceId: "p1-leader",
      },
      {
        type: "don-added",
        playerId: "p1",
        count: 1,
        rested: false,
        sourceCardNumber: "OP15-058",
      },
      {
        type: "don-added",
        playerId: "p1",
        count: 4,
        rested: true,
        sourceCardNumber: "OP15-058",
      },
      {
        type: "don-attached",
        playerId: "p1",
        targetInstanceId: "ohm",
        count: 4,
        sourceCardNumber: "OP15-058",
      },
    ]);

    expect(activate([]).map((event) => event.type)).toEqual([
      "ability-activated",
      "don-added",
      "don-added",
    ]);
  });

  it("identifies which gift targets can still attack this turn", () => {
    const state = scenario();
    state.turn = 5;
    setTurnPlayer(state, "p1");
    state.players.p1.leaderCardNumber = "OP15-058";
    state.players.p1.donDeck = ["a", "b", "c", "d", "e"];
    state.players.p1.board = [
      { ...character("ready", "OP15-061"), playedTurn: 3 },
      { ...character("new", "OP15-118"), playedTurn: 5 },
      { ...character("spent", "OP15-066"), playedTurn: 3, rested: true },
    ];

    const summaries = getLegalActions(state, "p1")
      .filter(
        (action) =>
          action.type === "activate-main" &&
          action.optionId.startsWith("enel-leader:"),
      )
      .map((action) => action.summary);

    expect(summaries).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Ohm.*can still attack this turn/),
        expect.stringMatching(/Enel.*cannot attack this turn/),
        expect.stringMatching(/Satori.*cannot attack this turn/),
      ]),
    );
    expect(
      summaries.every((summary) =>
        summary.includes("returns at your next Refresh"),
      ),
    ).toBe(true);
  });

  it("activates on an empty DON!! deck to give rested DON!! away", () => {
    // CR 8-4-4-1: "up to" allows choosing 0 on an empty DON!! deck; newly played Characters are legal recipients
    let state = scenario();
    state.players.p1.board = [character("enel", "OP15-118")];
    state.players.p1.donDeck = [];
    state.players.p1.activeDon = [];
    state.players.p1.restedDon = ["a", "b", "c", "d", "e", "f"];

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.optionId.startsWith("enel-leader:"),
    );

    expect(
      state.players.p1.board.find((card) => card.instanceId === "enel")
        ?.attachedDon,
    ).toHaveLength(4);
    expect(state.players.p1.restedDon).toHaveLength(2);
    expect(currentPower(state, "p1", "enel")).toBe(14_000);
  });

  it("stays off the list when it could neither add nor give", () => {
    const state = scenario();
    state.players.p1.board = [character("ohm", "OP15-061")];
    state.players.p1.donDeck = [];
    state.players.p1.restedDon = [];

    expect(
      getLegalActions(state, "p1").filter(
        (action) =>
          action.type === "activate-main" &&
          action.optionId.startsWith("enel-leader:"),
      ),
    ).toHaveLength(0);
  });

  covers("OP15-058", "[Activate: Main]");
  it("pulls DON!! out of the deck and gives four to a Character", () => {
    let state = scenario();
    state.players.p1.board = [character("ohm", "OP15-061")];
    state.players.p1.donDeck = ["a", "b", "c", "d", "e"];
    state.players.p1.activeDon = [];

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.optionId.startsWith("enel-leader:"),
    );

    expect(state.players.p1.activeDon).toHaveLength(1);
    expect(
      state.players.p1.board.find((card) => card.instanceId === "ohm")
        ?.attachedDon,
    ).toHaveLength(4);
    expect(state.players.p1.donDeck).toHaveLength(0);
  });

  it("still ramps with an empty board, where there is nobody to give to", () => {
    // CR 8-4-4-1: "up to" allows giving 0 on an empty board so the preceding add-DON!! clauses still resolve
    let state = scenario();
    state.players.p1.board = [];
    state.players.p1.donDeck = ["a", "b", "c", "d", "e"];
    state.players.p1.activeDon = [];
    state.players.p1.restedDon = [];

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" && action.optionId === "enel-leader",
    );

    expect(state.players.p1.activeDon).toHaveLength(1);
    expect(state.players.p1.restedDon).toHaveLength(4);
    expect(state.players.p1.donDeck).toHaveLength(0);
  });

  it("offers nothing on an empty board once the DON!! deck is spent", () => {
    const state = scenario();
    state.players.p1.board = [];
    state.players.p1.donDeck = [];
    state.players.p1.restedDon = ["a", "b"];

    expect(
      getLegalActions(state, "p1").filter(
        (action) =>
          action.type === "activate-main" &&
          action.optionId.startsWith("enel-leader"),
      ),
    ).toHaveLength(0);
  });

  it("is once per turn", () => {
    let state = scenario();
    state.players.p1.board = [character("ohm", "OP15-061")];
    state.players.p1.donDeck = ["a", "b", "c", "d", "e"];

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.optionId.startsWith("enel-leader:"),
    );

    expect(
      getLegalActions(state, "p1").filter(
        (action) =>
          action.type === "activate-main" &&
          action.optionId.startsWith("enel-leader:"),
      ),
    ).toHaveLength(0);
  });
});

describe("full-game smoke", () => {
  it("completes against every deck it will be trialled against", async () => {
    const { GameService } = await import("@one-piece-sim/engine-core");
    const { createRulesAgent } =
      await import("../packages/cli/src/agent-factory.js");
    for (const opponent of [
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Purple) Charlotte Katakuri - Starter Deck 34",
      "(Blue/Yellow) Nami - Official Feature Deck",
    ]) {
      for (const [p1, p2] of [
        ["(Purple) Enel - Official Feature Deck", opponent],
        [opponent, "(Purple) Enel - Official Feature Deck"],
      ] as const) {
        const service = new GameService();
        let observation = service.create({
          p1: resolveDeck(p1),
          p2: resolveDeck(p2),
          seed: `enel-smoke-${p1}-${p2}`,
        });
        const agents = {
          p1: createRulesAgent(p1),
          p2: createRulesAgent(p2),
        } as const;
        let actions = 0;
        while (observation.phase !== "finished" && actions < 800) {
          const action =
            await agents[observation.activePlayer].chooseAction(observation);
          observation = service.act(
            observation.gameId,
            observation.revision,
            action.actionId,
          );
          actions += 1;
        }
        expect(observation.winner, `${p1} vs ${p2}`).not.toBeNull();
      }
    }
  });
});

describe("OP15-118 Enel's search is a private look", () => {
  covers("OP15-118", "[On Play]");
  it("shows the added card only to the player who searched", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2", "d3", "d4", "d5", "d6", "d7"];
    state.players.p1.hand = [{ instanceId: "enel", cardNumber: "OP15-118" }];
    const deckTop = state.players.p1.deck[0]!;

    state = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "enel",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" &&
        action.optionId === "return-don:rested",
    );
    const search = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "resolve-effect" &&
        action.optionId === `search-select:${deckTop.instanceId}`,
    );
    expect(search).toBeDefined();
    if (!search) throw new Error("no search-select option");
    const applied = applyAction(state, {
      ...search,
      revision: state.revision,
    });
    state = applied.state;

    const reveal = applied.events.find(
      (event) => event.type === "card-revealed",
    );
    expect(reveal).toMatchObject({
      type: "card-revealed",
      playerId: "p1",
      cardNumber: deckTop.cardNumber,
      sourceCardNumber: "OP15-118",
      visibleTo: "p1",
    });
    expect(state.players.p1.hand.map((card) => card.instanceId)).toContain(
      deckTop.instanceId,
    );
    expect(observe(state, "p1").publicEvents).toContainEqual(reveal);
    expect(observe(state, "p2").publicEvents).not.toContainEqual(reveal);
  });

  it("keeps reveal-style searches public", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "sunny", cardNumber: "ST31-005" }];
    state.players.p1.deck.unshift({
      instanceId: "sunny-top",
      cardNumber: "ST31-003",
    });
    const deckTop = state.players.p1.deck[0]!;

    state = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "sunny",
    );
    const search = getLegalActions(state, "p1").find(
      (action) =>
        action.type === "resolve-effect" &&
        action.optionId === deckTop.instanceId,
    );
    expect(search).toBeDefined();
    if (!search) throw new Error("no search-select option");
    const applied = applyAction(state, {
      ...search,
      revision: state.revision,
    });

    const reveal = applied.events.find(
      (event) => event.type === "card-revealed",
    );
    expect(reveal).toMatchObject({
      type: "card-revealed",
      playerId: "p1",
      cardNumber: deckTop.cardNumber,
      sourceCardNumber: "ST31-005",
    });
    expect(reveal).not.toHaveProperty("visibleTo");
  });
});

describe("OP09-072 Franky", () => {
  covers("OP09-072", "[On Play]");
  it("pays DON!! −2 and a card from hand to draw 2", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2", "d3", "d4", "d5", "d6"];
    state.players.p1.hand = [
      { instanceId: "franky", cardNumber: "OP09-072" },
      { instanceId: "spare", cardNumber: "OP15-075" },
    ];
    const donDeckBefore = state.players.p1.donDeck.length;

    state = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "franky",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.optionId !== "skip",
    );
    state = placeReturnedDon(state);
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "card" &&
        action.option.card.instanceId === "spare",
    );

    expect(state.players.p1.donDeck).toHaveLength(donDeckBefore + 2);
    expect(state.players.p1.trash.map((card) => card.instanceId)).toContain(
      "spare",
    );
    expect(state.players.p1.hand).toHaveLength(2);
  });

  it("keeps [Blocker] off its own program, from the printed text", () => {
    const state = scenario();
    state.players.p1.board = [character("franky", "OP09-072")];
    expect(hasKeyword(state, "p1", "franky", "Blocker")).toBe(true);
  });

  it("keeps the DON!! and draws nothing when the effect is declined", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2", "d3", "d4", "d5", "d6"];
    state.players.p1.hand = [
      { instanceId: "franky", cardNumber: "OP09-072" },
      { instanceId: "spare", cardNumber: "OP15-075" },
    ];
    const donDeckBefore = state.players.p1.donDeck.length;

    state = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "franky",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "skip",
    );

    expect(state.players.p1.donDeck).toHaveLength(donDeckBefore);
    expect(fieldDonCount(state, "p1")).toBe(6);
    expect(state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "spare",
    ]);
  });

  it("does not offer a DON!! −2 it cannot complete on an empty hand", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2", "d3", "d4", "d5", "d6"];
    state.players.p1.hand = [{ instanceId: "franky", cardNumber: "OP09-072" }];
    const donDeckBefore = state.players.p1.donDeck.length;

    state = submit(
      state,
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "franky",
    );

    expect(
      getLegalActions(state, "p1").filter(
        (action) => action.type === "resolve-effect",
      ),
    ).toHaveLength(0);
    expect(state.players.p1.donDeck).toHaveLength(donDeckBefore);
    expect(state.players.p1.hand).toHaveLength(0);
  });
});

describe("OP15-060 Enel, the second 6-cost finisher", () => {
  it("shares OP15-118's power and removal immunity under the ceiling", () => {
    const state = scenario();
    state.players.p1.board = [character("enel", "OP15-060")];
    state.players.p1.activeDon = ["d1", "d2"];
    expect(currentPower(state, "p1", "enel")).toBe(10_000);
    state.players.p1.activeDon.push("d3", "d4", "d5", "d6", "d7");
    expect(currentPower(state, "p1", "enel")).toBe(8_000);
  });

  it("buys [Blocker] for a DON!! card and a card from hand", () => {
    let state = scenario();
    state.players.p1.board = [character("enel", "OP15-060")];
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [
      { instanceId: "pitch", cardNumber: "OP15-075" },
      { instanceId: "keep", cardNumber: "OP15-118" },
    ];
    const donDeckBefore = state.players.p1.donDeck.length;

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-060",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "pitch",
    );

    expect(state.players.p1.board[0]?.blockerUntilTurn).toBe(state.turn + 1);
    expect(state.players.p1.donDeck).toHaveLength(donDeckBefore + 1);
    expect(state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "keep",
    ]);
    expect(hasKeyword(state, "p1", "enel", "Blocker")).toBe(true);
  });

  it("cannot block until that ability is paid for", () => {
    let state = scenario();
    state.players.p1.board = [character("enel", "OP15-060")];

    expect(hasKeyword(state, "p1", "enel", "Blocker")).toBe(false);

    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.hand = [{ instanceId: "pitch", cardNumber: "OP15-075" }];
    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-060",
    );
    state = submit(
      state,
      (action) =>
        action.type === "resolve-effect" && action.optionId === "pitch",
    );
    expect(hasKeyword(state, "p1", "enel", "Blocker")).toBe(true);
  });

  it("is offered on the DON!! −1 alone, since the hand trash is not a cost", () => {
    const state = scenario();
    state.players.p1.board = [character("enel", "OP15-060")];
    const activation = (candidate: GameState) =>
      getLegalActions(candidate, "p1").filter(
        (action) =>
          action.type === "activate-main" &&
          action.sourceCardNumber === "OP15-060",
      );

    state.players.p1.activeDon = [];
    state.players.p1.hand = [{ instanceId: "pitch", cardNumber: "OP15-075" }];
    expect(activation(state)).toHaveLength(0);

    state.players.p1.activeDon = ["d1"];
    state.players.p1.hand = [];
    expect(activation(state).length).toBeGreaterThan(0);
  });
});

describe("OP15-063 Gedatsu", () => {
  it("K.O.s a 2000-power Character on its own K.O. under the ceiling", () => {
    let state = scenario();
    setTurnPlayer(state, "p2");
    state.players.p1.activeDon = ["d1"];
    state.players.p1.board = [
      character("gedatsu", "OP15-063", { rested: true }),
    ];
    state.players.p2.activeDon = ["e1", "e2", "e3", "e4", "e5", "e6"];
    state.players.p2.board = [
      character("attacker", "OP15-036"),
      character("small", "OP15-061"),
    ];

    state = submit(
      state,
      (action) =>
        action.type === "attack" &&
        action.attackerInstanceId === "attacker" &&
        action.targetInstanceId === "gedatsu",
    );
    while (
      getLegalActions(state, state.activePlayer).some(
        (action) => action.type === "pass",
      ) &&
      !state.pendingEffect
    ) {
      state = submit(state, (action) => action.type === "pass");
    }
    while (
      state.pendingEffect &&
      getLegalActions(state, state.activePlayer).some(
        (action) => action.type === "resolve-effect",
      )
    ) {
      state = submit(
        state,
        (action) =>
          action.type === "resolve-effect" && action.optionId !== "skip",
      );
    }

    expect(
      state.players.p1.board.some((card) => card.instanceId === "gedatsu"),
    ).toBe(false);
    expect(
      state.players.p2.board.some((card) => card.instanceId === "small"),
    ).toBe(false);
  });
});

describe("OP15-074 Varie", () => {
  covers("OP15-074", "[Main]");
  it("lifts a Character out of range of cost-based removal for a turn", () => {
    let state = scenario();
    state.players.p1.activeDon = ["d1", "d2"];
    state.players.p1.board = [character("enel", "OP15-118")];
    state.players.p1.hand = [{ instanceId: "varie", cardNumber: "OP15-074" }];
    expect(effectiveCost(state, "p1", state.players.p1.board[0]!)).toBe(6);

    state = submit(
      state,
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP15-074",
    );
    while (
      state.pendingEffect &&
      getLegalActions(state, state.activePlayer).some(
        (action) => action.type === "resolve-effect",
      )
    ) {
      state = submit(
        state,
        (action) =>
          action.type === "resolve-effect" && action.optionId !== "skip",
      );
    }

    expect(effectiveCost(state, "p1", state.players.p1.board[0]!)).toBe(8);
    expect(state.players.p1.board[0]?.costModifiers?.[0]?.expiresAtTurn).toBe(
      state.turn + 1,
    );
  });
});

describe("OP16-073 Borsalino cannot be cast behind this Leader", () => {
  it("costs more than the six-card DON!! deck can ever put on the field", () => {
    expect(cardFacts("OP15-058").donDeckSize).toBe(6);
    expect(cardFacts("OP16-073").cost).toBe(7);

    const state = scenario();
    state.players.p1.hand = [
      { instanceId: "borsalino", cardNumber: "OP16-073" },
    ];
    state.players.p1.activeDon = Array.from(
      { length: 6 },
      (_, index) => `d${index}`,
    );
    state.players.p1.donDeck = [];

    expect(
      getLegalActions(state, "p1").filter(
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "borsalino",
      ),
    ).toHaveLength(0);
    expect(
      requireSupportedDeck("(Purple) Enel - Official Feature Deck").cards[
        "OP16-073"
      ],
    ).toBe(undefined);
  });
});

describe("the Counter step prices what it is defending", () => {
  function battle(hand: readonly { instanceId: string; cardNumber: string }[]) {
    let state = scenario();
    setTurnPlayer(state, "p2");
    state.players.p2.leaderAttachedDon = ["a", "b", "c"];
    state.players.p1.life = state.players.p1.deck.splice(0, 1);
    state.players.p1.hand = [...hand];
    state = submit(
      state,
      (action) =>
        action.type === "attack" && action.targetInstanceId === "p1-leader",
    );
    return applyAction(state, {
      ...getLegalActions(state, "p1").find((action) =>
        action.actionId.endsWith("pass-block"),
      )!,
      revision: state.revision,
    }).state;
  }

  covers("OP15-076", "[Counter]");
  covers("OP15-078", "[Counter]");
  it("prices each Counter Event against the battle, not just its card text", () => {
    const state = battle([
      { instanceId: "mamaragan", cardNumber: "OP15-078" },
      { instanceId: "kiten", cardNumber: "OP15-076" },
    ]);
    const summaries = getLegalActions(state, "p1")
      .filter((action) => action.type === "activate-counter-event")
      .map((action) => action.summary);

    expect(summaries).toHaveLength(2);
    for (const summary of summaries) {
      expect(summary).toContain("the hand cannot reach it");
    }
    expect(
      summaries.some((s) => s.includes("+1000; defense becomes 6000")),
    ).toBe(true);
    expect(
      summaries.some((s) => s.includes("+2000; defense becomes 7000")),
    ).toBe(true);
  });

  it("says a hit costs the last Life card, not the game", () => {
    const state = battle([]);
    const pass = getLegalActions(state, "p1").find((action) =>
      action.actionId.endsWith("pass-counter"),
    );

    expect(pass?.summary).toContain(
      "the defender loses 1 of their 1 Life card to their hand",
    );

    state.players.p1.life = [];
    const atZero = getLegalActions(state, "p1").find((action) =>
      action.actionId.endsWith("pass-counter"),
    );
    expect(atZero?.summary).toContain("the attacker wins the game");
  });

  it("reports a name-restricted Event as worth nothing out of range", () => {
    let state = scenario();
    setTurnPlayer(state, "p2");
    state.players.p2.board = [character("shura", "OP15-067")];
    state.players.p1.board = [
      character("vassal", "OP15-061", { rested: true }),
    ];
    state.players.p1.hand = [{ instanceId: "kiten", cardNumber: "OP15-076" }];
    state = submit(
      state,
      (action) =>
        action.type === "attack" && action.targetInstanceId === "vassal",
    );
    const passBlock = getLegalActions(state, "p1").find((action) =>
      action.actionId.endsWith("pass-block"),
    );
    if (passBlock) {
      state = applyAction(state, {
        ...passBlock,
        revision: state.revision,
      }).state;
    }

    const kiten = getLegalActions(state, "p1").find(
      (action) => action.type === "activate-counter-event",
    );
    expect(kiten).toBeUndefined();
  });
});
