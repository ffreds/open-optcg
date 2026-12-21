import { describe, expect, it } from "vitest";
import { cardFacts } from "@one-piece-sim/cards";
import {
  createCounterBudgetModule,
  createKoPayoffTargetModule,
  createThreatRemovalModule,
  nextTurnLeaderThreats,
  policyContext,
  tactics,
} from "@one-piece-sim/agents/local";
import {
  createGame,
  observe,
  type CardInstance,
  type GameState,
} from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";

import { resolveDeck } from "@one-piece-sim/decks";
import { fabricatedAttack, setTurnPlayer } from "./support/index.js";

function blankState(): GameState {
  const state = createGame({
    gameId: "policy-fix-1",
    p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
    p2: resolveDeck("(Blue/Yellow) Nami - Official Feature Deck"),
    seed: "policy-fix-seed",
  });
  state.phase = "main";
  state.turn = 2;
  setTurnPlayer(state, "p1");
  for (const playerId of ["p1", "p2"] as const) {
    const leader = state.players[playerId].leaderCardNumber;
    const leaderLife = cardFacts(leader).cost;
    if (state.players[playerId].life.length === 0) {
      state.players[playerId].life.push(
        ...state.players[playerId].deck.splice(0, leaderLife),
      );
    }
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
  return state;
}

function view(state: GameState): GameObservation {
  return observe(state, "p1");
}

function boardCharacter(
  instanceId: string,
  cardNumber: string,
  options: {
    rested?: boolean;
    playedTurn?: number;
  } = {},
) {
  return {
    instanceId,
    cardNumber,
    rested: options.rested ?? false,
    playedTurn: options.playedTurn ?? 1,
    attachedDon: [],
    powerModifiers: [],
  };
}

const rankOf = (observation: GameObservation, act: LegalAction) =>
  createThreatRemovalModule().rank?.(policyContext(observation), act);

describe("threat-removal: aim removal attacks at rested Blockers and engines", () => {
  function attackState(options: {
    targetCard: string;
    opponentRested: boolean;
    opponentLife?: number;
  }): {
    state: GameState;
    observation: GameObservation;
    leaderAttack: LegalAction;
    characterAttack: LegalAction;
  } {
    const state = blankState();
    state.turn = 3;
    state.players.p1.activeDon = ["don-1", "don-2", "don-3"];
    state.players.p1.board = [
      boardCharacter("zoro", "ST31-001"),
      boardCharacter("sanji", "ST31-002"),
    ];
    state.players.p2.board = [
      {
        instanceId: "target",
        cardNumber: options.targetCard,
        rested: options.opponentRested,
        playedTurn: 1,
        attachedDon: [],
        powerModifiers: [],
      },
    ];
    if (options.opponentLife !== undefined) {
      state.players.p2.life = Array.from(
        { length: options.opponentLife },
        (_, index) => ({
          instanceId: `p2-life-${index}`,
          cardNumber: "P-088",
          faceUp: false,
        }),
      );
    }
    const observation = view(state);
    const t = tactics(observation);
    const attacks = observation.legalActions.filter(
      (action): action is LegalAction & { type: "attack" } =>
        action.type === "attack",
    );
    const leaderAttack = attacks.find(
      (action) => action.targetInstanceId === "p2-leader",
    )!;
    const characterAttack = t.viableAttacks.find(
      (action) => action.targetInstanceId === "target",
    )!;
    return { state, observation, leaderAttack, characterAttack };
  }

  it("prefers a rested opposing Blocker as an attack target", () => {
    const { observation, leaderAttack, characterAttack } = attackState({
      targetCard: "ST31-002",
      opponentRested: true,
    });
    const t = tactics(observation);
    expect(t.lethalInRange).toBe(false);

    const blockerScore = rankOf(observation, characterAttack);
    const leaderScore = rankOf(observation, leaderAttack);
    expect(blockerScore).toBeDefined();
    expect(leaderScore).toBeUndefined();
  });

  it("ignores active (unrested) opposing characters", () => {
    const { observation, characterAttack } = attackState({
      targetCard: "ST31-002",
      opponentRested: false,
    });
    expect(rankOf(observation, characterAttack)).toBeUndefined();
  });

  it("ignores small (cost < 4) non-blocker targets", () => {
    const { observation, characterAttack } = attackState({
      targetCard: "ST31-003",
      opponentRested: true,
    });
    expect(rankOf(observation, characterAttack)).toBeUndefined();
  });

  it("backs off when the Leader is in lethal range", () => {
    // Target must be a cost-4+ non-blocker because lethalInRange requires no opposing Blockers on board
    const state = blankState();
    state.turn = 3;
    state.players.p1.activeDon = ["don-1", "don-2", "don-3"];
    state.players.p1.board = [
      boardCharacter("zoro", "ST31-001"),
      boardCharacter("sanji", "ST31-002"),
    ];
    state.players.p2.life = [
      { instanceId: "p2-life-0", cardNumber: "P-088", faceUp: false },
    ];
    state.players.p2.board = [
      {
        instanceId: "target",
        cardNumber: "ST31-004",
        rested: true,
        playedTurn: 1,
        attachedDon: [],
        powerModifiers: [],
      },
    ];
    const observation = view(state);
    const t = tactics(observation);
    expect(t.lethalInRange).toBe(true);
    const attacks = observation.legalActions.filter(
      (action): action is LegalAction & { type: "attack" } =>
        action.type === "attack",
    );
    for (const attack of attacks) {
      expect(rankOf(observation, attack)).toBeUndefined();
    }
  });

  it("only ranks attacks that are actually viable", () => {
    const state = blankState();
    state.turn = 3;
    state.players.p1.activeDon = ["don-1", "don-2", "don-3"];
    state.players.p1.board = [boardCharacter("brook", "ST31-003")];
    state.players.p2.board = [
      {
        instanceId: "target",
        cardNumber: "ST31-002",
        rested: true,
        playedTurn: 1,
        attachedDon: [],
        powerModifiers: [],
      },
    ];
    const observation = view(state);
    const attacks = observation.legalActions.filter(
      (action): action is LegalAction & { type: "attack" } =>
        action.type === "attack",
    );
    for (const attack of attacks) {
      expect(rankOf(observation, attack)).toBeUndefined();
    }
  });

  it("leaves a target that will not stand up next turn to the Leader press", () => {
    const { state, characterAttack } = attackState({
      targetCard: "ST31-002",
      opponentRested: true,
    });
    const target = state.players.p2.board.find(
      (card) => card.instanceId === "target",
    )!;
    // cannotRefreshUntilTurn = 4 at turn 3 keeps target frozen through opponent's next turn (drawForTurn refreshes on < state.turn)
    target.cannotRefreshUntilTurn = 4;
    const observation = view(state);

    expect(rankOf(observation, characterAttack)).toBeUndefined();
  });

  it("does not rank a target whose On-K.O. pays the defender Life", () => {
    const { observation, characterAttack } = attackState({
      targetCard: "OP06-104",
      opponentRested: true,
    });
    const rules = observation.cardFacts["OP06-104"]?.rules;
    expect(rules?.clauses).toContain("[On K.O.]");
    expect(rules?.koClauseMentionsLife).toBe(true);
    expect(rankOf(observation, characterAttack)).toBeUndefined();
  });

  it("still ranks a target whose On-K.O. only replaces the body", () => {
    const { observation, characterAttack } = attackState({
      targetCard: "OP12-113",
      opponentRested: true,
    });
    const rules = observation.cardFacts["OP12-113"]?.rules;
    expect(rules?.clauses).toContain("[On K.O.]");
    expect(rules?.koClauseMentionsLife).toBe(false);

    expect(rankOf(observation, characterAttack)).toBeDefined();
  });

  it("reads the On-K.O. clause rather than the whole effect", () => {
    const { observation, characterAttack } = attackState({
      targetCard: "ST31-002",
      opponentRested: true,
    });
    const t = tactics(observation);
    expect(t.koRefundsDefender("target")).toBe(false);
    expect(rankOf(observation, characterAttack)).toBeDefined();
  });
});

describe("ko-payoff-target: do not attack into a body that replaces itself", () => {
  function koTargetState(targetCard: string): {
    observation: GameObservation;
    characterAttack: LegalAction;
    leaderAttack: LegalAction;
  } {
    const state = blankState();
    state.turn = 3;
    state.players.p1.activeDon = ["don-1", "don-2", "don-3"];
    state.players.p1.board = [boardCharacter("jinbe", "ST31-002")];
    state.players.p2.board = [
      {
        instanceId: "target",
        cardNumber: targetCard,
        rested: true,
        playedTurn: 1,
        attachedDon: [],
        powerModifiers: [],
      },
    ];
    const observation = view(state);
    const t = tactics(observation);
    const characterAttack = t.viableAttacks.find(
      (action) => action.targetInstanceId === "target",
    )!;
    const leaderAttack = t.viableAttacks.find(
      (action) => action.targetInstanceId === "p2-leader",
    )!;
    return { observation, characterAttack, leaderAttack };
  }

  const vetoOf = (observation: GameObservation, act: LegalAction) =>
    createKoPayoffTargetModule().veto?.(policyContext(observation), act);

  it("vetoes the attack that K.O.'d ST21-015 Zoro in open-optcg-trace(12)", () => {
    const { observation, characterAttack, leaderAttack } =
      koTargetState("ST21-015");
    expect(vetoOf(observation, characterAttack)).toBeTruthy();
    expect(vetoOf(observation, leaderAttack)).toBeFalsy();
  });

  it("vetoes the attack into EB04-052 Sanji, the same shape one deck over", () => {
    const { observation, characterAttack } = koTargetState("EB04-052");
    expect(vetoOf(observation, characterAttack)).toBeTruthy();
  });

  it("leaves a body whose [On K.O.] only draws alone", () => {
    const { observation, characterAttack } = koTargetState("OP16-110");
    expect(vetoOf(observation, characterAttack)).toBeFalsy();
  });

  it("leaves a body whose replacement arrives rested", () => {
    const { observation, characterAttack } = koTargetState("ST27-003");
    expect(vetoOf(observation, characterAttack)).toBeFalsy();
  });

  it("leaves a body whose [On K.O.] cannot fire from a battle", () => {
    const { observation, characterAttack } = koTargetState("OP12-113");
    expect(vetoOf(observation, characterAttack)).toBeFalsy();
  });
});

describe("next-turn threat counting at low Life", () => {
  it("counts the refreshed board including the Leader", () => {
    const state = blankState();
    state.players.p2.board = [
      boardCharacter("nami", "EB03-053"),
      boardCharacter("zoro", "OP15-113"),
    ];
    const observation = view(state);
    expect(nextTurnLeaderThreats(observation)).toBe(3);
  });

  it("ignores opposing characters that cannot reach the Leader", () => {
    const state = blankState();
    state.players.p2.board = [boardCharacter("brook", "ST31-003")];
    const observation = view(state);
    expect(nextTurnLeaderThreats(observation)).toBe(1);
  });
});

describe("ST31 search priority: declared deck order beats raw card value", () => {
  it("exposes the ST31 search effect for a Nami play", () => {
    const state = blankState();
    state.players.p1.hand = [
      { instanceId: "nami", cardNumber: "OP01-016", faceUp: false },
    ];
    state.players.p1.deck = [
      { instanceId: "zoro", cardNumber: "OP14-015", faceUp: false },
      { instanceId: "luffy", cardNumber: "ST31-004", faceUp: false },
      { instanceId: "jinbe", cardNumber: "ST31-002", faceUp: false },
      { instanceId: "brook", cardNumber: "ST31-003", faceUp: false },
      { instanceId: "sanji", cardNumber: "ST31-001", faceUp: false },
    ];
    state.players.p1.activeDon = ["don-1"];
    const observation = view(state);
    const play = observation.legalActions.find(
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "nami",
    );
    expect(play).toBeDefined();
  });
});

describe("Bad Manners cost: pay with the least valuable card", () => {
  it("pins the shape the cost branch reads", () => {
    const state = blankState();
    state.players.p1.hand = [
      { instanceId: "luffy", cardNumber: "ST31-004", faceUp: false },
      { instanceId: "nami", cardNumber: "OP01-016", faceUp: false },
    ];
    const observation = view(state);
    expect(
      observation.legalActions.some(
        (action) =>
          action.type === "resolve-effect" &&
          action.effectKind === "bad-manners-counter",
      ),
    ).toBe(false);
  });
});

describe("Rush feed: DON!! a just-played 7-cost Luffy before spreading DON!!", () => {
  it("exposes the ST31-004 Rush condition through card facts", () => {
    const state = blankState();
    state.players.p1.hand = [
      { instanceId: "luffy", cardNumber: "ST31-004", faceUp: false },
    ];
    const observation = view(state);
    const facts = observation.cardFacts["ST31-004"];
    expect(facts?.rules.tokens).toContain("[Rush]");
    expect(facts?.keywords).not.toContain("Rush");
  });
});

describe("counter-budget: price a non-lethal Leader hit in Counter cards", () => {
  const counterAction = (cardInstanceId: string): LegalAction =>
    ({
      type: "counter",
      actionId: `c:${cardInstanceId}`,
      cardInstanceId,
    }) as unknown as LegalAction;

  const vetoOf = (observation: GameObservation) =>
    createCounterBudgetModule().veto?.(
      policyContext(observation),
      counterAction("any"),
    );

  const COUNTER_CARDS: Readonly<Record<number, readonly string[]>> = {
    2000: ["OP11-012"],
    1000: ["OP11-009", "OP01-016"],
  };

  function handOf(counters: readonly number[]): CardInstance[] {
    const taken = new Map<number, number>();
    return counters.map((counter, index) => {
      const pool = COUNTER_CARDS[counter];
      if (!pool) throw new Error(`No fixture card counters for ${counter}`);
      const used = taken.get(counter) ?? 0;
      taken.set(counter, used + 1);
      return {
        instanceId: `p1-hand-${index}`,
        cardNumber: pool[used % pool.length]!,
      };
    });
  }

  function defending(
    attackPower: number,
    life: number,
    counterPower = 0,
    counters: readonly number[] = [2000, 1000, 1000],
  ) {
    const state = blankState();
    state.phase = "counter";
    state.turn = 9;
    setTurnPlayer(state, "p2");
    state.players.p1.hand = handOf(counters);
    state.players.p1.life = state.players.p1.deck.splice(0, life);
    state.activeAttack = fabricatedAttack(state, {
      attackerPlayerId: "p2",
      defenderPlayerId: "p1",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "p1-leader",
      attackPower,
      counterPower,
    });
    return view(state);
  }

  it("vetoes a four-card Counter line against one non-lethal hit", () => {
    expect(vetoOf(defending(11_000, 3, 0, [2000, 2000, 2000, 2000]))).toMatch(
      /Absorb this Leader hit/,
    );
  });

  it("leaves an affordable two-card line alone", () => {
    expect(vetoOf(defending(7_000, 3))).toBeUndefined();
  });

  it("prices the line at the hand's Counter values, not the format's", () => {
    expect(vetoOf(defending(8_000, 3))).toMatch(/Absorb this Leader hit/);
    expect(vetoOf(defending(8_000, 3, 0, [2000, 2000]))).toBeUndefined();
  });

  it("refuses a hit the hand cannot pay for at all", () => {
    expect(vetoOf(defending(7_000, 3, 0, []))).toMatch(
      /Absorb this Leader hit/,
    );
  });

  it("never budgets a hit that ends the game", () => {
    expect(vetoOf(defending(11_000, 0))).toBeUndefined();
  });

  it("allows one more card at 1 Life", () => {
    expect(vetoOf(defending(8_000, 3))).toMatch(/Absorb this Leader hit/);
    expect(vetoOf(defending(8_000, 1))).toBeUndefined();
  });

  it("does not abandon a line it has already started paying", () => {
    expect(vetoOf(defending(11_000, 3, 4_000))).toBeUndefined();
    expect(
      vetoOf(defending(14_000, 3, 4_000, [1000, 1000, 1000, 1000, 1000])),
    ).toBeUndefined();
  });

  it("ignores battles that are not against the Leader", () => {
    const state = blankState();
    state.phase = "counter";
    state.players.p1.life = state.players.p1.deck.splice(0, 3);
    state.players.p1.board = [boardCharacter("brook", "ST31-003")];
    state.activeAttack = fabricatedAttack(state, {
      attackerPlayerId: "p2",
      defenderPlayerId: "p1",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "brook",
      attackPower: 11_000,
      counterPower: 0,
    });
    expect(vetoOf(view(state))).toBeUndefined();
  });
});

describe("threat-removal: which body pays for the removal", () => {
  function aceBoard(options: { newgateRested: boolean }): {
    observation: GameObservation;
    leaderRemoval: LegalAction & { type: "attack" };
    newgateRemoval: (LegalAction & { type: "attack" }) | undefined;
    leaderPress: LegalAction & { type: "attack" };
  } {
    const state = createGame({
      gameId: "threat-removal-double-attack",
      p1: resolveDeck("(Red) Portgas.D.Ace - Official Feature Deck"),
      p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      seed: "double-attack-seed",
    });
    state.phase = "main";
    state.turn = 7;
    setTurnPlayer(state, "p1");
    for (const playerId of ["p1", "p2"] as const) {
      const leaderLife = cardFacts(
        state.players[playerId].leaderCardNumber,
      ).cost;
      if (state.players[playerId].life.length === 0) {
        state.players[playerId].life.push(
          ...state.players[playerId].deck.splice(0, leaderLife),
        );
      }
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
    state.players.p1.board = [
      boardCharacter("newgate", "OP16-003", { rested: options.newgateRested }),
    ];
    state.players.p2.board = [
      boardCharacter("target", "ST31-002", { rested: true }),
    ];
    const observation = view(state);
    expect(observation.self.leader.effectiveKeywords).toContain(
      "Double Attack",
    );
    const t = tactics(observation);
    const removals = t.viableAttacks.filter(
      (action) => action.targetInstanceId === "target",
    );
    return {
      observation,
      leaderRemoval: removals.find(
        (action) => action.attackerInstanceId === "p1-leader",
      )!,
      newgateRemoval: removals.find(
        (action) => action.attackerInstanceId === "newgate",
      ),
      leaderPress: t.viableAttacks.find(
        (action) =>
          action.attackerInstanceId === "p1-leader" &&
          action.targetInstanceId === "p2-leader",
      )!,
    };
  }

  it("hands the removal to a body without [Double Attack] when one can take it", () => {
    const { observation, leaderRemoval, newgateRemoval } = aceBoard({
      newgateRested: false,
    });
    expect(newgateRemoval).toBeDefined();
    expect(rankOf(observation, newgateRemoval!)).toBeDefined();
    expect(rankOf(observation, leaderRemoval)).toBeUndefined();
  });

  it("still removes with the [Double Attack] body when nothing else can", () => {
    const { observation, leaderRemoval, newgateRemoval, leaderPress } =
      aceBoard({
        newgateRested: true,
      });
    expect(newgateRemoval).toBeUndefined();
    expect(rankOf(observation, leaderRemoval)).toBeDefined();
    expect(rankOf(observation, leaderPress)).toBeUndefined();
  });
});
