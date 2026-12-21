import { describe, expect, it } from "vitest";
import {
  applyAction,
  getLegalActions,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import { St34RulesAgent } from "@one-piece-sim/agents/local";
import { character, instance, scenario } from "./support/index.js";

describe("ST34 sizes the Leader's swing before taking it", () => {
  const table = (leaderDon: number) => {
    const build = scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Blue) Kuzan - Starter Deck 33",
      )
      .seed(`st34-leader-don-${leaderDon}`)
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withLife("p2", 2);
    return (
      leaderDon > 0 ? build.withGivenDon("p1", "p1-leader", leaderDon) : build
    ).build();
  };

  it("attaches DON!! to Katakuri while the swing is still one Counter card wide", async () => {
    const game = table(0);

    const action = await new St34RulesAgent().chooseAction(
      observe(game.state, "p1"),
    );

    expect(action).toMatchObject({
      type: "attach-don",
      targetInstanceId: "p1-leader",
    });
  });

  it("swings once the Leader is 2000 clear of the opposing Leader", async () => {
    const game = table(2);

    const action = await new St34RulesAgent().chooseAction(
      observe(game.state, "p1"),
    );

    expect(action).toMatchObject({
      type: "attack",
      attackerInstanceId: "p1-leader",
    });
  });
});

describe("ST34 buys the Leader's +1000 when it changes the battle", () => {
  function underAttack(attackerDon: number): GameState {
    const build = scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Blue) Kuzan - Starter Deck 33",
      )
      .seed(`st34-leader-defence-${attackerDon}`)
      .atTurn(6, { active: "p2" })
      .bareTable()
      .withLife("p1", 3);
    const game = (
      attackerDon > 0
        ? build.withGivenDon("p2", "p2-leader", attackerDon)
        : build
    ).build();
    const attack = getLegalActions(game.state, "p2").find(
      (action) =>
        action.type === "attack" &&
        action.attackerInstanceId === "p2-leader" &&
        action.targetInstanceId === "p1-leader",
    );
    if (!attack) throw new Error("MISSING_ATTACK");
    return applyAction(game.state, { ...attack, revision: game.state.revision })
      .state;
  }

  it("applies the look on an attack the +1000 turns away", async () => {
    const state = underAttack(0);
    const agent = new St34RulesAgent();

    const action = await agent.chooseAction(observe(state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
    expect(agent.lastDecision?.reasons.join(" ")).toContain("saves the battle");
  });

  it("skips it on an attack the +1000 cannot turn away", async () => {
    const state = underAttack(2);
    const agent = new St34RulesAgent();

    const action = await agent.chooseAction(observe(state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "skip" });
    expect(agent.lastDecision?.reasons.join(" ")).toContain(
      "Preserve the DON!! curve",
    );
  });
});

describe("ST34 guesses a cost it knows, and ramps when it does not", () => {
  const guessTable = (options: {
    board: readonly string[];
    knowsTop?: boolean;
  }) => {
    const build = scenario()
      .decks(
        "(Purple) Charlotte Katakuri - Starter Deck 34",
        "(Blue) Kuzan - Starter Deck 33",
      )
      .seed(`st34-guess-${options.board.join("-")}-${String(options.knowsTop)}`)
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withBoard(
        "p1",
        options.board.map((cardNumber, index) =>
          character(`guesser-${String(index)}`, cardNumber),
        ),
      )
      .withHand("p1", [instance("spare", "OP11-079")])
      .withDeckTop("p2", [instance("their-top", "OP12-045")]);
    const game = build.build();
    if (options.knowsTop) {
      // Set after build() because setup draws; knowledge applies only while that instance remains on top of p2's deck.
      const top = game.state.players.p2.deck[0];
      if (!top) throw new Error("MISSING_DECK_TOP");
      game.state.players.p1.knownOpponentDeckTop = top;
    }
    return game;
  };

  it("does not trash a card for a blind Perospero guess", async () => {
    const game = guessTable({ board: ["OP11-071"] });

    const action = await new St34RulesAgent().chooseAction(
      observe(game.state, "p1"),
    );

    expect(action).not.toMatchObject({
      type: "activate-main",
      sourceCardNumber: "OP11-071",
    });
  });

  it("cashes the Perospero guess once the top card is known", async () => {
    const game = guessTable({ board: ["OP11-071"], knowsTop: true });
    const agent = new St34RulesAgent();

    const action = await agent.chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: "OP11-071",
    });
    expect(agent.lastDecision?.reasons.join(" ")).toContain("already known");
  });

  it("still opens with Oven blind, because its ramp is unconditional", async () => {
    const game = guessTable({ board: ["OP11-066", "OP11-071"] });
    const agent = new St34RulesAgent();

    const action = await agent.chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: "OP11-066",
    });
  });
});
