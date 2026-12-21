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
import { fabricatedAttack, setTurnPlayer } from "./support/index.js";

const KAIDO_LEADER = "OP17-058";
const KAIDO_DECK = "(Purple) Kaido - Official Feature Deck";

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

function kaidoState(): GameState {
  let state = createGame({
    gameId: "op17-kaido-policy",
    p1: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
    p2: resolveDeck(KAIDO_DECK),
    seed: "op17-kaido-policy-seed",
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

const kaidoAgent = () => new RegistryRulesAgent(KAIDO_LEADER);

describe("OP17 Kaido deck policy", () => {
  it("takes King's free DON!! before spending DON!! on a body", async () => {
    const state = kaidoState();
    state.players.p2.board = [character("king", "EB04-031")];
    state.players.p2.hand = [card("body", "OP17-074")];
    state.players.p2.activeDon = don("p2-don", 6);
    state.players.p2.donDeck = don("p2-deck", 4);
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: "EB04-031",
    });
  });

  it("does not convert Queen's DON!! while that costs the turn's play", async () => {
    const state = kaidoState();
    state.players.p2.board = [character("queen", "EB04-032")];
    state.players.p2.hand = [card("body", "OP17-074")];
    state.players.p2.activeDon = don("p2-don", 3);
    state.players.p2.donDeck = don("p2-deck", 4);
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "body",
    });
  });

  it("converts Queen's DON!! once the turn has nothing left to spend it on", async () => {
    const state = kaidoState();
    state.players.p2.board = [character("queen", "EB04-032")];
    state.players.p2.hand = [card("body", "OP17-074")];
    state.players.p2.activeDon = don("p2-don", 2);
    state.players.p2.donDeck = don("p2-deck", 4);
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: "EB04-032",
    });
  });

  it("keeps an opening hand of 3-cost ramp bodies", async () => {
    let state = createGame({
      gameId: "op17-kaido-mulligan",
      p1: resolveDeck("(Purple) Charlotte Katakuri - Starter Deck 34"),
      p2: resolveDeck(KAIDO_DECK),
      seed: "op17-kaido-mulligan-seed",
    });
    state = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "mulligan-decision" && action.decision === "keep",
      ),
    );
    state.players.p2.hand = [
      card("ramp-a", "OP17-073"),
      card("ramp-b", "OP17-074"),
      card("king", "EB04-031"),
      card("fatty", "OP17-062"),
      card("counter", "OP17-076"),
    ];
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "mulligan-decision",
      decision: "keep",
    });
  });

  function attackedByCracker(attackerInstanceId: string): GameState {
    const state = kaidoState();
    setTurnPlayer(state, "p1");
    state.players.p1.board = [character("cracker", "ST34-002")];
    state.players.p2.restedDon = don("p2-don", 6);
    return submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === attackerInstanceId &&
          action.targetInstanceId === "p2-leader",
      ),
    );
  }

  it("pays the Leader's DON!! when 2000 takes the attack out of range", async () => {
    const state = attackedByCracker("cracker");
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });

  it("pays the Leader's DON!! when 2000 makes the Counter cheaper", async () => {
    const state = kaidoState();
    setTurnPlayer(state, "p1");
    state.players.p1.board = [character("jango", "OP12-045")];
    state.players.p2.restedDon = don("p2-don", 6);
    const attacked = submit(
      state,
      requireAction(
        state,
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === "jango" &&
          action.targetInstanceId === "p2-leader",
      ),
    );
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(attacked, "p2"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });

  it("keeps the DON!! when the attacker is a Leader the debuff cannot touch", async () => {
    const state = attackedByCracker("p1-leader");
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "skip" });
    expect(state.players.p2.restedDon).toHaveLength(6);
  });

  it("keeps the DON!! while the ramp still needs it, even to win the battle", async () => {
    const state = attackedByCracker("cracker");
    state.players.p2.restedDon = don("p2-don", 3);
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "skip" });
  });

  it("pays from a shallow field while OP17-062 refunds the DON!!", async () => {
    const state = attackedByCracker("cracker");
    state.players.p2.restedDon = don("p2-don", 3);
    state.players.p2.board = [character("refund", "OP17-062")];
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });

  it("spends a Counter card to save a cost-10 Kaido", async () => {
    const state = kaidoState();
    setTurnPlayer(state, "p1");
    state.players.p2.board = [character("fatty", "OP17-062")];
    state.players.p2.hand = [card("counter", "OP17-073")];
    // p2 needs more Life than remaining attacks this turn or economicalCharacterDefense withholds Counter for the Leader.
    state.players.p2.life = [
      card("life-1", "OP17-076"),
      card("life-2", "OP17-076"),
      card("life-3", "OP17-076"),
    ];
    state.players.p1.board = [character("attacker", "ST34-002")];
    state.phase = "counter";
    state.activePlayer = "p2";
    state.activeAttack = fabricatedAttack(state, {
      attackerPlayerId: "p1",
      defenderPlayerId: "p2",
      attackerInstanceId: "attacker",
      targetInstanceId: "fatty",
      attackPower: 12_500,
      counterPower: 0,
    });
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "counter",
      cardInstanceId: "counter",
    });
  });

  it("counters a nonlethal Leader hit that the refreshed board would finish", async () => {
    const state = kaidoState();
    setTurnPlayer(state, "p1");
    state.players.p2.hand = [card("counter", "OP17-075")];
    state.players.p2.life = [
      card("life-1", "OP17-076"),
      card("life-2", "OP17-076"),
      card("life-3", "OP17-076"),
    ];
    state.players.p1.leaderRested = true;
    state.players.p1.board = [character("attacker", "ST34-002")];
    state.phase = "counter";
    state.activePlayer = "p2";
    state.activeAttack = fabricatedAttack(state, {
      attackerPlayerId: "p1",
      defenderPlayerId: "p2",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
      attackPower: 6_000,
      counterPower: 0,
    });
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action).toMatchObject({
      type: "counter",
      cardInstanceId: "counter",
    });
  });

  it("banks the same hit while the Life above it is still worth selling", async () => {
    const state = kaidoState();
    setTurnPlayer(state, "p1");
    state.players.p2.hand = [card("counter", "OP17-075")];
    state.players.p2.life = [
      card("life-1", "OP17-076"),
      card("life-2", "OP17-076"),
      card("life-3", "OP17-076"),
      card("life-4", "OP17-076"),
      card("life-5", "OP17-076"),
    ];
    state.players.p1.leaderRested = true;
    state.players.p1.board = [character("attacker", "ST34-002")];
    state.phase = "counter";
    state.activePlayer = "p2";
    state.activeAttack = fabricatedAttack(state, {
      attackerPlayerId: "p1",
      defenderPlayerId: "p2",
      attackerInstanceId: "attacker",
      targetInstanceId: "p2-leader",
      attackPower: 6_000,
      counterPower: 0,
    });
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action.type).not.toBe("counter");
  });

  it("does not spend a Counter card on a King that can save itself", async () => {
    const state = kaidoState();
    setTurnPlayer(state, "p1");
    state.players.p2.board = [character("king", "EB04-031")];
    state.players.p2.hand = [card("counter", "OP17-073")];
    state.players.p2.life = [card("life-1", "OP17-076")];
    state.players.p2.activeDon = don("p2-don", 2);
    state.players.p1.board = [character("attacker", "ST34-002")];
    state.phase = "counter";
    state.activePlayer = "p2";
    state.activeAttack = fabricatedAttack(state, {
      attackerPlayerId: "p1",
      defenderPlayerId: "p2",
      attackerInstanceId: "attacker",
      targetInstanceId: "king",
      attackPower: 7_500,
      counterPower: 0,
    });
    const agent = kaidoAgent();

    const action = await agent.chooseAction(observe(state, "p2"));

    expect(action.type).not.toBe("counter");
  });
  describe("the DON!! and card economy", () => {
    function drakeOffer(fieldDon: number, opponentHand: number): GameState {
      const state = kaidoState();
      state.players.p2.hand = [card("drake", "OP17-075")];
      state.players.p2.activeDon = don("p2-don", fieldDon);
      state.players.p2.donDeck = don("p2-deck", 10 - fieldDon);
      state.players.p1.hand = Array.from({ length: opponentHand }, (_, index) =>
        card(`theirs-${index}`, "ST34-002"),
      );
      return submit(
        state,
        requireAction(
          state,
          (action) =>
            action.type === "play-card" && action.cardInstanceId === "drake",
        ),
      );
    }

    it("declines X.Drake's DON!! −2 while the DON!! is still the plan", async () => {
      const state = drakeOffer(4, 5);
      const action = await kaidoAgent().chooseAction(observe(state, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "skip",
      });
    });

    it("takes it at the DON!! cap, where the ramp has nowhere left to go", async () => {
      const state = drakeOffer(10, 5);
      const action = await kaidoAgent().chooseAction(observe(state, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "apply",
      });
    });

    it("takes it against a one-card hand, where it is the whole hand", async () => {
      const state = drakeOffer(4, 1);
      const action = await kaidoAgent().chooseAction(observe(state, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "apply",
      });
    });

    function sasakiOffer(fieldDon: number, spare: number): GameState {
      const state = kaidoState();
      state.players.p2.board = [character("sasaki", "OP17-068")];
      state.players.p2.hand = Array.from({ length: spare }, (_, index) =>
        card(`spare-${index}`, "OP17-062"),
      );
      state.players.p2.activeDon = don("p2-don", fieldDon);
      state.players.p2.donDeck = don("p2-deck", 10 - fieldDon);
      return submit(
        state,
        requireAction(
          state,
          (action) =>
            action.type === "attack" &&
            action.attackerInstanceId === "sasaki" &&
            action.targetInstanceId === "p1-leader",
        ),
      );
    }

    it("pays Sasaki's two cards while the ramp still has somewhere to go", async () => {
      const state = sasakiOffer(5, 4);
      const action = await kaidoAgent().chooseAction(observe(state, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "apply",
      });
    });

    it("declines Sasaki's two cards at the DON!! cap", async () => {
      const state = sasakiOffer(10, 4);
      const action = await kaidoAgent().chooseAction(observe(state, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "skip",
      });
    });

    it("declines Sasaki's two cards out of a hand that cannot spare them", async () => {
      const state = sasakiOffer(5, 2);
      const action = await kaidoAgent().chooseAction(observe(state, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "skip",
      });
    });

    it("pays with the flex 9-drop rather than the four-of finisher", async () => {
      const state = kaidoState();
      state.players.p2.hand = [
        card("hawkins", "OP17-073"),
        card("finisher", "OP17-062"),
        card("flex", "OP17-069"),
      ];
      state.players.p2.activeDon = don("p2-don", 3);
      state.players.p2.donDeck = don("p2-deck", 7);
      const played = submit(
        state,
        requireAction(
          state,
          (action) =>
            action.type === "play-card" && action.cardInstanceId === "hawkins",
        ),
      );
      const taken = submit(
        played,
        requireAction(
          played,
          (action) =>
            action.type === "resolve-effect" && action.optionId === "apply",
        ),
      );
      const action = await kaidoAgent().chooseAction(observe(taken, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "flex",
      });
    });

    it("pays a hand cost with the brick rather than the Counter", async () => {
      const state = kaidoState();
      state.players.p2.hand = [
        card("hawkins", "OP17-073"),
        card("counter", "OP17-076"),
        card("brick", "OP17-062"),
      ];
      state.players.p2.activeDon = don("p2-don", 3);
      state.players.p2.donDeck = don("p2-deck", 7);
      const played = submit(
        state,
        requireAction(
          state,
          (action) =>
            action.type === "play-card" && action.cardInstanceId === "hawkins",
        ),
      );
      const taken = submit(
        played,
        requireAction(
          played,
          (action) =>
            action.type === "resolve-effect" && action.optionId === "apply",
        ),
      );
      const action = await kaidoAgent().chooseAction(observe(taken, "p2"));

      expect(action).toMatchObject({
        type: "resolve-effect",
        optionId: "brick",
      });
    });
  });
});
