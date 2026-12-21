import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, covers, instance, scenario } from "./support/index.js";

const ST26 = "(Purple/Black) Monkey.D.Luffy - Starter Deck 26";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP09-061";

const posed = (seed: string, cardNumber: string) =>
  scenario()
    .decks(ST26, OPPONENT)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .withHand("p1", [instance("body", cardNumber)])
    .withDonDeck("p1", 4)
    .build();

async function chosen(
  game: ReturnType<typeof posed>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

describe("ST-26 returns two DON!!, not the printed floor", () => {
  covers("OP09-076", "[On Play]");

  it("takes the count the Leader's refund answers", async () => {
    const game = posed("st26-policy-zoro", "OP09-076");
    game.play({ type: "play-card", cardNumber: "OP09-076" });
    game.play({ type: "resolve-effect", optionId: "apply" });

    const action = await chosen(game);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option).toEqual({ kind: "don-return-count", count: 2 });
  });

  it("takes the floor once the rule is disabled, which is the bug it fixes", async () => {
    const game = posed("st26-policy-zoro-off", "OP09-076");
    game.play({ type: "play-card", cardNumber: "OP09-076" });
    game.play({ type: "resolve-effect", optionId: "apply" });

    const action = await chosen(game, ["st26-luffy#return-count"]);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option).toEqual({ kind: "don-return-count", count: 1 });
  });

  it("prefers two over every larger count, not merely over one", async () => {
    const game = posed("st26-policy-nami", "OP09-070");
    game.play({ type: "play-card", cardNumber: "OP09-070" });
    game.play({ type: "resolve-effect", optionId: "apply" });

    const action = await chosen(game);
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option).toEqual({ kind: "don-return-count", count: 2 });
  });

  it("steps aside once the Leader's refund has already paid this turn", async () => {
    const game = scenario()
      .decks(ST26, OPPONENT)
      .seed("st26-policy-refund-spent")
      .atTurn(11, { active: "p1" })
      .withHand("p1", [
        instance("first", "OP09-076"),
        instance("second", "OP09-070"),
      ])
      .withDonDeck("p1", 6)
      .build();

    game.play({ type: "play-card", cardNumber: "OP09-076" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    expect(observe(game.state, "p1").self.leader.leaderReactionSpent).toBe(
      false,
    );
    game.play({ type: "resolve-effect", optionId: "return:2" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
    expect(observe(game.state, "p1").self.leader.leaderReactionSpent).toBe(
      true,
    );

    game.play({ type: "play-card", cardNumber: "OP09-070" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    const action = await chosen(game);
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option).toEqual({ kind: "don-return-count", count: 1 });
  });

  it("still returns two with a body already out, so the rule is not board-gated", async () => {
    const game = scenario()
      .decks(ST26, OPPONENT)
      .seed("st26-policy-board")
      .atTurn(11, { active: "p1" })
      .withHand("p1", [instance("body", "OP09-076")])
      .withBoard("p1", [character("brook", "ST14-010")])
      .withDonDeck("p1", 4)
      .build();
    game.play({ type: "play-card", cardNumber: "OP09-076" });
    game.play({ type: "resolve-effect", optionId: "apply" });

    const action = await chosen(game);
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option).toEqual({ kind: "don-return-count", count: 2 });
  });
});

describe("OP09-061 attacks before casting OP05-119", () => {
  const finisherTurn = (seed: string) =>
    scenario()
      .decks(ST26, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .withHand("p1", [instance("finisher", "OP05-119")])
      .withBoard("p1", [character("zoro", "OP09-076")])
      .withDonDeck("p1", 0)
      .build();

  it("swings first while the finisher is castable", async () => {
    const game = finisherTurn("st26-policy-finisher");
    const offered = observe(game.state, "p1").legalActions;
    expect(
      offered.some(
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "finisher",
      ),
    ).toBe(true);

    const action = await chosen(game);
    expect(action.type).toBe("attack");
  });

  it("casts it first once the rule is disabled, which is the bug it fixes", async () => {
    const game = finisherTurn("st26-policy-finisher-off");
    const action = await chosen(game, [
      "st26-luffy#finisher-last",
      "st26-luffy#finisher-last-attack",
    ]);
    expect(action.type).toBe("play-card");
  });

  it("casts it once nothing is left to attack with", async () => {
    const game = scenario()
      .decks(ST26, OPPONENT)
      .seed("st26-policy-finisher-spent")
      .atTurn(11, { active: "p1" })
      .withHand("p1", [instance("finisher", "OP05-119")])
      .withBoard("p1", [character("zoro", "OP09-076", { rested: true })])
      .withRestedLeader("p1")
      .withDonDeck("p1", 0)
      .build();

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
  });
});

describe("OP09-061 keeps an opening hand on Zoro", () => {
  const opening = (third: string) =>
    scenario()
      .decks(ST26, OPPONENT)
      .seed("st26-policy-mulligan")
      .withHand("p1", [
        instance("early", third),
        instance("a", "ST26-005"),
        instance("b", "OP09-077"),
        instance("c", "OP09-078"),
        instance("d", "ST26-004"),
      ])
      .build();
  const decisionOf = (action: { type: string; decision?: string }) =>
    action.type === "mulligan-decision" ? action.decision : action.type;

  it("keeps on Zoro and ships the same hand without it", async () => {
    expect(decisionOf(await chosen(opening("OP09-076")))).toBe("keep");
    expect(decisionOf(await chosen(opening("OP05-065")))).toBe("mulligan");
  });
});

describe("OP09-061 holds Nico Robin as a Counter", () => {
  const robinTurn = (seed: string) =>
    scenario()
      .decks(ST26, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .withHand("p1", [instance("robin", "ST26-003")])
      .withDonDeck("p1", 7)
      .build();
  const playsRobin = (action: { type: string; cardInstanceId?: string }) =>
    action.type === "play-card" && action.cardInstanceId === "robin";

  it("does not cast her", async () => {
    const game = robinTurn("st26-policy-robin");
    expect(
      observe(game.state, "p1").legalActions.some((action) =>
        playsRobin(action),
      ),
    ).toBe(true);
    expect(playsRobin(await chosen(game))).toBe(false);
  });

  it("casts her once the rule is disabled, which is what it changes", async () => {
    const game = robinTurn("st26-policy-robin-off");
    expect(playsRobin(await chosen(game, ["st26-luffy#hold-robin"]))).toBe(
      true,
    );
  });
});
