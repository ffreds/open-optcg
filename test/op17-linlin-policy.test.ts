import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { instance, scenario } from "./support/index.js";

const LINLIN = "(Yellow) Charlotte Linlin - Official Feature Deck";
// OPPONENT must be Katakuri so no matchup module intercepts ahead of the deck's own rules.
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP17-099";

type Game = ReturnType<ReturnType<typeof scenario>["build"]>;

async function chosen(game: Game, disable: readonly string[] = []) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

async function taken(
  game: Game,
  disable: readonly string[] = [],
): Promise<"apply" | "skip" | "other"> {
  const action = await chosen(game, disable);
  if (action.type !== "resolve-effect") return "other";
  if (action.option.kind === "skip") return "skip";
  return action.option.kind === "confirm" && action.option.choice === "apply"
    ? "apply"
    : "other";
}

function atTheLeaderClause(
  seed: string,
  hand: readonly string[],
  life: number,
): Game {
  const game = scenario()
    .decks(LINLIN, OPPONENT)
    .seed(seed)
    .atTurn(9, { active: "p1" })
    .withHand(
      "p1",
      hand.map((cardNumber, index) => instance(`hand-${index}`, cardNumber)),
    )
    .withLife("p1", life)
    .build();
  game.play({ type: "attack", targetInstanceId: "p2-leader" });
  return game;
}

describe("the Leader's [When Attacking] is a trade, not a free action", () => {
  it("declines it on a hand of three, where the generic ladder pays", async () => {
    const game = atTheLeaderClause(
      "linlin-floor",
      ["OP17-107", "OP17-113", "ST20-003"],
      3,
    );

    expect(await taken(game)).toBe("skip");
    expect(await taken(game, ["op17-linlin#leader-hand-floor"])).toBe("apply");
  });

  it("pays it on a hand the clause can afford", async () => {
    const game = atTheLeaderClause(
      "linlin-afford",
      ["OP17-107", "OP17-113", "ST20-003", "OP17-104", "OP17-102"],
      3,
    );

    expect(await taken(game)).toBe("apply");
  });
});

describe("which card pays the Leader's cost", () => {
  it("pays with the body whose whole text is its [Trigger], not the 10-cost aura", async () => {
    const game = atTheLeaderClause(
      "linlin-pitch",
      ["OP17-112", "OP17-115", "OP17-107", "OP17-113", "OP17-109"],
      3,
    );
    game.submit(await chosen(game));

    const paying = await chosen(game);

    expect(paying.type).toBe("resolve-effect");
    expect(paying.summary).toContain("Daifuku");
  });
});
