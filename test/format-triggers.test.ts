import { describe, expect, it } from "vitest";
import {
  createDeadBuffTriggerModule,
  createDeadKeywordGrantModule,
  createDeadTriggerModule,
  createInertTriggerModule,
  createTriggerDebuffTargetModule,
  createMainDebuffTargetModule,
  policyContext,
  tactics,
} from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  character,
  instance,
  scenario,
  setTurnPlayer,
} from "./support/index.js";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import { blankState, view } from "./format-support.js";

describe("dead Trigger detection", () => {
  // Put the trigger card in hand so cardFacts includes its rules; hidden zones are omitted from cardFacts.
  function triggerState(options: {
    opponentLeaderRested: boolean;
  }): GameObservation {
    const state = blankState();
    state.players.p1.hand = [
      { instanceId: "p1-trigger", cardNumber: "OP04-016" },
    ];
    state.players.p2.leaderRested = options.opponentLeaderRested;
    return view(state);
  }

  const action = (optionId: string, sourceCardNumber = "OP04-016") =>
    ({
      actionId: `r0:trigger:${optionId}`,
      type: "resolve-trigger",
      optionId,
      sourceCardNumber,
      summary: "test",
    }) as const;

  const vetoOf = (observation: GameObservation, act: LegalAction) =>
    createDeadTriggerModule().veto?.(policyContext(observation), act);

  it("declines a debuff Trigger once the opponent has no attack left", () => {
    const observation = triggerState({ opponentLeaderRested: true });
    expect(tactics(observation).incomingLeaderAttacks).toBe(0);
    expect(vetoOf(observation, action("p2-leader"))).toBeDefined();
  });

  it("keeps the debuff available while an attack could still be blunted", () => {
    const observation = triggerState({ opponentLeaderRested: false });
    expect(tactics(observation).incomingLeaderAttacks).toBe(1);
    expect(vetoOf(observation, action("p2-leader"))).toBeUndefined();
  });

  it("never removes the option to take the card into hand", () => {
    const observation = triggerState({ opponentLeaderRested: true });
    expect(vetoOf(observation, action("skip"))).toBeUndefined();
  });

  it("leaves a Trigger that also does durable work alone", () => {
    const state = blankState();
    state.players.p1.hand = [
      { instanceId: "p1-trigger", cardNumber: "OP16-119" },
    ];
    state.players.p2.leaderRested = true;
    const observation = view(state);
    const rules = observation.cardFacts["OP16-119"]?.rules;
    expect(rules?.hasTrigger).toBe(true);
    expect(rules?.triggerIsDeadWeightDebuff).toBe(false);
    expect(
      vetoOf(observation, action("p1-trigger", "OP16-119")),
    ).toBeUndefined();
  });

  it("ignores a Trigger it cannot read facts for", () => {
    const observation = triggerState({ opponentLeaderRested: true });
    expect(observation.cardFacts["OP14-104"]).toBeUndefined();
    expect(vetoOf(observation, action("p1-other", "OP14-104"))).toBeUndefined();
  });
});

describe("aiming a debuff Trigger", () => {
  function debuffTargets(): GameObservation {
    const state = blankState();
    state.players.p1.hand = [
      { instanceId: "p1-trigger", cardNumber: "OP04-016" },
    ];
    state.players.p2.leaderRested = true;
    state.players.p2.board = [
      character("spent", "OP12-023", { rested: true }),
      character("live", "OP12-023"),
    ];
    return view(state);
  }

  const target = (optionId: string) =>
    ({
      actionId: `r0:trigger:${optionId}`,
      type: "resolve-trigger",
      optionId,
      sourceCardNumber: "OP04-016",
      targetInstanceId: optionId,
      summary: "test",
    }) as const;

  const scoreOf = (observation: GameObservation, act: LegalAction) =>
    createTriggerDebuffTargetModule().rankAmong?.(
      policyContext(observation),
      act,
    );

  const numeric = (value: ReturnType<typeof scoreOf>): number | undefined =>
    typeof value === "number" ? value : value?.score;

  it("ranks the body that can still attack above the ones that cannot", () => {
    const observation = debuffTargets();
    const live = numeric(scoreOf(observation, target("live")));
    expect(live).toBeGreaterThan(
      numeric(scoreOf(observation, target("spent"))) ?? 0,
    );
    expect(live).toBeGreaterThan(
      numeric(scoreOf(observation, target("p2-leader"))) ?? 0,
    );
  });

  it("scores the spent targets rather than staying silent about them", () => {
    const observation = debuffTargets();
    expect(numeric(scoreOf(observation, target("spent")))).toBeLessThan(0);
    expect(numeric(scoreOf(observation, target("p2-leader")))).toBeLessThan(0);
  });

  it("says nothing about the branch that takes the card into hand", () => {
    const observation = debuffTargets();
    expect(
      scoreOf(observation, {
        actionId: "r0:trigger:skip",
        type: "resolve-trigger",
        optionId: "skip",
        sourceCardNumber: "OP04-016",
        summary: "test",
      }),
    ).toBeUndefined();
  });

  it("leaves a Trigger that does durable work to be aimed by the deck", () => {
    const observation = debuffTargets();
    expect(
      scoreOf(observation, {
        actionId: "r0:trigger:live",
        type: "resolve-trigger",
        optionId: "live",
        sourceCardNumber: "OP16-119",
        targetInstanceId: "live",
        summary: "test",
      }),
    ).toBeUndefined();
  });
});

describe("inert trigger detection", () => {
  function hogbackFlip(trash: ReturnType<typeof instance>[]) {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Blue/Yellow) Nami - Official Feature Deck",
      )
      .seed("format-inert-trigger")
      .atTurn(3, { active: "p1" })
      .withBoard("p1", [
        character("p1-attacker", "OP11-003", { playedTurn: 1 }),
      ])
      .withLife("p2", [instance("p2-life-hogback", "OP14-110")])
      .withTrash("p2", trash)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-attacker",
      targetInstanceId: "p2-leader",
    });
    game.pass();
    game.pass();
    expect(game.state.phase).toBe("trigger");
    return game;
  }

  const TRACED_TRASH = [
    instance("p2-newgate", "OP13-042"),
    instance("p2-kikunojo", "OP06-104"),
    instance("p2-hiyori", "OP06-106"),
    instance("p2-borsalino", "EB04-058"),
  ];

  const activationOf = (observation: GameObservation) => {
    const action = observation.legalActions.find(
      (candidate) =>
        candidate.type === "resolve-trigger" &&
        candidate.optionId === "activate",
    );
    if (action?.type !== "resolve-trigger") throw new Error("NOT_OFFERED");
    return action;
  };

  const vetoOf = (observation: GameObservation, act: LegalAction) =>
    createInertTriggerModule().veto?.(policyContext(observation), act);

  it("flags the Trigger whose trash holds nothing it can play", () => {
    const observation = observe(hogbackFlip(TRACED_TRASH).state, "p2");
    expect(activationOf(observation).selectsNothing).toBe(true);
  });

  it("leaves the flag off once a Thriller Bark body is in the trash", () => {
    const observation = observe(
      hogbackFlip([...TRACED_TRASH, instance("p2-kumacy", "OP14-102")]).state,
      "p2",
    );
    expect(activationOf(observation).selectsNothing).toBeUndefined();
  });

  it("never flags the option that keeps the card", () => {
    const observation = observe(hogbackFlip(TRACED_TRASH).state, "p2");
    const skip = observation.legalActions.find(
      (candidate) =>
        candidate.type === "resolve-trigger" && candidate.optionId === "skip",
    );
    expect(skip).toBeDefined();
    expect(vetoOf(observation, skip!)).toBeUndefined();
  });

  it("vetoes the flagged activation and nothing else", () => {
    const dead = observe(hogbackFlip(TRACED_TRASH).state, "p2");
    expect(vetoOf(dead, activationOf(dead))).toBeDefined();
    const live = observe(
      hogbackFlip([...TRACED_TRASH, instance("p2-kumacy", "OP14-102")]).state,
      "p2",
    );
    expect(vetoOf(live, activationOf(live))).toBeUndefined();
  });

  it("takes the Life card into hand instead, through the deck's own agent", async () => {
    const game = hogbackFlip(TRACED_TRASH);
    const observation = observe(game.state, "p2");
    const action = await createRulesAgent(
      "(Blue/Yellow) Nami - Official Feature Deck",
    ).chooseAction(observation);
    expect(action).toMatchObject({ type: "resolve-trigger", optionId: "skip" });

    game.submit(action);
    expect(game.state.players.p2.hand).toContainEqual(
      expect.objectContaining({ cardNumber: "OP14-110" }),
    );
  });
});

describe("dead self-buff trigger detection", () => {
  function newgateFlip(options: { attackerHasMoreAttacks: boolean }) {
    let builder = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Edward.Newgate - Official Feature Deck",
      )
      .seed("format-dead-buff-trigger")
      .bareTable()
      .atTurn(8, { active: "p1" })
      .withBoard("p1", [
        character("p1-attacker", "OP11-003", { playedTurn: 6 }),
      ])
      .withLife("p2", [instance("p2-life-newgate", "OP17-019")]);
    if (!options.attackerHasMoreAttacks)
      builder = builder.withRestedLeader("p1");
    const game = builder.build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-attacker",
      targetInstanceId: "p2-leader",
    });
    game.pass();
    game.pass();
    expect(game.state.phase).toBe("trigger");
    return game;
  }

  const activationOf = (observation: GameObservation) => {
    const action = observation.legalActions.find(
      (candidate) =>
        candidate.type === "resolve-trigger" &&
        candidate.optionId === "activate",
    );
    if (action?.type !== "resolve-trigger") throw new Error("NOT_OFFERED");
    return action;
  };

  const vetoOf = (observation: GameObservation, act: LegalAction) =>
    createDeadBuffTriggerModule().veto?.(policyContext(observation), act);

  it("reports a Trigger whose whole effect is a boost on the resolver's own side", () => {
    const observation = observe(
      newgateFlip({ attackerHasMoreAttacks: false }).state,
      "p2",
    );
    expect(activationOf(observation).selfPowerForTheTurn).toBe(true);
  });

  it("vetoes the boost once the attacker has nothing left to swing", () => {
    const observation = observe(
      newgateFlip({ attackerHasMoreAttacks: false }).state,
      "p2",
    );
    expect(vetoOf(observation, activationOf(observation))).toBeDefined();
  });

  it("leaves it alone while an attack is still coming", () => {
    const observation = observe(
      newgateFlip({ attackerHasMoreAttacks: true }).state,
      "p2",
    );
    expect(activationOf(observation).selfPowerForTheTurn).toBe(true);
    expect(vetoOf(observation, activationOf(observation))).toBeUndefined();
  });

  it("never vetoes the option that keeps the card", () => {
    const observation = observe(
      newgateFlip({ attackerHasMoreAttacks: false }).state,
      "p2",
    );
    const skip = observation.legalActions.find(
      (candidate) =>
        candidate.type === "resolve-trigger" && candidate.optionId === "skip",
    );
    expect(skip).toBeDefined();
    expect(vetoOf(observation, skip!)).toBeUndefined();
  });

  it("banks the Life card instead, through the deck's own agent", async () => {
    const game = newgateFlip({ attackerHasMoreAttacks: false });
    const action = await createRulesAgent(
      "(Red) Edward.Newgate - Official Feature Deck",
    ).chooseAction(observe(game.state, "p2"));
    expect(action).toMatchObject({ type: "resolve-trigger", optionId: "skip" });

    game.submit(action);
    expect(game.state.players.p2.hand).toContainEqual(
      expect.objectContaining({ cardNumber: "OP17-019" }),
    );
  });
});

describe("dead keyword grant detection", () => {
  function xebecHolding(
    opponentBoard: ReturnType<typeof character>[],
    options: { leaderRested?: boolean } = {},
  ) {
    const game = scenario()
      .decks(
        "(Blue) Rocks.D.Xebec - Official Feature Deck",
        "(Purple) Charlotte Katakuri - Starter Deck 34",
      )
      .seed("format-dead-grant")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withDon("p1", { active: 2 })
      .withHand("p1", [instance("p1-event", "OP17-055")])
      .withBoard("p2", opponentBoard)
      .build();
    if (options.leaderRested) game.state.players.p1.leaderRested = true;
    return game;
  }

  const activationOf = (observation: GameObservation) => {
    const action = observation.legalActions.find(
      (candidate) =>
        candidate.type === "activate-main" &&
        candidate.sourceCardNumber === "OP17-055",
    );
    if (action?.type !== "activate-main") throw new Error("NOT_OFFERED");
    return action;
  };

  const vetoOf = (observation: GameObservation, act: LegalAction) =>
    createDeadKeywordGrantModule().veto?.(policyContext(observation), act);

  it("reports what the activation grants, and that it expires", () => {
    const observation = observe(xebecHolding([]).state, "p1");
    expect(activationOf(observation).grants).toEqual({
      keyword: "Unblockable",
      expiresThisTurn: true,
    });
  });

  it("declines the grant when nothing could block it", () => {
    const observation = observe(xebecHolding([]).state, "p1");
    expect(vetoOf(observation, activationOf(observation))).toBeDefined();
  });

  it("declines the grant when no attack this turn can read it", () => {
    const observation = observe(
      xebecHolding([character("p2-blocker", "OP17-042")], {
        leaderRested: true,
      }).state,
      "p1",
    );
    expect(
      observation.legalActions.some((action) => action.type === "attack"),
    ).toBe(false);
    expect(vetoOf(observation, activationOf(observation))).toBeDefined();
  });

  it("keeps the grant when a Blocker stands between an attacker and the hit", () => {
    const observation = observe(
      xebecHolding([character("p2-blocker", "OP17-042")]).state,
      "p1",
    );
    expect(vetoOf(observation, activationOf(observation))).toBeUndefined();
  });

  it("ignores a rested Blocker, which could not have blocked anyway", () => {
    const observation = observe(
      xebecHolding([character("p2-blocker", "OP17-042", { rested: true })])
        .state,
      "p1",
    );
    expect(vetoOf(observation, activationOf(observation))).toBeDefined();
  });

  it("plays something else rather than burning the Event for nothing", async () => {
    const observation = observe(xebecHolding([]).state, "p1");
    const action = await createRulesAgent(
      "(Blue) Rocks.D.Xebec - Official Feature Deck",
    ).chooseAction(observation);
    expect(action.type).not.toBe("activate-main");
  });
});

describe("aiming a Main-phase debuff", () => {
  // Active body must be stronger than rested so generic strongest-target picks the unreachable one.
  function mainDebuffTargets(): GameObservation {
    const state = blankState();
    state.players.p2.board = [
      character("spent", "OP12-023", { rested: true }),
      character("active", "OP12-005"),
      character("blocker", "OP12-027"),
    ];
    return view(state);
  }

  const target = (instanceId: string, expiresThisTurn = true) =>
    ({
      actionId: `r0:effect:${instanceId}`,
      type: "resolve-effect",
      optionId: instanceId,
      effectKind: "mechanic-choice",
      sourceCardNumber: "OP13-021",
      option: {
        kind: "card",
        owner: "opponent",
        zone: "board",
        card: { instanceId, cardNumber: "OP12-023" },
      },
      modifiesPower: { amount: -2000, expiresThisTurn },
      summary: "test",
    }) as unknown as LegalAction;

  const scoreOf = (observation: GameObservation, act: LegalAction) =>
    createMainDebuffTargetModule().rankAmong?.(policyContext(observation), act);

  const numeric = (value: ReturnType<typeof scoreOf>): number | undefined =>
    typeof value === "number" ? value : value?.score;

  it("ranks a rested body above a larger active one", () => {
    const observation = mainDebuffTargets();
    expect(numeric(scoreOf(observation, target("spent")))).toBeGreaterThan(
      numeric(scoreOf(observation, target("active"))) ?? 0,
    );
  });

  it("ranks an active [Blocker] with the bodies an attack can reach", () => {
    const observation = mainDebuffTargets();
    expect(
      observation.opponent.board.find((card) => card.instanceId === "blocker")
        ?.blocker,
    ).toBe(true);
    expect(numeric(scoreOf(observation, target("blocker")))).toBeGreaterThan(
      numeric(scoreOf(observation, target("active"))) ?? 0,
    );
  });

  it("scores the unreachable body rather than staying silent about it", () => {
    const observation = mainDebuffTargets();
    expect(numeric(scoreOf(observation, target("active")))).toBeLessThan(0);
  });

  it("says nothing about a debuff that outlives the turn", () => {
    const observation = mainDebuffTargets();
    expect(scoreOf(observation, target("active", false))).toBeUndefined();
  });

  it("says nothing on the opponent's turn", () => {
    const state = blankState();
    setTurnPlayer(state, "p2");
    state.players.p2.board = [character("active", "OP12-005")];
    expect(scoreOf(view(state), target("active"))).toBeUndefined();
  });

  it("leaves a debuff raised inside a battle to the rule that owns it", () => {
    const state = blankState();
    state.players.p2.board = [
      character("spent", "OP12-023", { rested: true }),
      character("active", "OP12-005"),
    ];
    const observation = {
      ...view(state),
      activeBattle: {
        attackerInstanceId: "p1-leader",
        targetInstanceId: "active",
      },
    } as unknown as GameObservation;
    expect(scoreOf(observation, target("active"))).toBeUndefined();
  });
});
