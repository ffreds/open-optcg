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

const SHANKS_LEADER = "OP17-020";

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

function shanksState(): GameState {
  let state = createGame({
    gameId: "op17-shanks-policy",
    p1: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
    p2: resolveDeck("(Green) Shanks - Official Feature Deck"),
    seed: "op17-shanks-policy-seed",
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

const shanksAgent = () => new RegistryRulesAgent(SHANKS_LEADER);

describe("OP17 Shanks deck policy", () => {
  it("does not pay the Leader's cost with nothing rested to freeze", async () => {
    const state = shanksState();
    state.players.p2.hand = [card("finisher", "OP17-022")];
    state.players.p2.activeDon = don("p2-don", 2);
    state.players.p1.board = [character("active", "ST34-002")];
    const agent = shanksAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action.type).not.toBe("activate-main");
  });

  it("freezes a rested Character worth denying", async () => {
    // OP17-022 costs more than 2 DON!! so no play competes with the Leader activation under test.
    const state = shanksState();
    state.players.p2.hand = [card("finisher", "OP17-022")];
    state.players.p2.activeDon = don("p2-don", 2);
    state.players.p1.board = [
      character("rested", "ST34-002", { rested: true }),
    ];
    const agent = shanksAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: SHANKS_LEADER,
    });
  });

  it("does not rest four of its own cards for the Event's Main clause", async () => {
    const state = shanksState();
    state.players.p2.hand = [card("event", "OP17-038")];
    state.players.p2.activeDon = don("p2-don", 4);
    state.players.p2.board = [
      character("a", "OP17-032"),
      character("b", "OP17-026"),
      character("c", "OP17-021"),
    ];
    state.players.p1.board = [character("active", "ST34-002")];
    const agent = shanksAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).not.toMatchObject({
      type: "activate-main",
      sourceCardNumber: "OP17-038",
    });
  });

  it("holds the 9-cost K.O. while every opposing Character is active", async () => {
    const state = shanksState();
    state.players.p2.hand = [card("ko", "ST16-004"), card("body", "OP17-031")];
    state.players.p2.activeDon = don("p2-don", 9);
    state.players.p1.board = [character("active", "ST34-002")];
    const agent = shanksAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "body",
    });
  });

  it("plays the 9-cost K.O. once something is rested for it to shoot", async () => {
    const state = shanksState();
    state.players.p2.hand = [card("ko", "ST16-004"), card("body", "OP17-031")];
    state.players.p2.activeDon = don("p2-don", 9);
    state.players.p1.board = [
      character("rested", "ST34-002", { rested: true }),
    ];
    const agent = shanksAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "ko",
    });
  });

  it("does not play a second Crone Oli while one is on the field", async () => {
    const state = shanksState();
    state.players.p2.hand = [card("oli", "OP17-021")];
    state.players.p2.activeDon = don("p2-don", 1);
    state.players.p2.board = [
      character("first-oli", "OP17-021"),
      character("yasopp", "OP17-031"),
    ];
    state.players.p1.board = [character("active", "ST34-002")];
    const agent = shanksAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).not.toMatchObject({
      type: "play-card",
      cardInstanceId: "oli",
    });
  });
});
