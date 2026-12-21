import { describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  getLegalActions,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { resolveDeck } from "@one-piece-sim/decks";
import { setTurnPlayer } from "./support/index.js";

const XEBEC_LEADER = "OP17-039";

const card = (instanceId: string, cardNumber: string) => ({
  instanceId,
  cardNumber,
});

const character = (
  instanceId: string,
  cardNumber: string,
  options: { rested?: boolean; playedTurn?: number } = {},
) => ({
  instanceId,
  cardNumber,
  rested: options.rested ?? false,
  playedTurn: options.playedTurn ?? 1,
  attachedDon: [],
  powerModifiers: [],
});

function requireAction(
  state: GameState,
  predicate: (action: LegalAction) => boolean,
): LegalAction {
  const action = getLegalActions(state, state.activePlayer).find(predicate);
  if (!action) throw new Error("MISSING_ACTION");
  return action;
}

function submit(state: GameState, action: LegalAction): GameState {
  return applyAction(state, { ...action, revision: state.revision }).state;
}

function xebecState(): GameState {
  let state = createGame({
    gameId: "op17-xebec-policy",
    p1: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
    p2: resolveDeck("(Blue) Rocks.D.Xebec - Official Feature Deck"),
    seed: "op17-xebec-policy-seed",
  });
  for (let seat = 0; seat < 2; seat += 1) {
    state = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "mulligan-decision" && action.decision === "keep",
      ),
    );
  }
  state.turn = 6;
  state.phase = "main";
  setTurnPlayer(state, "p2");
  state.pendingEffect = null;
  state.activeAttack = null;
  state.pendingTrigger = null;
  state.oncePerTurn = [];
  for (const playerId of ["p1", "p2"] as const) {
    Object.assign(state.players[playerId], {
      hand: [],
      board: [],
      stage: null,
      trash: [],
      activeDon: [],
      restedDon: [],
      leaderAttachedDon: [],
      leaderPowerModifiers: [],
      leaderRested: false,
      activateDonAtEndOfTurn: 0,
    });
  }
  return state;
}

const don = (prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) => `${prefix}-${index}`);

const xebecAgent = () => new RegistryRulesAgent(XEBEC_LEADER);

describe("OP17 Rocks D. Xebec deck policy", () => {
  it("swings the Leader into a bigger Leader rather than ending the turn", async () => {
    const state = xebecState();
    state.players.p2.hand = [card("fodder", "OP17-050")];
    const agent = xebecAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({ type: "attack", attackerIsLeader: true });
  });

  it("still develops and attaches DON!! before that swing", async () => {
    const state = xebecState();
    state.players.p2.hand = [card("body", "OP17-040")];
    state.players.p2.activeDon = don("p2-don", 6);
    const agent = xebecAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "body",
    });
  });

  it("spends a [Counter] Event to save a Character, not only to survive", async () => {
    const state = xebecState();
    state.players.p2.board = [character("john", "OP17-044", { rested: true })];
    state.players.p2.hand = [card("event", "OP17-055")];
    state.players.p1.board = [character("attacker", "OP17-042")];
    state.players.p1.activeDon = don("p1-don", 4);
    state.turn = 7;
    setTurnPlayer(state, "p1");

    let next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === "attacker" &&
          action.targetInstanceId === "john",
      ),
    );
    while (next.phase === "block") {
      next = submit(
        next,
        requireAction(next, (action) => action.type === "pass"),
      );
    }
    expect(next.phase).toBe("counter");

    const action = await xebecAgent().chooseAction(observe(next, "p2"));

    expect(action.type).toBe("activate-counter-event");
  });
});

describe("OP17 Rocks D. Xebec on-defence triggers", () => {
  function fullaleadUnderAttack(options: {
    attacker: string;
    attackerDon?: number;
    leaderDon?: number;
    hand?: string[];
  }): GameState {
    const state = xebecState();
    state.players.p2.stage = {
      instanceId: "fullalead",
      cardNumber: "OP17-057",
      rested: false,
    };
    state.players.p2.hand = (options.hand ?? ["OP17-050"]).map(
      (cardNumber, index) => card(`held-${index}`, cardNumber),
    );
    state.players.p2.leaderAttachedDon = don(
      "p2-attached",
      options.leaderDon ?? 0,
    );
    state.players.p1.board = [
      character("attacker", options.attacker, { playedTurn: 1 }),
    ];
    state.players.p1.board[0]!.attachedDon = don(
      "p1-attached",
      options.attackerDon ?? 0,
    );
    state.players.p1.activeDon = don("p1-don", 4);
    state.turn = 7;
    setTurnPlayer(state, "p1");
    return submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === "attacker" &&
          action.targetInstanceId === "p2-leader",
      ),
    );
  }

  it("declines a pump into an attack that already fails", async () => {
    const state = fullaleadUnderAttack({ attacker: "OP17-045" });

    const action = await xebecAgent().chooseAction(observe(state, "p2"));

    expect(action.summary).toMatch(/Don't apply/i);
  });

  it("declines a pump the deck could never make big enough on its own", async () => {
    const state = fullaleadUnderAttack({
      attacker: "OP17-042",
      attackerDon: 6,
      hand: ["OP17-055", "OP17-056"],
    });

    const action = await xebecAgent().chooseAction(observe(state, "p2"));

    expect(action.summary).toMatch(/Don't apply/i);
  });

  it("pays for a pump that decides the battle by itself", async () => {
    const state = fullaleadUnderAttack({ attacker: "OP17-052" });

    const action = await xebecAgent().chooseAction(observe(state, "p2"));

    expect(action.summary).not.toMatch(/Don't apply/i);
  });
});

describe("OP17 Rocks D. Xebec trash costs", () => {
  async function cardFedToTheLeader(hand: string[]): Promise<string> {
    const state = xebecState();
    state.players.p2.hand = hand.map((cardNumber, index) =>
      card(`held-${index}`, cardNumber),
    );
    state.players.p2.activeDon = don("p2-don", 2);
    let next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" && action.attackerIsLeader === true,
      ),
    );
    next = submit(
      next,
      requireAction(
        next,
        (action) =>
          action.type === "resolve-effect" && action.optionId === "apply",
      ),
    );
    const action = await xebecAgent().chooseAction(observe(next, "p2"));
    const chosen = getLegalActions(next, "p2").find(
      (candidate) => candidate.actionId === action.actionId,
    );
    if (chosen?.type !== "resolve-effect" || chosen.option.kind !== "card") {
      throw new Error("EXPECTED_HAND_CARD_CHOICE");
    }
    return chosen.option.card.cardNumber;
  }

  it("feeds the engine a body rather than one of the deck's two Counter Events", async () => {
    expect(await cardFedToTheLeader(["OP17-055", "OP17-042"])).toBe("OP17-042");
    expect(await cardFedToTheLeader(["OP17-056", "OP17-040"])).toBe("OP17-040");
  });

  it("spends a spare OP17-118 as fuel even though it reads as a third Counter", async () => {
    expect(await cardFedToTheLeader(["OP17-118", "OP17-118", "OP17-055"])).toBe(
      "OP17-118",
    );
  });

  it("keeps the last OP17-118 and pays with a body instead", async () => {
    expect(await cardFedToTheLeader(["OP17-118", "OP17-052"])).toBe("OP17-052");
    expect(await cardFedToTheLeader(["OP17-118"])).toBe("OP17-118");
  });

  it("throws away a second Fullalead while one is already on the Stage", async () => {
    const state = xebecState();
    state.players.p2.stage = {
      instanceId: "fullalead",
      cardNumber: "OP17-057",
      rested: false,
    };
    state.players.p2.hand = [
      card("spare-stage", "OP17-057"),
      card("body", "OP17-049"),
    ];
    state.players.p2.activeDon = don("p2-don", 2);
    let next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" && action.attackerIsLeader === true,
      ),
    );
    next = submit(
      next,
      requireAction(
        next,
        (action) =>
          action.type === "resolve-effect" && action.optionId === "apply",
      ),
    );

    const action = await xebecAgent().chooseAction(observe(next, "p2"));
    const chosen = getLegalActions(next, "p2").find(
      (candidate) => candidate.actionId === action.actionId,
    );

    expect(chosen).toMatchObject({ type: "resolve-effect" });
    expect(
      chosen?.type === "resolve-effect" && chosen.option.kind === "card"
        ? chosen.option.card.cardNumber
        : undefined,
    ).toBe("OP17-057");
  });

  it("bottoms the opponent's Zoro with Gloriosa, not its own body", async () => {
    const state = xebecState();
    state.players.p2.hand = [card("gloriosa", "OP17-046")];
    state.players.p2.board = [character("marlon", "OP17-052")];
    state.players.p1.board = [character("zoro", "ST21-015")];
    state.players.p2.activeDon = don("p2-don", 4);
    const agent = xebecAgent();

    let next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "gloriosa",
      ),
    );

    const branch = await agent.chooseAction(observe(next, "p2"));
    const branchAction = getLegalActions(next, "p2").find(
      (candidate) => candidate.actionId === branch.actionId,
    );
    expect(
      branchAction?.type === "resolve-effect" &&
        branchAction.option.kind === "mode"
        ? branchAction.option.mode
        : undefined,
    ).toBe("opponent");

    next = submit(next, branchAction!);
    const target = await agent.chooseAction(observe(next, "p2"));
    const targetAction = getLegalActions(next, "p2").find(
      (candidate) => candidate.actionId === target.actionId,
    );
    expect(
      targetAction?.type === "resolve-effect" &&
        targetAction.option.kind === "card"
        ? targetAction.option.card.cardNumber
        : undefined,
    ).toBe("ST21-015");

    next = submit(next, targetAction!);
    expect(next.players.p1.board).toHaveLength(0);
    expect(next.players.p2.board.map((body) => body.cardNumber)).toContain(
      "OP17-052",
    );
  });

  it("keeps its own body when the opponent has nothing in range", async () => {
    const state = xebecState();
    state.players.p2.hand = [card("gloriosa", "OP17-046")];
    state.players.p2.board = [character("marlon", "OP17-052")];
    state.players.p2.activeDon = don("p2-don", 4);
    const agent = xebecAgent();

    let next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "gloriosa",
      ),
    );
    const branch = await agent.chooseAction(observe(next, "p2"));
    const branchAction = getLegalActions(next, "p2").find(
      (candidate) => candidate.actionId === branch.actionId,
    );
    expect(
      branchAction?.type === "resolve-effect" &&
        branchAction.option.kind === "mode"
        ? branchAction.option.mode
        : undefined,
    ).toBe("opponent");

    next = submit(next, branchAction!);
    expect(next.pendingEffect).toBeNull();
    expect(next.players.p2.board.map((body) => body.cardNumber)).toContain(
      "OP17-052",
    );
  });

  it("buys Captain John's taunt ahead of the biggest body when facing lethal", async () => {
    const state = xebecState();
    state.players.p2.hand = [
      card("shiki", "OP17-048"),
      card("john", "OP17-044"),
      card("stussy", "OP17-054"),
    ];
    state.players.p2.activeDon = don("p2-don", 8);
    state.players.p2.life = [];
    state.players.p1.board = [
      character("big-1", "OP17-048"),
      character("big-2", "OP17-048"),
      character("big-3", "OP17-048"),
    ];
    const agent = xebecAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "john",
    });
  });

  it("pays a defensive pump the board can finish, rather than declining each alone", async () => {
    const state = xebecState();
    state.players.p2.board = [
      character("newgate", "OP17-040"),
      character("shiki", "OP17-048"),
    ];
    state.players.p2.hand = [
      card("fuel-1", "OP17-052"),
      card("fuel-2", "OP17-052"),
    ];
    state.players.p2.life = [];
    state.players.p1.board = [
      character("attacker", "OP17-048"),
      character("second", "OP17-048"),
    ];
    state.players.p1.activeDon = don("p1-don", 4);
    state.turn = 7;
    setTurnPlayer(state, "p1");

    const next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === "attacker" &&
          action.targetInstanceId === "p2-leader",
      ),
    );
    const agent = xebecAgent();

    const action = await agent.chooseAction(observe(next, "p2"));

    expect(action).toMatchObject({ type: "resolve-effect" });
    expect(agent.lastDecision?.reasons[0]).toContain("Pay the pump");
  });

  it("deploys the best pair OP17-118's shared budget reaches, not the biggest body", async () => {
    const state = xebecState();
    state.players.p2.hand = [
      card("payoff", "OP17-118"),
      card("shiki", "OP17-048"),
      card("kyo", "OP17-045"),
      card("linlin", "OP17-049"),
      card("kaido", "OP17-042"),
    ];
    state.players.p2.activeDon = don("p2-don", 10);

    const next = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "payoff",
      ),
    );
    const agent = xebecAgent();
    const action = await agent.chooseAction(observe(next, "p2"));

    expect(
      action.type === "resolve-effect" && action.option.kind === "card"
        ? action.option.card.cardNumber
        : undefined,
    ).toBe("OP17-049");
  });
});
