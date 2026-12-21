import { describe, expect, it } from "vitest";
import {
  createDeadAttachmentModule,
  createPreCombatAttachmentModule,
  createDeadOpeningPlayModule,
  createDonReservationModule,
  createInertActivationModule,
  createDeadRampModule,
  createCappedRampModule,
  createDeadRampTriggerModule,
  policyContext,
  tactics,
} from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { character, copies, instance, scenario } from "./support/index.js";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import { blankState, view } from "./format-support.js";

describe("DON!! reservation arithmetic", () => {
  it("reports a stranded play when the pool exactly covers the cheapest card", () => {
    const state = blankState();
    state.players.p1.activeDon = ["don-1"];
    state.players.p1.hand = [
      { instanceId: "nami", cardNumber: "OP01-016", faceUp: false },
    ];

    const t = tactics(view(state));

    expect(t.cheapestAffordablePlay).toBe(1);
    expect(t.attachmentBlocksAllDevelopment).toBe(true);
  });

  it("clears once there is slack in the pool", () => {
    const state = blankState();
    state.players.p1.activeDon = ["don-1", "don-2"];
    state.players.p1.hand = [
      { instanceId: "nami", cardNumber: "OP01-016", faceUp: false },
    ];

    const t = tactics(view(state));

    expect(t.don).toBe(2);
    expect(t.attachmentBlocksAllDevelopment).toBe(false);
  });

  it("reports nothing to strand with an empty hand", () => {
    const state = blankState();
    state.players.p1.activeDon = ["don-1"];

    const t = tactics(view(state));

    expect(t.cheapestAffordablePlay).toBe(0);
    expect(t.attachmentBlocksAllDevelopment).toBe(false);
  });
});

describe("spending DON!! on a Character that cannot use it", () => {
  function attachmentTurn(selfBoard: ReturnType<typeof character>[]) {
    return scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("format-dead-attachment")
      .bareTable()
      .atTurn(6, { active: "p1" })
      .withBoard("p1", selfBoard)
      .withBoard("p2", [character("their-body", "ST32-005", { rested: true })])
      .build();
  }

  const vetoOf = (
    game: ReturnType<typeof attachmentTurn>,
    instanceId: string,
  ) => {
    const observation = observe(game.state, "p1");
    const attachment = observation.legalActions.find(
      (action) =>
        action.type === "attach-don" && action.targetInstanceId === instanceId,
    );
    expect(attachment).toBeDefined();
    return createDeadAttachmentModule().veto?.(
      policyContext(observation),
      attachment!,
    );
  };

  it("vetoes the DON!! on a body that loses every attack it is offered", () => {
    const game = attachmentTurn([character("brulee", "ST34-003")]);
    expect(vetoOf(game, "brulee")).toBeUndefined();

    const leaderOnly = (activeDon: number) =>
      scenario()
        .decks(
          "(Purple) Charlotte Katakuri - Starter Deck 34",
          "(Green) Roronoa Zoro - Starter Deck 32",
        )
        .seed(`format-dead-attachment-2-${activeDon}`)
        .bareTable()
        .atTurn(6, { active: "p1" })
        .withDonDeck("p1", 10 - activeDon)
        .withBoard("p1", [character("brulee", "ST34-003")])
        .build();

    expect(vetoOf(leaderOnly(2), "brulee")).toContain("buys no battle");
    expect(vetoOf(leaderOnly(3), "brulee")).toBeUndefined();
  });

  it("leaves the DON!! that reaches a winning battle alone", () => {
    const game = attachmentTurn([character("pudding", "EB03-035")]);

    expect(vetoOf(game, "pudding")).toBeUndefined();
  });

  it("leaves the Leader alone", () => {
    const game = attachmentTurn([character("brulee", "ST34-003")]);

    expect(vetoOf(game, "p1-leader")).toBeUndefined();
  });

  it("vetoes the DON!! on a body that is offered no attack at all", () => {
    const game = scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("format-dead-attachment-3")
      .bareTable()
      .atTurn(6, { active: "p1" })
      .withBoard("p1", [character("fresh", "EB03-035", { playedTurn: 7 })])
      .build();

    expect(vetoOf(game, "fresh")).toContain("buys no battle");
  });
});

describe("dead opening play", () => {
  function openingHand(turn: number, active: "p1" | "p2", cardNumber: string) {
    return scenario()
      .decks(
        "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("format-dead-opening-play")
      .bareTable()
      .atTurn(turn, { active })
      .withHand(active, [instance("olvia", cardNumber)])
      .build();
  }

  const vetoOf = (
    game: ReturnType<typeof openingHand>,
    viewer: "p1" | "p2",
    instanceId: string,
  ) => {
    const observation = observe(game.state, viewer);
    const play = observation.legalActions.find(
      (action) =>
        action.type === "play-card" && action.cardInstanceId === instanceId,
    );
    expect(play).toBeDefined();
    return createDeadOpeningPlayModule().veto?.(
      policyContext(observation),
      play!,
    );
  };

  it("vetoes the turn-2 play whose [On Play] no battle can read", () => {
    const game = openingHand(2, "p2", "OP09-106");

    expect(vetoOf(game, "p2", "olvia")).toContain("expires unread");
  });

  it("vetoes it on turn 1 as well", () => {
    const game = openingHand(1, "p1", "OP09-106");

    expect(vetoOf(game, "p1", "olvia")).toContain("expires unread");
  });

  it("leaves the play alone once a battle exists", () => {
    const game = openingHand(3, "p1", "OP09-106");

    expect(vetoOf(game, "p1", "olvia")).toBeUndefined();
  });

  it("leaves a body that can win a battle alone", () => {
    const game = openingHand(2, "p2", "OP08-051");

    expect(vetoOf(game, "p2", "olvia")).toBeUndefined();
  });
});

describe("pre-combat attachment", () => {
  function openingTurn(turn: number, active: "p1" | "p2") {
    return scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("format-pre-combat-attachment")
      .bareTable()
      .atTurn(turn, { active })
      .build();
  }

  const vetoOf = (
    game: ReturnType<typeof openingTurn>,
    viewer: "p1" | "p2",
    instanceId: string,
  ) => {
    const observation = observe(game.state, viewer);
    const attachment = observation.legalActions.find(
      (action) =>
        action.type === "attach-don" && action.targetInstanceId === instanceId,
    );
    expect(attachment).toBeDefined();
    return createPreCombatAttachmentModule().veto?.(
      policyContext(observation),
      attachment!,
    );
  };

  it("vetoes the turn-1 Leader attachment no battle can ever read", () => {
    const game = openingTurn(1, "p1");

    expect(vetoOf(game, "p1", "p1-leader")).toContain(
      "Neither player can battle",
    );
  });

  it("vetoes it on turn 2 as well", () => {
    // DON!! stays attached on turn 3 (CR 6-2-3) without the +1000 boost (CR 6-5-5-2), buying no defence.
    const game = openingTurn(2, "p2");

    expect(vetoOf(game, "p2", "p2-leader")).toContain(
      "Neither player can battle",
    );
  });

  it("leaves the Leader alone once a battle exists", () => {
    const game = openingTurn(3, "p1");

    expect(vetoOf(game, "p1", "p1-leader")).toBeUndefined();
  });

  it("leaves an opening Character attachment alone", () => {
    const game = scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("format-pre-combat-attachment-2")
      .bareTable()
      .atTurn(1, { active: "p1" })
      .withBoard("p1", [character("brulee", "ST34-003")])
      .build();

    expect(vetoOf(game, "p1", "brulee")).toBeUndefined();
  });
});

describe("dead ramp", () => {
  function robinAttacks(donDeck: number) {
    const game = scenario()
      .decks(
        "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-dead-ramp")
      .bareTable()
      .atTurn(9, { active: "p1" })
      .withDonDeck("p1", donDeck)
      .withHand("p1", [instance("p1-pudding", "OP17-109")])
      .build();

    game.play({ type: "attack", targetInstanceId: "p2-leader" });
    return game;
  }

  const acceptance = (game: ReturnType<typeof robinAttacks>) =>
    game.action(
      (action) =>
        action.type === "resolve-effect" && action.optionId === "apply",
    );

  const vetoOf = (game: ReturnType<typeof robinAttacks>) =>
    createDeadRampModule().veto?.(
      policyContext(observe(game.state, game.player)),
      acceptance(game),
    );

  it("reports the cost and the DON!! the acceptance would add", () => {
    const action = acceptance(robinAttacks(0));

    if (action.type !== "resolve-effect") throw new Error("NOT_OFFERED");
    expect(action.cost).toEqual({ trashesFromHand: 1 });
    expect(action.ramps).toEqual({ active: 0, rested: 1 });
  });

  it("vetoes paying a card for DON!! an empty DON!! deck cannot supply", () => {
    expect(vetoOf(robinAttacks(0))).toContain("DON!! deck is empty");
  });

  it("leaves the same clause alone while the DON!! deck still holds one", () => {
    expect(vetoOf(robinAttacks(1))).toBeUndefined();
  });

  it("never vetoes the decline, so a decision is always left", () => {
    const game = robinAttacks(0);
    const skip = game.action(
      (action) =>
        action.type === "resolve-effect" && action.optionId === "skip",
    );

    expect(
      createDeadRampModule().veto?.(
        policyContext(observe(game.state, game.player)),
        skip,
      ),
    ).toBeUndefined();
  });
});

describe("capped ramp", () => {
  function robinAttacks(donDeck: number) {
    const game = scenario()
      .decks(
        "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-capped-ramp")
      .bareTable()
      .atTurn(9, { active: "p1" })
      .withDonDeck("p1", donDeck)
      .withHand("p1", [instance("p1-pudding", "OP17-109")])
      .build();

    game.play({ type: "attack", targetInstanceId: "p2-leader" });
    return game;
  }

  const vetoOf = (donDeck: number, optionId = "apply") => {
    const game = robinAttacks(donDeck);
    return createCappedRampModule().veto?.(
      policyContext(observe(game.state, game.player)),
      game.action(
        (action) =>
          action.type === "resolve-effect" && action.optionId === optionId,
      ),
    );
  };

  it("vetoes paying a card for the last DON!! in the deck", () => {
    expect(vetoOf(1)).toContain("already coming");
  });

  it("vetoes at two, the last deck a single turn's draw empties", () => {
    expect(vetoOf(2)).toContain("already coming");
  });

  it("leaves the clause alone at three, where it buys a turn", () => {
    expect(vetoOf(3)).toBeUndefined();
  });

  it("leaves an empty DON!! deck to `dead-ramp`, whose reason is the true one", () => {
    expect(vetoOf(0)).toBeUndefined();
    expect(
      createDeadRampModule().veto?.(
        policyContext(observe(robinAttacks(0).state, "p1")),
        robinAttacks(0).action(
          (action) =>
            action.type === "resolve-effect" && action.optionId === "apply",
        ),
      ),
    ).toContain("DON!! deck is empty");
  });

  it("never vetoes the decline, so a decision is always left", () => {
    expect(vetoOf(1, "skip")).toBeUndefined();
  });
});

describe("inert activation detection", () => {
  function activationOf(
    observation: GameObservation,
    cardNumber: string,
  ): Extract<LegalAction, { type: "activate-main" }> {
    const action = observation.legalActions.find(
      (candidate) =>
        candidate.type === "activate-main" &&
        candidate.sourceCardNumber === cardNumber,
    );
    if (action?.type !== "activate-main") throw new Error("NOT_OFFERED");
    return action;
  }

  const vetoOf = (observation: GameObservation, act: LegalAction) =>
    createInertActivationModule().veto?.(policyContext(observation), act);

  function rageTurn(opponentBoard: ReturnType<typeof character>[] = []) {
    return scenario()
      .decks(
        "(Black) Monkey.D.Luffy - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-inert-rage")
      .bareTable()
      .atTurn(1, { active: "p1" })
      .withDon("p1", { active: 1 })
      .withHand("p1", [instance("p1-rage", "OP17-097")])
      .withBoard("p2", opponentBoard)
      .build();
  }

  it("flags an activation whose only selection finds nothing", () => {
    const observation = observe(rageTurn().state, "p1");
    expect(observation.opponent.board).toHaveLength(0);
    expect(activationOf(observation, "OP17-097").selectsNothing).toBe(true);
  });

  it("leaves the flag off once the selection can find something", () => {
    const observation = observe(
      rageTurn([character("p2-body", "OP17-012")]).state,
      "p1",
    );
    expect(
      activationOf(observation, "OP17-097").selectsNothing,
    ).toBeUndefined();
  });

  it("vetoes the flagged activation and nothing else", () => {
    const empty = observe(rageTurn().state, "p1");
    expect(vetoOf(empty, activationOf(empty, "OP17-097"))).toBeDefined();
    const occupied = observe(
      rageTurn([character("p2-body", "OP17-012")]).state,
      "p1",
    );
    expect(
      vetoOf(occupied, activationOf(occupied, "OP17-097")),
    ).toBeUndefined();
  });

  function bounceInto(opponentBoard: ReturnType<typeof character>[]) {
    return scenario()
      .decks(
        "(Blue) Rocks.D.Xebec - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-inert-bounce")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withDon("p1", { active: 6 })
      .withHand("p1", [instance("p1-bounce", "OP17-056")])
      .withBoard("p2", opponentBoard)
      .build();
  }

  it("flags a clause whose cost bound excludes every body on the board", () => {
    const observation = observe(
      bounceInto([character("p2-giant", "OP17-118")]).state,
      "p1",
    );
    expect(observation.opponent.board).toHaveLength(1);
    expect(activationOf(observation, "OP17-056").selectsNothing).toBe(true);
  });

  it("keeps it when a body is inside the cost bound", () => {
    const observation = observe(
      bounceInto([character("p2-small", "OP17-050")]).state,
      "p1",
    );
    expect(
      activationOf(observation, "OP17-056").selectsNothing,
    ).toBeUndefined();
  });

  function impactDial(options: { life: number }) {
    return (
      scenario()
        .decks(
          "(Black) Monkey.D.Luffy - Official Feature Deck",
          "(Red) Monkey.D.Luffy - Starter Deck 31",
        )
        .seed("format-inert-durable")
        .bareTable()
        .atTurn(1, { active: "p1" })
        .withDon("p1", { active: 2 })
        // Explicit Life cards required because bareTable() empties the deck.
        .withLife(
          "p1",
          Array.from({ length: options.life }, (_, index) =>
            instance(`p1-life-${index}`, "OP17-012"),
          ),
        )
        .withHand("p1", [instance("p1-other", "OP15-115")])
        .withBoard("p2", [])
        .build()
    );
  }

  it("leaves a clause alone while its other half still has a target", () => {
    const observation = observe(impactDial({ life: 3 }).state, "p1");
    expect(observation.cardFacts["OP15-115"]?.rules.clauses).toContain(
      "[Main]",
    );
    expect(
      activationOf(observation, "OP15-115").selectsNothing,
    ).toBeUndefined();
  });

  it("flags it once both halves have run out", () => {
    const observation = observe(impactDial({ life: 0 }).state, "p1");
    expect(activationOf(observation, "OP15-115").selectsNothing).toBe(true);
  });

  function kongGun(opponentBoard: ReturnType<typeof character>[]) {
    return scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-inert-kong")
      .bareTable()
      .atTurn(9, { active: "p1" })
      .withDon("p1", { active: 8 })
      .withHand("p1", [instance("p1-gun", "OP17-098")])
      .withBoard("p1", [character("p1-giant", "OP17-119")])
      .withBoard("p2", opponentBoard)
      .build();
  }

  it("flags the K.O. whose gate passes but whose targets are all too dear", () => {
    const observation = observe(
      kongGun([character("p2-big", "OP17-118")]).state,
      "p1",
    );
    expect(observation.self.board[0]?.currentCost).toBeGreaterThanOrEqual(12);
    expect(activationOf(observation, "OP17-098").selectsNothing).toBe(true);
  });

  it("keeps the K.O. once a body is in range", () => {
    const observation = observe(
      kongGun([character("p2-small", "OP17-050")]).state,
      "p1",
    );
    expect(
      activationOf(observation, "OP17-098").selectsNothing,
    ).toBeUndefined();
  });

  it("plays something else rather than burning the Event for nothing", async () => {
    const observation = observe(rageTurn().state, "p1");
    const action = await createRulesAgent(
      "(Black) Monkey.D.Luffy - Official Feature Deck",
    ).chooseAction(observation);
    expect(action.type).not.toBe("activate-main");
  });

  describe("a price in front of the payoff", () => {
    function aslTurn(opponentBoard: ReturnType<typeof character>[] = []) {
      return scenario()
        .decks(
          "(Red) Portgas.D.Ace - Official Feature Deck",
          "(Red) Monkey.D.Luffy - Starter Deck 31",
        )
        .seed("format-inert-asl")
        .bareTable()
        .atTurn(1, { active: "p1" })
        .withDon("p1", { active: 1 })
        .withBoard("p1", [character("p1-asl", "OP13-007")])
        .withBoard("p2", opponentBoard)
        .build();
    }

    it("flags the activation when the payoff behind the price finds nothing", () => {
      const observation = observe(aslTurn().state, "p1");
      expect(observation.opponent.board).toHaveLength(0);
      expect(
        observation.legalActions.some(
          (action) =>
            action.type === "attach-don" &&
            action.targetInstanceId === "p1-leader",
        ),
      ).toBe(true);
      expect(activationOf(observation, "OP13-007").selectsNothing).toBe(true);
    });

    it("leaves the flag off once there is a Character to debuff", () => {
      const observation = observe(
        aslTurn([character("p2-body", "OP17-012")]).state,
        "p1",
      );
      expect(
        activationOf(observation, "OP13-007").selectsNothing,
      ).toBeUndefined();
    });

    it("vetoes the flagged activation", () => {
      const empty = observe(aslTurn().state, "p1");
      expect(vetoOf(empty, activationOf(empty, "OP13-007"))).toBeDefined();
    });

    it("does not flag a price whose neighbour gives a rested DON!!", () => {
      const built = scenario()
        .decks(
          "(Red) Portgas.D.Ace - Official Feature Deck",
          "(Red) Monkey.D.Luffy - Starter Deck 31",
        )
        .seed("format-inert-camie")
        .bareTable()
        .atTurn(1, { active: "p1" })
        .withDon("p1", { rested: 1 })
        .withBoard("p1", [character("p1-camie", "EB03-015")])
        .build();
      const observation = observe(built.state, "p1");
      expect(observation.opponent.board).toHaveLength(0);
      expect(
        activationOf(observation, "EB03-015").selectsNothing,
      ).toBeUndefined();
    });

    it("does not flag a price whose neighbour draws", () => {
      const built = scenario()
        .decks(
          "(Red) Portgas.D.Ace - Official Feature Deck",
          "(Red) Monkey.D.Luffy - Starter Deck 31",
        )
        .seed("format-inert-mr3")
        .bareTable()
        .atTurn(1, { active: "p1" })
        .withDon("p1", { active: 1 })
        .withBoard("p1", [character("p1-mr3", "OP16-056")])
        .build();
      const observation = observe(built.state, "p1");
      expect(observation.opponent.board).toHaveLength(0);
      expect(
        activationOf(observation, "OP16-056").selectsNothing,
      ).toBeUndefined();
    });
  });
});

describe("don-reservation: the last payable DON!! and the ability it completes", () => {
  const lastPayableDon = (leaderAttached: number) =>
    scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("don-reservation-aura")
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withLife("p1", copies(3, "OP17-086", "life"))
      // Explicit Life cards required because bareTable() empties decks; rule gates on opponent > 1 Life.
      .withLife("p2", copies(4, "OP17-086", "opp-life"))
      .withBoard("p1", [character("saul", "OP17-089")])
      .withHand("p1", [instance("nami", "OP17-086")])
      .withDonDeck("p1", 9)
      .withDon("p1", { rested: 4, leaderAttached: leaderAttached })
      .build();

  const vetoFor = (
    observation: GameObservation,
    target: string,
  ): string | undefined => {
    const attach = observation.legalActions.find(
      (action) =>
        action.type === "attach-don" && action.targetInstanceId === target,
    );
    expect(attach).toBeDefined();
    return createDonReservationModule().veto?.(
      policyContext(observation),
      attach!,
    );
  };

  it("says nothing about the DON!! that completes the Leader's ability", () => {
    const observation = observe(lastPayableDon(0).state, "p1");
    expect(observation.self.activeDon).toBe(1);
    expect(tactics(observation).attachmentBlocksAllDevelopment).toBe(true);
    expect(vetoFor(observation, "p1-leader")).toBeUndefined();
  });

  it("still reserves the DON!! a Character would only rest for power", () => {
    const observation = observe(lastPayableDon(0).state, "p1");
    expect(vetoFor(observation, "saul")).toBeDefined();
  });

  it("reserves it for a Leader whose [DON!! xN] buys one unit", () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("don-reservation-single-unit")
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withLife("p1", copies(3, "ST31-002", "life"))
      .withLife("p2", copies(4, "ST31-002", "opp-life"))
      .withBoard("p1", [character("body", "ST31-002")])
      .withHand("p1", [instance("cheap", "OP17-084")])
      .withDonDeck("p1", 9)
      .withDon("p1", { rested: 4 })
      .build();
    const observation = observe(game.state, "p1");
    expect(observation.self.leader.cardNumber).toBe("ST21-001");
    expect(tactics(observation).needsDonForAbility("p1-leader")).toBe(true);
    expect(tactics(observation).attachmentBlocksAllDevelopment).toBe(true);
    expect(vetoFor(observation, "p1-leader")).toBeDefined();
  });

  it("reserves it again once the ability is already switched on", () => {
    const observation = observe(lastPayableDon(1).state, "p1");
    expect(observation.self.leader.attachedDon).toBe(1);
    expect(vetoFor(observation, "p1-leader")).toBeDefined();
  });
});

describe("dead ramp trigger detection", () => {
  function gammaKnifeFlip(donDeck: number) {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Purple) Enel - Official Feature Deck",
      )
      .seed("format-dead-ramp-trigger")
      .bareTable()
      .atTurn(9, { active: "p1" })
      .withDon("p2", { rested: 5, leaderAttached: 1 })
      .withDonDeck("p2", donDeck)
      .withBoard("p1", [
        character("p1-attacker", "OP11-003", { playedTurn: 1 }),
      ])
      .withLife("p2", [instance("p2-life-gamma", "OP05-077")])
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
    createDeadRampTriggerModule().veto?.(policyContext(observation), act);

  it("reports what activating the Trigger would add", () => {
    const observation = observe(gammaKnifeFlip(0).state, "p2");
    expect(activationOf(observation).ramps).toEqual({ active: 1, rested: 0 });
  });

  it("vetoes the activation only while the DON!! deck is empty", () => {
    const empty = observe(gammaKnifeFlip(0).state, "p2");
    expect(vetoOf(empty, activationOf(empty))).toBeDefined();
    const stocked = observe(gammaKnifeFlip(1).state, "p2");
    expect(vetoOf(stocked, activationOf(stocked))).toBeUndefined();
  });

  it("never flags the option that keeps the card", () => {
    const observation = observe(gammaKnifeFlip(0).state, "p2");
    const skip = observation.legalActions.find(
      (candidate) =>
        candidate.type === "resolve-trigger" && candidate.optionId === "skip",
    );
    expect(skip).toBeDefined();
    expect(skip).not.toHaveProperty("ramps");
    expect(vetoOf(observation, skip!)).toBeUndefined();
  });

  it("takes the Life card into hand instead, through the deck's own agent", async () => {
    const game = gammaKnifeFlip(0);
    const action = await createRulesAgent(
      "(Purple) Enel - Official Feature Deck",
    ).chooseAction(observe(game.state, "p2"));
    expect(action).toMatchObject({ type: "resolve-trigger", optionId: "skip" });

    game.submit(action);
    expect(game.state.players.p2.hand).toContainEqual(
      expect.objectContaining({ cardNumber: "OP05-077" }),
    );
  });

  it("still activates the Trigger when a DON!! is there to add", async () => {
    const game = gammaKnifeFlip(1);
    const action = await createRulesAgent(
      "(Purple) Enel - Official Feature Deck",
    ).chooseAction(observe(game.state, "p2"));
    expect(action).toMatchObject({
      type: "resolve-trigger",
      optionId: "activate",
    });
  });
});

describe("a [DON!! xN] the turn cannot reach", () => {
  const TURN_THREE_DON = 3;

  function yamatoTurn(activeDon: number) {
    return (
      scenario()
        .decks(
          "(Green/Yellow) Yamato - Official Feature Deck",
          "(Red) Monkey.D.Luffy - Starter Deck 31",
        )
        .seed("don-shortfall-yamato")
        .bareTable()
        .atTurn(3, { active: "p1" })
        .withBoard("p1", [character("yamato", "ST28-005")])
        // Opponent needs >3 Life so the Leader's [Activate: Main] stays locked and DON!! attachment is the live decision.
        .withLife("p1", copies(5, "ST28-005", "life"))
        .withLife("p2", copies(5, "ST31-002", "opp-life"))
        .withDonDeck("p1", 10 - activeDon)
        .withDon("p1", { rested: TURN_THREE_DON - activeDon })
        .build()
    );
  }

  it("reads the shortfall against what the turn can still spend", () => {
    const short = tactics(observe(yamatoTurn(1).state, "p1"));
    expect(short.needsDonForAbility("yamato")).toBe(true);
    expect(short.canCompleteDonAbility("yamato")).toBe(false);

    const enough = tactics(observe(yamatoTurn(2).state, "p1"));
    expect(enough.canCompleteDonAbility("yamato")).toBe(true);
  });

  it("vetoes the DON!! that cannot finish the count", () => {
    const observation = observe(yamatoTurn(1).state, "p1");
    const attachment = observation.legalActions.find(
      (action) =>
        action.type === "attach-don" && action.targetInstanceId === "yamato",
    );
    expect(attachment).toBeDefined();
    expect(
      createDeadAttachmentModule().veto?.(
        policyContext(observation),
        attachment!,
      ),
    ).toContain("buys no battle");
  });

  it("leaves the DON!! that does finish it alone", () => {
    const observation = observe(yamatoTurn(2).state, "p1");
    const attachment = observation.legalActions.find(
      (action) =>
        action.type === "attach-don" && action.targetInstanceId === "yamato",
    );
    expect(
      createDeadAttachmentModule().veto?.(
        policyContext(observation),
        attachment!,
      ),
    ).toBeUndefined();
  });

  it("puts the last DON!! on the Leader instead, through the deck's own agent", async () => {
    const game = yamatoTurn(1);
    const agent = createRulesAgent(
      "(Green/Yellow) Yamato - Official Feature Deck",
    );
    const attachments: string[] = [];
    for (let step = 0; step < 12; step += 1) {
      const observation = observe(game.state, "p1");
      if (observation.turnPlayer !== "p1") break;
      if (observation.legalActions.length === 0) break;
      const action = await agent.chooseAction(observation);
      if (action.type === "attach-don") {
        attachments.push(action.targetInstanceId);
      }
      if (action.type === "pass") break;
      game.submit(action);
    }

    expect(attachments).toEqual(["p1-leader"]);
  });
});
