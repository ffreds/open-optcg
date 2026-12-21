import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, instance, scenario } from "./support/index.js";

const KRIEG = "(Red/Green) Krieg - Official Feature Deck";
// Katakuri has no matchup policy module that intercepts ahead of this deck's rules.
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP15-001";

async function chosen(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

async function decided(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  const action = await agent.chooseAction(observe(game.state, "p1"));
  return { action, moduleId: agent.lastDecision?.moduleId };
}

async function playOutTurn(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
) {
  const agent = new RegistryRulesAgent(LEADER);
  for (let step = 0; step < 20; step += 1) {
    const action = await agent.chooseAction(observe(game.state, "p1"));
    if (action.type === "pass" || action.type === "attack") return;
    game.submit(action);
  }
  throw new Error("turn did not end");
}

// Turn 12 with p2 active is required to enable OP15-011 Pearl's opponent's-turn [Blocker] and +2000.
const leaderUnderAttack = (
  seed: string,
  defender: string,
  defenderCard: string,
  attackerCard: string,
  hand: readonly string[] = ["OP15-028", "OP15-011"],
  life = 2,
) => {
  const game = scenario()
    .decks(KRIEG, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .bareTable()
    .withBoard("p1", [character(defender, defenderCard)])
    .withHand(
      "p1",
      hand.map((cardNumber, index) =>
        instance(`counter-${index + 1}`, cardNumber),
      ),
    )
    .withBoard("p2", [character("attacker", attackerCard)])
    .withLife(
      "p1",
      [
        instance("life-1", "OP15-009"),
        instance("life-2", "OP15-009"),
        instance("life-3", "OP15-009"),
      ].slice(0, life),
    )
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "attacker",
    targetInstanceId: "p1-leader",
  });
  return game;
};

describe("Krieg spends a card on the body that keeps paying", () => {
  const morganUnderAttack = (seed: string) => {
    const game = scenario()
      .decks(KRIEG, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withBoard("p1", [character("morgan", "OP15-017", { rested: true })])
      .withHand("p1", [instance("counter", "OP15-011")])
      .withBoard("p2", [character("attacker", "OP15-003")])
      .withLife("p1", [
        instance("life-1", "OP15-009"),
        instance("life-2", "OP15-009"),
        instance("life-3", "OP15-009"),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "morgan",
    });
    while (game.state.phase === "block") game.pass();
    return game;
  };

  it("counters to keep Morgan on the field", async () => {
    const game = morganUnderAttack("krieg-counter-morgan");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
  });

  it("lets the same body die once the rule is off", async () => {
    const game = morganUnderAttack("krieg-counter-morgan-off");

    const action = await chosen(game, ["op15-krieg-counter"]);
    expect(action.type).toBe("pass");
  });

  it("does not spend a card on a body that pays as it dies", async () => {
    const game = scenario()
      .decks(KRIEG, OPPONENT)
      .seed("krieg-counter-arlong")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withBoard("p1", [character("arlong", "OP15-023", { rested: true })])
      .withHand("p1", [instance("counter", "OP15-011")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withLife("p1", [
        instance("life-1", "OP15-009"),
        instance("life-2", "OP15-009"),
        instance("life-3", "OP15-009"),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "arlong",
    });
    while (game.state.phase === "block") game.pass();

    const action = await chosen(game);
    expect(action.type).toBe("pass");
  });
});

describe("Krieg holds a gift the opponent's cost area cannot pay", () => {
  const emptyBoard = (seed: string, hand: readonly string[] = ["OP15-015"]) =>
    scenario()
      .decks(KRIEG, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand(
        "p1",
        hand.map((cardNumber, index) =>
          instance(`held-${index + 1}`, cardNumber),
        ),
      )
      .withDon("p1", { rested: 9 })
      .build();

  it("does not play Higuma into an empty board", async () => {
    const game = emptyBoard("krieg-higuma-empty");
    expect(game.state.players.p1.activeDon).toHaveLength(1);

    const action = await chosen(game);
    expect(action.type).not.toBe("play-card");
  });

  it("plays it once the rule is off", async () => {
    const action = await chosen(emptyBoard("krieg-higuma-empty-off"), [
      "op15-krieg-dead-gift",
    ]);
    expect(action.type).toBe("play-card");
  });

  it("prefers the 2000 body over Higuma in the same cost band", async () => {
    const game = emptyBoard("krieg-higuma-band", ["OP15-015", "OP15-009"]);

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("held-2");
  });

  it("plays Higuma once their cost area can pay the gift", async () => {
    const game = scenario()
      .decks(KRIEG, OPPONENT)
      .seed("krieg-higuma-live")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("higuma", "OP15-015")])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withDon("p1", { rested: 9 })
      .withDon("p2", { rested: 1 })
      .build();

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("higuma");
  });

  const emptyCostArea = (seed: string) =>
    scenario()
      .decks(KRIEG, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withBoard("p1", [character("jango", "OP15-026")])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withGivenDon("p2", "victim", 1)
      .build();

  it("keeps Jango when there is no rested DON!! of theirs to move", async () => {
    const action = await chosen(emptyCostArea("krieg-jango-empty-area"));
    expect(action.type).not.toBe("activate-main");
  });

  it("trashes it for nothing once the rule is off", async () => {
    const action = await chosen(emptyCostArea("krieg-jango-empty-area-off"), [
      "op15-krieg-dead-gift",
    ]);
    expect(action.type).toBe("activate-main");
  });
});

describe("Krieg keeps Jango until the gift can be cashed", () => {
  const firstTurn = (seed: string) =>
    scenario()
      .decks(KRIEG, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withBoard("p1", [character("jango", "OP15-026")])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withDon("p2", { rested: 1 })
      .build();

  it("declines the activation with nothing on their board to finish", async () => {
    const action = await chosen(firstTurn("krieg-jango-fresh"));
    expect(action.type).not.toBe("activate-main");
  });

  it("trashes it once a body is one DON!! short of the rest", async () => {
    const game = scenario()
      .decks(KRIEG, OPPONENT)
      .seed("krieg-jango-loaded")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withBoard("p1", [character("jango", "OP15-026")])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withGivenDon("p2", "victim", 1)
      .withDon("p2", { rested: 1 })
      .build();

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
  });

  it("takes it on the empty board once the rule is off", async () => {
    const action = await chosen(firstTurn("krieg-jango-off"), [
      "op15-krieg-jango",
    ]);
    expect(action.type).toBe("activate-main");
  });
});

describe("Krieg keeps a DON!! under its Leader for the opponent's turn", () => {
  const spareDon = (seed: string) =>
    scenario()
      .decks(KRIEG, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("pearl", "OP15-011")])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withDon("p1", { rested: 5 })
      .build();

  it("attaches to the Leader before developing", async () => {
    const game = spareDon("krieg-aura-first");
    expect(game.state.players.p1.activeDon).toHaveLength(5);

    const action = await chosen(game);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("p1-leader");
  });

  it("develops first once the rule is off", async () => {
    const action = await chosen(spareDon("krieg-aura-off"), [
      "op15-krieg-aura",
    ]);
    expect(action.type).toBe("play-card");
  });

  it("does not let a cheap Event spend the DON!! it is reserving", async () => {
    const game = scenario()
      .decks(KRIEG, OPPONENT)
      .seed("krieg-aura-event")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("search", "OP15-037"),
        instance("arlong", "OP15-023"),
      ])
      // Non-empty deck required after bareTable() so the format rule does not decline the Event ahead of Krieg's rule.
      .withDeckTop("p1", [
        instance("deck-1", "OP15-009"),
        instance("deck-2", "OP15-017"),
        instance("deck-3", "OP15-011"),
        instance("deck-4", "OP15-025"),
      ])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withDon("p1", { rested: 5 })
      .build();

    expect(game.state.players.p1.activeDon).toHaveLength(5);

    // Plays out the turn instead of checking the first action because the Leader's free activation legitimately goes first.
    await playOutTurn(game);
    const after = observe(game.state, "p1");
    expect(after.self.leader.attachedDon).toBe(1);
    expect(after.self.board.map((card) => card.cardNumber)).toContain(
      "OP15-023",
    );
  });

  it("does not buy the aura with the DON!! the body needs", async () => {
    const game = scenario()
      .decks(KRIEG, OPPONENT)
      .seed("krieg-aura-headroom")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("arlong", "OP15-023")])
      .withBoard("p2", [character("victim", "ST32-004")])
      .withDon("p1", { rested: 6 })
      .build();

    expect(game.state.players.p1.activeDon).toHaveLength(4);
    const action = await chosen(game);
    expect(action.type).toBe("play-card");
  });
});

describe("Krieg leads with Jango among its 1-cost bodies", () => {
  const oneCostBand = (seed: string) =>
    scenario()
      .decks(KRIEG, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("koby", "OP15-009"),
        instance("jango", "OP15-026"),
      ])
      .withDon("p1", { rested: 9 })
      .build();

  it("plays the searcher rather than the other 2000", async () => {
    const game = oneCostBand("krieg-jango-first");
    expect(game.state.players.p1.activeDon).toHaveLength(1);

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("jango");
  });

  it("takes hand order once the rule is off", async () => {
    const action = await chosen(oneCostBand("krieg-jango-first-off"), [
      "op15-krieg-jango-first",
    ]);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("koby");
  });
});

describe("Krieg blocks when the block is cheaper than the pass", () => {
  const pearlOffered = (seed: string) =>
    leaderUnderAttack(seed, "pearl", "OP15-011", "OP15-025", [
      "OP15-028",
      "OP15-011",
    ]);

  it("spends the body whose K.O. is its own payoff", async () => {
    const game = pearlOffered("krieg-block-pearl");
    expect(game.state.phase).toBe("block");

    const { action, moduleId } = await decided(game);
    expect(action.type).toBe("block");
    expect(moduleId).toBe("block-payoff-ko");
  });

  it("keeps it and pays two cards once the rule is off", async () => {
    const { action } = await decided(pearlOffered("krieg-block-pearl-off"), [
      "block-payoff-ko",
    ]);
    expect(action.type).toBe("pass");
  });

  it("blocks with a protected body when that cuts the Counter bill", async () => {
    const game = leaderUnderAttack(
      "krieg-block-morgan",
      "morgan",
      "OP15-017",
      "OP15-003",
      ["OP15-011", "OP15-011"],
    );

    const { action, moduleId } = await decided(game);
    expect(action.type).toBe("block");
    expect(moduleId).toBe("block-discount");
  });

  it("leaves a body that is neither protected nor a payoff alone", async () => {
    const game = leaderUnderAttack(
      "krieg-block-pincers",
      "pincers",
      "OP15-013",
      "OP15-003",
    );

    const { action, moduleId } = await decided(game);
    expect(moduleId).not.toBe("block-discount");
    expect(action.type).toBe("pass");
  });

  it("stays out of a block the body survives", async () => {
    const game = leaderUnderAttack(
      "krieg-block-survivor",
      "pearl",
      "OP15-011",
      "OP15-023",
    );

    const { moduleId } = await decided(game);
    expect(moduleId).not.toBe("block-payoff-ko");
  });
});
