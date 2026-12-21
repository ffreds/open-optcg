import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { instance, scenario } from "./support/index.js";

const ST29 = "(Yellow) Monkey.D.Luffy - Starter Deck 29";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "ST29-001";

async function chosen(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

describe("ST-29 pays a trash cost with a [Counter] Event, not a body", () => {
  // Nami must precede Lion Song in hand so the default first-card fallback differs from the Counter-pitch rule
  const mixedHand = () => [
    instance("nami", "ST29-008"),
    instance("zoro", "ST29-014"),
    instance("stussy", "ST29-006"),
    instance("lion-song", "ST29-017"),
  ];

  const attacking = (seed: string) =>
    scenario()
      .decks(ST29, OPPONENT)
      .seed(seed)
      .atTurn(9, { active: "p1" })
      .withLife("p1", 2)
      .withHand("p1", mixedHand());

  it("pitches the Event and keeps every body", async () => {
    const game = attacking("st29-pitch").build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });

    const action = await chosen(game);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    if (action.option.kind !== "card") throw new Error("expected a card");
    expect(action.option.card.cardNumber).toBe("ST29-017");
  });

  it("pitches whatever hand order offers first once the rule is off", async () => {
    const game = attacking("st29-pitch-off").build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });

    const action = await chosen(game, ["st29-luffy-pitch"]);
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    if (action.option.kind !== "card") throw new Error("expected a card");
    expect(action.option.card.cardNumber).toBe("ST29-008");
  });
});
