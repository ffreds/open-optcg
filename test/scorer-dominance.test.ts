import { describe, expect, it } from "vitest";
import {
  currentPower,
  getLegalActions,
  observe,
} from "@one-piece-sim/engine-core";
import {
  isDebuffForADecidedBattle,
  isDoomedAttack,
  isLethalCounterPass,
  isNoOpActivation,
  isSpentLeaderOverride,
  isWastedCounter,
  prunedActions,
} from "@one-piece-sim/agents/scorer";
import { isAsideCounter } from "@one-piece-sim/agents/local";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  character,
  copies,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

function position(attacker: string, defenders: Parameters<typeof character>[]) {
  const game = scenario()
    .decks(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Green) Roronoa Zoro - Starter Deck 32",
    )
    .seed("scorer-dominance")
    .atTurn(5, { active: "p1" })
    .bareTable()
    .withBoard("p1", [character("attacker", attacker)])
    .withBoard(
      "p2",
      defenders.map((args) => character(...args)),
    )
    .build();
  return observe(game.state, "p1");
}

function attack(
  observation: GameObservation,
  attacker: string,
  target: string,
): LegalAction {
  const found = observation.legalActions.find(
    (action) =>
      action.type === "attack" &&
      action.attackerInstanceId === attacker &&
      action.targetInstanceId === target,
  );
  if (!found) throw new Error(`no attack ${attacker} -> ${target}`);
  return found;
}

describe("scorer dominance pruning", () => {
  it("prunes a vanilla Character swinging short of the opposing Leader", () => {
    const observation = position("ST31-003", []);
    const doomed = attack(observation, "attacker", "p2-leader");
    expect(doomed.type === "attack" && doomed.counterShortfall).toBe(0);
    expect(isDoomedAttack(doomed, observation)).toBe(true);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(doomed)),
    ).toBe(true);
  });

  it("keeps the Leader's sure-fail swing when opponent has no [On Your Opponent's Attack], and prunes it when they do", () => {
    const observation = position("ST31-003", [
      ["wall", "OP05-044", { rested: true }],
    ]);
    const leaderSwing = attack(observation, "p1-leader", "wall");
    expect(leaderSwing.type === "attack" && leaderSwing.counterShortfall).toBe(
      0,
    );
    expect(isDoomedAttack(leaderSwing, observation)).toBe(false);

    const withReaction = position("ST31-003", [
      ["wall", "OP05-044", { rested: true }],
      ["luffy", "OP16-015"],
    ]);
    const doomedLeaderSwing = attack(withReaction, "p1-leader", "wall");
    expect(
      doomedLeaderSwing.type === "attack" && doomedLeaderSwing.counterShortfall,
    ).toBe(0);
    expect(isDoomedAttack(doomedLeaderSwing, withReaction)).toBe(true);
  });

  it("keeps a short swing whose rest triggers something (ST32-003 draws, OP14-027 rests)", () => {
    const observation = position("ST32-003", [
      ["wall", "OP05-044", { rested: true }],
    ]);
    const swing = attack(observation, "attacker", "wall");
    expect(swing.type === "attack" && swing.counterShortfall).toBe(0);
    expect(isDoomedAttack(swing, observation)).toBe(false);

    const shanksObs = position("OP14-027", [
      ["wall", "OP05-044", { rested: true }],
    ]);
    const shanksSwing = attack(shanksObs, "attacker", "wall");
    expect(shanksSwing.type === "attack" && shanksSwing.counterShortfall).toBe(
      0,
    );
    expect(isDoomedAttack(shanksSwing, shanksObs)).toBe(false);
  });

  it("prunes a [Your Turn] [On Play] Character (OP17-114) whose rest triggers nothing", () => {
    const observation = position("OP17-114", []);
    const doomed = attack(observation, "attacker", "p2-leader");
    expect(doomed.type === "attack" && doomed.counterShortfall).toBe(0);
    expect(isDoomedAttack(doomed, observation)).toBe(true);
  });

  it("keeps an attack that lands", () => {
    const observation = position("ST32-003", []);
    expect(
      isDoomedAttack(attack(observation, "attacker", "p2-leader"), observation),
    ).toBe(false);
  });

  it("never prunes every offered action", () => {
    const observation = position("ST31-003", []);
    expect(prunedActions(observation).size).toBeLessThan(
      observation.legalActions.length,
    );
  });
});

function counterStep(hand: string[]) {
  const game = scenario()
    .decks(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Green) Roronoa Zoro - Starter Deck 32",
    )
    .seed("scorer-dominance-counter")
    .atTurn(5, { active: "p1" })
    .bareTable()
    .withDeckTop("p2", copies(2, "ST32-004", "p2d"))
    .withLife("p2", 2)
    .withBoard("p1", [character("attacker", "ST31-002")])
    .withBoard("p2", [character("target", "ST32-001", { rested: true })])
    .withHand(
      "p2",
      hand.map((cardNumber, index) => instance(`c${index}`, cardNumber)),
    )
    .build();
  game.play({ type: "attack", attackerInstanceId: "attacker" });
  if (game.state.phase === "block") game.play({ type: "pass" });
  const observation = observe(game.state, "p2");
  expect(observation.activeBattle?.counterShortfall).toBe(1001);
  return observation;
}

function counters(observation: GameObservation): LegalAction[] {
  return observation.legalActions.filter(
    (action) => action.type === "counter" && !isAsideCounter(action),
  );
}

function prunedOwn(observation: GameObservation): Set<number> {
  return new Set(
    [...prunedActions(observation)].filter(
      (index) => !isAsideCounter(observation.legalActions[index]!),
    ),
  );
}

describe("scorer dominance pruning: Counters", () => {
  it("prunes every Counter when the whole hand falls short of the save", () => {
    const observation = counterStep(["ST32-004"]);
    const offered = counters(observation);
    expect(offered).toHaveLength(1);
    for (const counter of offered) {
      expect(isWastedCounter(counter, observation)).toBe(true);
    }
    const pruned = prunedActions(observation);
    expect(prunedOwn(observation).size).toBe(1);
    expect(
      observation.legalActions.filter((_, index) => !pruned.has(index)),
    ).toEqual([expect.objectContaining({ type: "pass" })]);
  });

  it("keeps Counters that save together, though none saves alone", () => {
    const observation = counterStep(["ST32-004", "ST32-001"]);
    for (const counter of counters(observation)) {
      expect(isWastedCounter(counter, observation)).toBe(false);
    }
    expect(prunedOwn(observation).size).toBe(0);
  });
});

describe("ST26-005's DON!! −2 once the Leader is already 7000", () => {
  function secondPayment(board: Parameters<typeof character>[] = []) {
    const game = scenario()
      .decks(
        "(Purple/Black) Monkey.D.Luffy - Starter Deck 26",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("scorer-dominance-st26")
      .atTurn(11, { active: "p1" })
      .withBoard("p1", [
        character("attacker", "ST26-005", { playedTurn: 1, rested: false }),
        ...board.map((args) => character(...args)),
      ])
      .withHand("p1", [instance("second", "ST26-005")])
      .build();
    const apply = () => {
      const offer = getLegalActions(game.state, game.state.activePlayer).find(
        (action) =>
          action.type === "resolve-effect" && action.optionId === "apply",
      );
      return offer ? observe(game.state, game.state.activePlayer) : null;
    };
    game.play({ type: "attack", attackerInstanceId: "attacker" });
    const before = apply();
    game.play({ type: "resolve-effect", optionId: "apply" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
    const canPlay = () =>
      getLegalActions(game.state, "p1").some(
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "second",
      );
    while (!canPlay()) game.pass();
    game.play({ type: "play-card", cardNumber: "ST26-005" });
    return { before: before!, after: apply()! };
  }
  const payment = (observation: GameObservation): LegalAction =>
    observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.option.kind === "confirm" &&
        action.option.choice === "apply",
    )!;

  it("keeps the first payment, which makes the Leader 7000", () => {
    const { before } = secondPayment();
    expect(before.self.leader.basePower).toBeUndefined();
    expect(isSpentLeaderOverride(payment(before), before)).toBe(false);
  });

  it("prunes the second, which changes nothing and loses two DON!!", () => {
    const { after } = secondPayment();
    expect(after.self.leader.basePower).toBe(7000);
    const index = after.legalActions.indexOf(payment(after));
    expect(isSpentLeaderOverride(payment(after), after)).toBe(true);
    expect(prunedActions(after).has(index)).toBe(true);
  });

  it("keeps it while a Character that answers a DON!! return is on the board", () => {
    const { after } = secondPayment([["kamazo", "OP06-076"]]);
    expect(isSpentLeaderOverride(payment(after), after)).toBe(false);
  });
});

function secondLuffyPayment(options: {
  hand?: string[];
  opponentBoard?: string[];
  donDeck?: number;
}) {
  const game = scenario()
    .decks(
      "(Purple/Black) Monkey.D.Luffy - Starter Deck 26",
      "(Green) Roronoa Zoro - Starter Deck 32",
    )
    .seed("scorer-dominance-luffy")
    .atTurn(11, { active: "p1" })
    .bareTable()
    .withBoard("p1", [
      character("luffy-a", "ST26-005", { playedTurn: 1 }),
      character("luffy-b", "ST26-005", { playedTurn: 1 }),
    ])
    .withBoard("p2", [
      character("wall-a", "OP05-044", { rested: true }),
      character("wall-b", "OP05-044", { rested: true }),
      ...(options.opponentBoard ?? []).map((cardNumber, index) =>
        character(`seen-${String(index)}`, cardNumber, { rested: true }),
      ),
    ])
    .withHand(
      "p1",
      (options.hand ?? []).map((cardNumber, index) =>
        instance(`h${String(index)}`, cardNumber),
      ),
    )
    .withDonDeck("p1", options.donDeck ?? 4)
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "luffy-a",
    targetInstanceId: "wall-a",
  });
  const first = observe(game.state, "p1");
  game.play({ type: "resolve-effect", optionId: "apply" });
  finishBattle(game);
  game.play({
    type: "attack",
    attackerInstanceId: "luffy-b",
    targetInstanceId: "wall-b",
  });
  return { game, first, second: observe(game.state, "p1") };
}

function finishBattle(game: Game) {
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
  while (game.state.phase !== "main") game.play({ type: "pass" });
}

function payment(observation: GameObservation): LegalAction {
  const found = observation.legalActions.find(
    (action) =>
      action.type === "resolve-effect" &&
      action.sourceCardNumber === "ST26-005" &&
      action.option.kind === "confirm",
  );
  if (!found) throw new Error("no ST26-005 payment offered");
  return found;
}

describe("ST26-005's DON!! −2 kept where the return still buys something", () => {
  it("buys nothing in the engine: the Leader ends where declining leaves it", () => {
    const paid = secondLuffyPayment({}).game;
    paid.play({ type: "resolve-effect", optionId: "apply" });
    finishBattle(paid);
    const declined = secondLuffyPayment({}).game;
    declined.play({ type: "resolve-effect", optionId: "skip" });
    finishBattle(declined);
    const leader = (game: Game) => observe(game.state, "p1").self.leader;
    const fieldDon = (game: Game) => {
      const self = observe(game.state, "p1").self;
      return self.activeDon + self.restedDon;
    };
    expect(leader(paid).basePower).toBe(leader(declined).basePower);
    expect(leader(paid).currentPower).toBe(leader(declined).currentPower);
    expect(fieldDon(paid)).toBe(fieldDon(declined) - 2);
  });

  it("keeps it while a ramp in hand would draw from the refilled DON!! deck", () => {
    const { second } = secondLuffyPayment({ hand: ["OP09-075"], donDeck: 0 });
    expect(isSpentLeaderOverride(payment(second), second)).toBe(false);
  });

  it("prunes it while that ramp's DON!! deck already holds what it adds", () => {
    const { second } = secondLuffyPayment({ hand: ["OP09-075"], donDeck: 1 });
    expect(isSpentLeaderOverride(payment(second), second)).toBe(true);
  });

  it("prunes it beside ramps that pay DON!! −N, and a reaction still in hand", () => {
    const { second } = secondLuffyPayment({
      hand: ["OP09-076", "ST26-003", "OP17-062"],
      donDeck: 0,
    });
    expect(isSpentLeaderOverride(payment(second), second)).toBe(true);
  });

  it("keeps it while an opposing card reads the payer's DON!! count", () => {
    const { second } = secondLuffyPayment({ opponentBoard: ["EB02-061"] });
    expect(isSpentLeaderOverride(payment(second), second)).toBe(false);
  });
});

describe("OP17-058's −2000 on a battle it cannot change", () => {
  function kaidoDefends(
    attacker: string,
    options: {
      hand?: Parameters<typeof instance>[];
      board?: Parameters<typeof character>[];
    } = {},
  ): Game {
    const game = scenario()
      .decks(
        "(Purple) Kaido - Official Feature Deck",
        "(Red) Portgas.D.Ace - Official Feature Deck",
      )
      .seed("scorer-dominance-kaido")
      .bareTable()
      .atTurn(6, { active: "p2" })
      .withLife("p1", copies(2, "OP17-075", "p1-life"))
      .withLife("p2", copies(4, "OP16-015", "p2-life"))
      .withHand(
        "p1",
        (options.hand ?? []).map((args) => instance(...args)),
      )
      .withBoard(
        "p1",
        (options.board ?? []).map((args) => character(...args)),
      )
      .withBoard("p2", [
        character("luffy", "OP16-015", { playedTurn: 4 }),
        character("newgate", "OP16-003", { playedTurn: 4 }),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: attacker,
      targetInstanceId: "p1-leader",
    });
    return game;
  }

  function payment(observation: GameObservation): LegalAction {
    const found = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === "OP17-058" &&
        action.option.kind === "confirm" &&
        action.option.choice === "apply",
    );
    if (!found) throw new Error("no OP17-058 payment offered");
    return found;
  }

  const pruned = (game: Game): boolean => {
    const observation = observe(game.state, "p1");
    const pay = payment(observation);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(pay)),
    ).toBe(isDebuffForADecidedBattle(pay, observation));
    return isDebuffForADecidedBattle(pay, observation);
  };

  it("prunes it when the attack lands after −2000 and the hand is empty", () => {
    expect(
      observe(kaidoDefends("newgate").state, "p1").activeBattle,
    ).toMatchObject({ attackPower: 10000, targetPower: 5000 });
    expect(pruned(kaidoDefends("newgate"))).toBe(true);
  });

  it("is offered again on the next attack once declined", () => {
    const game = kaidoDefends("newgate");
    game.play({ type: "resolve-effect", optionId: "skip" });
    game.pass();
    game.pass();
    game.play({
      type: "attack",
      attackerInstanceId: "luffy",
      targetInstanceId: "p1-leader",
    });
    const observation = observe(game.state, "p1");
    expect(isDebuffForADecidedBattle(payment(observation), observation)).toBe(
      false,
    );
  });

  it("prunes it against the opposing Leader, which it cannot target", () => {
    expect(
      pruned(kaidoDefends("p2-leader", { hand: [["hawkins", "OP17-073"]] })),
    ).toBe(true);
  });

  it("keeps it when −2000 alone stops the attack", () => {
    expect(pruned(kaidoDefends("luffy"))).toBe(false);
  });

  it("keeps it when −2000 brings the attack within the hand's Counters", () => {
    const game = kaidoDefends("newgate", {
      hand: [
        ["hawkins-a", "OP17-073"],
        ["hawkins-b", "OP17-073"],
      ],
    });
    const hand = observe(game.state, "p1").self.hand;
    expect(hand.map((card) => card.currentCounter)).toEqual([2000, 2000]);
    expect(pruned(game)).toBe(false);
  });

  it("keeps it beside an active Blocker", () => {
    expect(
      pruned(kaidoDefends("newgate", { board: [["wall", "OP12-118"]] })),
    ).toBe(false);
  });
});

describe("a [When Attacking] gated on the attacker's power", () => {
  function gated(given: number) {
    const game = scenario()
      .decks(
        "(Red) Trafalgar Law - TCGplayer EB-05 Heroines Vol.2",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("scorer-dominance-gated")
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withLeader("p1", "OP14-001")
      .withBoard("p1", [
        character("urouge", "OP14-002"),
        character("luffy", "OP14-013"),
      ])
      .withBoard("p2", [character("wall", "OP05-044", { rested: true })])
      .withDeckTop("p1", copies(3, "ST31-003", "p1-deck"))
      .withGivenDon("p1", "urouge", given)
      .build();
    return { game, observation: observe(game.state, "p1") };
  }

  it("prunes the swing whose gate is unmet: 4000 into a 5000 Leader", () => {
    const { game, observation } = gated(2);
    const swing = attack(observation, "urouge", "p2-leader");
    expect(swing).toMatchObject({
      counterShortfall: 0,
      attackPower: 4000,
      whenAttackingInert: true,
    });
    expect(isDoomedAttack(swing, observation)).toBe(true);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(swing)),
    ).toBe(true);
    const before = game.state.players.p1.hand.length;
    game.play({
      type: "attack",
      attackerInstanceId: "urouge",
      targetInstanceId: "p2-leader",
    });
    expect(game.state.players.p1.hand).toHaveLength(before);
    expect(game.state.pendingEffect).toBeNull();
  });

  it("keeps the swing whose gate is met, though the attack still fails", () => {
    const { game, observation } = gated(3);
    const swing = attack(observation, "urouge", "wall");
    expect(swing).toMatchObject({ counterShortfall: 0, attackPower: 5000 });
    expect(swing).not.toHaveProperty("whenAttackingInert");
    expect(isDoomedAttack(swing, observation)).toBe(false);
    const before = game.state.players.p1.hand.length;
    game.play({
      type: "attack",
      attackerInstanceId: "urouge",
      targetInstanceId: "wall",
    });
    expect(game.state.players.p1.hand).toHaveLength(before + 1);
  });

  it("keeps an unconditional [When Attacking] (OP14-013's −1000)", () => {
    const { observation } = gated(0);
    const swing = attack(observation, "luffy", "wall");
    expect(swing.type === "attack" && swing.counterShortfall).toBe(0);
    expect(swing).not.toHaveProperty("whenAttackingInert");
    expect(isDoomedAttack(swing, observation)).toBe(false);
  });
});

describe("OP14-001 Trafalgar Law's swap when no pairing changes anything", () => {
  function lawBoard(board: Parameters<typeof character>[]) {
    const game = scenario()
      .decks(
        "(Red) Trafalgar Law - TCGplayer EB-05 Heroines Vol.2",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("scorer-dominance-swap")
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withLeader("p1", "OP14-001")
      .withBoard(
        "p1",
        board.map((args) => character(...args)),
      )
      .build();
    const observation = observe(game.state, "p1");
    const swap = observation.legalActions.find(
      (action) =>
        action.type === "activate-main" &&
        action.sourceInstanceId === "p1-leader",
    );
    if (!swap) throw new Error("the Leader swap is not offered");
    return { game, observation, swap };
  }

  it("prunes it when every eligible Character shares one base power", () => {
    const { game, observation, swap } = lawBoard([
      ["urouge", "OP14-002"],
      ["shachi", "OP14-006"],
      ["bepo", "OP14-012"],
    ]);
    expect(swap).toMatchObject({ changesNothing: true });
    expect(isNoOpActivation(swap)).toBe(true);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(swap)),
    ).toBe(true);
    game.submit(swap);
    game.play({ type: "resolve-effect", optionId: "urouge" });
    game.play({ type: "resolve-effect", optionId: "shachi" });
    for (const id of ["urouge", "shachi", "bepo"]) {
      expect(currentPower(game.state, "p1", id)).toBe(2000);
    }
  });

  it("keeps it when a pairing moves power: Urouge for OP14-009 Law", () => {
    const { observation, swap } = lawBoard([
      ["urouge", "OP14-002"],
      ["law", "OP14-009"],
    ]);
    expect(swap).not.toHaveProperty("changesNothing");
    expect(isNoOpActivation(swap)).toBe(false);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(swap)),
    ).toBe(false);
  });

  it("keeps it when a 0-power body is among equals: OP14-013 Luffy", () => {
    const { swap } = lawBoard([
      ["urouge", "OP14-002"],
      ["shachi", "OP14-006"],
      ["luffy", "OP14-013"],
    ]);
    expect(isNoOpActivation(swap)).toBe(false);
  });
});

describe("scorer dominance pruning: 0-Life lethal Counter pass", () => {
  function leaderCounterPosition(options: {
    life: number;
    hand: string[];
    board?: Parameters<typeof character>[];
    negateId?: string;
    attackDon?: number;
  }) {
    let builder = scenario()
      .decks(
        "(Green) Roronoa Zoro - Starter Deck 32",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("scorer-dominance-0life-pass")
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withDeckTop("p1", copies(10, "ST32-004", "p1d"))
      .withDeckTop("p2", copies(10, "ST31-003", "p2d"))
      .withLife("p1", 3)
      .withLife("p2", options.life)
      .withGivenDon("p1", "p1-leader", options.attackDon ?? 2)
      .withBoard(
        "p2",
        (options.board ?? []).map((args) => character(...args)),
      )
      .withHand(
        "p2",
        options.hand.map((c, i) => instance(`h${String(i)}`, c)),
      );
    if (options.negateId) builder = builder.withNegated(options.negateId);
    const game = builder.build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    if (game.state.phase === "block") game.play({ type: "pass" });
    const observation = observe(game.state, "p2");
    const pass = observation.legalActions.find((a) => a.type === "pass")!;
    return { game, observation, pass };
  }

  it("prunes pass on 0 Life across both steps of a 2-card Character Counter save", () => {
    const { game, observation, pass } = leaderCounterPosition({
      life: 0,
      hand: ["ST21-002", "ST21-003"],
    });
    expect(isLethalCounterPass(pass, observation)).toBe(true);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(pass)),
    ).toBe(true);

    const doomed = leaderCounterPosition({
      life: 0,
      hand: ["ST21-002", "ST21-003"],
    });
    doomed.game.submit(doomed.pass);
    expect(doomed.game.state.phase).toBe("finished");
    expect(doomed.game.state.winner).toBe("p1");

    game.play({ type: "counter", cardInstanceId: "h0" });
    const step2 = observe(game.state, "p2");
    const pass2 = step2.legalActions.find((a) => a.type === "pass")!;
    expect(isLethalCounterPass(pass2, step2)).toBe(true);
    expect(prunedActions(step2).has(step2.legalActions.indexOf(pass2))).toBe(
      true,
    );
    game.play({ type: "counter", cardInstanceId: "h1" });
    game.play({ type: "pass" });
    expect(game.state.phase).toBe("main");
    expect(game.state.winner).toBeNull();
  });

  it("prunes pass on 0 Life when a single legal [Counter] Event stops the hit", () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Blue) Rocks.D.Xebec - Official Feature Deck",
      )
      .seed("scorer-dominance-0life-event")
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withDeckTop("p1", copies(10, "ST31-003", "p1d"))
      .withDeckTop("p2", copies(10, "OP17-054", "p2d"))
      .withLife("p1", 2)
      .withLife("p2", 0)
      .withGivenDon("p1", "p1-leader", 1)
      .withHand("p2", [instance("ev", "OP17-055")])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    if (game.state.phase === "block") game.play({ type: "pass" });
    const observation = observe(game.state, "p2");
    const pass = observation.legalActions.find((a) => a.type === "pass")!;
    expect(isLethalCounterPass(pass, observation)).toBe(true);
    expect(
      prunedActions(observation).has(observation.legalActions.indexOf(pass)),
    ).toBe(true);
  });

  it("keeps pass when Life > 0, when shortfall is unreachable, or when EB05-052 Gloriosa can replace the damage", () => {
    const withLife = leaderCounterPosition({
      life: 1,
      hand: ["ST21-002", "ST21-003"],
    });
    expect(isLethalCounterPass(withLife.pass, withLife.observation)).toBe(
      false,
    );

    const unreachable = leaderCounterPosition({
      life: 0,
      hand: ["ST21-002"],
    });
    expect(isLethalCounterPass(unreachable.pass, unreachable.observation)).toBe(
      false,
    );

    const protectedBoard = leaderCounterPosition({
      life: 0,
      hand: ["ST21-002", "ST21-003"],
      board: [["gloriosa", "EB05-052"]],
    });
    expect(
      isLethalCounterPass(protectedBoard.pass, protectedBoard.observation),
    ).toBe(false);
    protectedBoard.game.submit(protectedBoard.pass);
    expect(protectedBoard.game.state.phase).not.toBe("finished");

    const negatedProtector = leaderCounterPosition({
      life: 0,
      hand: ["ST21-002", "ST21-003"],
      board: [["gloriosa", "EB05-052"]],
      negateId: "gloriosa",
    });
    expect(
      isLethalCounterPass(negatedProtector.pass, negatedProtector.observation),
    ).toBe(true);
  });
});
