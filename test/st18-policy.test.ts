import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { instance, scenario } from "./support/index.js";

const ST18 = "(Purple) Monkey.D.Luffy - Starter Deck 18";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP05-060";

const posed = (seed: string, life: number, hand: string[] = ["OP05-068"]) =>
  scenario()
    .decks(ST18, OPPONENT)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .withLife(
      "p1",
      Array.from({ length: life }, (_, index) =>
        instance(`life-${index}`, "P-041"),
      ),
    )
    .withDonDeck("p1", 3)
    // Life-floor cases pass an empty hand because a castable body triggers the ramp-ordering rule instead.
    .withHand(
      "p1",
      hand.map((cardNumber, index) => instance(`hand-${index}`, cardNumber)),
    )
    .build();

async function chosen(
  game: ReturnType<typeof posed>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

describe("ST-18 keeps its last Life card", () => {
  it("declines the Leader's Life-for-DON!! trade at 1 Life", async () => {
    const game = posed("st18-policy-last-life", 1, []);
    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceCardNumber === LEADER,
        ),
    ).toBe(true);

    const action = await chosen(game);
    expect(action.type).not.toBe("activate-main");
  });

  it("takes it at 1 Life once the rule is disabled, which is the bug it fixes", async () => {
    const game = posed("st18-policy-last-life-off", 1, []);

    const action = await chosen(game, ["st18-luffy#last-life-card"]);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe(LEADER);
  });

  it("still takes the trade at 2 Life, where it is a profit", async () => {
    const game = posed("st18-policy-two-life", 2, []);

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe(LEADER);
  });
});

describe("ST-18 ramps before it develops", () => {
  it("takes the Leader's DON!! ahead of a play it could already afford", async () => {
    const game = posed("st18-policy-ramp-order", 4);

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe(LEADER);
  });

  it("develops first once the rule is disabled, which is the bug it fixes", async () => {
    const game = posed("st18-policy-ramp-order-off", 4);

    const action = await chosen(game, ["st18-luffy#ramp-before-the-play"]);
    expect(action.type).toBe("play-card");
  });

  it("keeps developing at 1 Life, where the ramp is gone", async () => {
    const game = posed("st18-policy-ramp-order-last-life", 1);

    const action = await chosen(game);
    expect(action.type).not.toBe("activate-main");
    expect(
      game.legalActions().some((offer) => offer.type === "play-card"),
    ).toBe(true);
  });
});
