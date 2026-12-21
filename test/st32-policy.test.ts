import { describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  getLegalActions,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import {
  RegistryRulesAgent,
  St32RulesAgent,
} from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { resolveDeck } from "@one-piece-sim/decks";
import { setTurnPlayer } from "./support/index.js";

// Opponent deck is ST34 (not ST31) so the ST31 matchup module does not intercept.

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

function st32State(): GameState {
  let state = createGame({
    gameId: "st32-policy",
    p1: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
    p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
    seed: "st32-policy-seed",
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

describe("ST32 deck policy", () => {
  it("develops before putting DON!! on the Leader", async () => {
    const state = st32State();
    state.players.p2.hand = [card("tashigi", "OP12-031")];
    state.players.p2.activeDon = don("p2-don", 6);
    state.players.p1.board = [character("target", "ST34-002")];
    const agent = new St32RulesAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "tashigi",
    });
  });

  function ryumaVersusTashigi(rested: boolean): GameState {
    const state = st32State();
    state.players.p2.hand = [
      card("ryuma", "OP15-036"),
      card("tashigi", "OP12-031"),
    ];
    state.players.p2.activeDon = don("p2-don", 9);
    state.players.p1.board = [character("target", "ST34-002", { rested })];
    return state;
  }

  it("lands Ryuma while a rested body is in K.O. range", async () => {
    const action = await new St32RulesAgent().chooseAction(
      observe(ryumaVersusTashigi(true), "p2"),
    );

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "ryuma",
    });
  });

  it("loads the Leader with Tashigi instead when the body is not rested yet", async () => {
    const action = await new St32RulesAgent().chooseAction(
      observe(ryumaVersusTashigi(false), "p2"),
    );

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "tashigi",
    });
  });

  it("holds Mihawk until its free play has something to bring with it", async () => {
    const withFollowUp = st32State();
    withFollowUp.players.p2.hand = [
      card("mihawk", "ST32-003"),
      card("perona", "OP10-036"),
    ];
    withFollowUp.players.p2.activeDon = don("p2-don", 9);

    expect(
      await new St32RulesAgent().chooseAction(observe(withFollowUp, "p2")),
    ).toMatchObject({ type: "play-card", cardInstanceId: "mihawk" });

    const alone = st32State();
    alone.players.p2.hand = [
      card("mihawk", "ST32-003"),
      card("tashigi", "OP12-031"),
    ];
    alone.players.p2.activeDon = don("p2-don", 9);
    alone.players.p1.board = [character("restable", "ST34-002")];

    expect(
      await new St32RulesAgent().chooseAction(observe(alone, "p2")),
    ).toMatchObject({ type: "play-card", cardInstanceId: "tashigi" });
  });

  it("does not spend the turn resting a body instead of loading the Leader", async () => {
    const state = st32State();
    state.players.p2.hand = [
      card("tashigi", "OP12-031"),
      card("helmeppo", "ST32-004"),
    ];
    state.players.p2.activeDon = don("p2-don", 9);
    state.players.p1.board = [character("small", "ST34-003")];

    const action = await new St32RulesAgent().chooseAction(
      observe(state, "p2"),
    );

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "tashigi",
    });
  });

  it("pays a cost before activating Kuina, because Kuina spends rested DON!!", async () => {
    const state = st32State();
    state.players.p2.board = [character("kuina", "OP12-026")];
    state.players.p2.hand = [card("kawamatsu", "OP12-023")];
    state.players.p2.activeDon = don("p2-don", 6);
    state.players.p1.board = [character("target", "ST34-002")];
    const agent = new St32RulesAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "kawamatsu",
    });
  });

  it("activates Kuina once there is rested DON!! for it to convert", async () => {
    const state = st32State();
    state.players.p2.board = [character("kuina", "OP12-026")];
    state.players.p2.restedDon = don("p2-rested", 3);
    state.players.p1.board = [character("target", "ST34-002")];
    const agent = new St32RulesAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceInstanceId: "kuina",
    });
  });

  it("trashes the least valuable card rather than the most expensive one", async () => {
    const state = st32State();
    state.players.p2.hand = [
      card("ryuma", "OP15-036"),
      card("kawamatsu", "OP12-023"),
    ];
    state.pendingEffect = {
      kind: "draw-trash",
      playerId: "p2",
      sourceCardNumber: "ST32-001",
      sourceInstanceId: "kinemon",
      trashCount: 1,
    };
    const agent = new St32RulesAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      optionId: "kawamatsu",
    });
  });

  it("battles a Character it cannot beat to earn the Leader restand", async () => {
    const state = st32State();
    state.players.p2.leaderAttachedDon = don("p2-attached", 3);
    state.players.p1.board = [
      character("big-luffy", "ST31-004", { rested: true }),
    ];
    const agent = new St32RulesAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "big-luffy",
    });
  });

  it("keeps the restand battle in front of the ladder under the archetype layer", async () => {
    // Target Character must have base cost < 4 so format-wide threat-removal does not preempt the St32 ladder.
    const state = st32State();
    state.players.p2.leaderAttachedDon = don("p2-attached", 3);
    state.players.p1.board = [character("robin", "ST26-003", { rested: true })];
    const agent = new RegistryRulesAgent("OP12-020");

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "robin",
    });
  });

  it("takes Life with the Leader when the restand is out of reach", async () => {
    const state = st32State();
    state.players.p1.board = [
      character("big-luffy", "ST31-004", { rested: true }),
    ];
    const agent = new St32RulesAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "attack",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
    });
  });
});
