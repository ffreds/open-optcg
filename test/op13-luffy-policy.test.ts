import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { LegalAction } from "@one-piece-sim/protocol";
import { character, copies, instance, scenario } from "./support/index.js";

const LUFFY =
  "(Red/Green) Monkey.D.Luffy - TCG Match Making EB05 2026-11-12 #2";
/** Katakuri, so no matchup module intercepts ahead of the deck's own rules. */
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP13-001";

type Game = ReturnType<ReturnType<typeof scenario>["build"]>;

async function chosen(
  game: Game,
  disable: readonly string[] = [],
): Promise<LegalAction> {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

function optionOf(action: LegalAction): string {
  if (action.type !== "resolve-effect") return action.type;
  return action.optionId;
}

function underAttack(seed: string, attacker: string, active: number): Game {
  const game = scenario()
    .decks(LUFFY, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .bareTable()
    .withGivenDon("p1", "p1-leader", 1)
    .withDonDeck("p1", 9 - active)
    .withLife("p1", copies(4, "EB04-007", "life"))
    .withHand("p1", [instance("hand-a", "OP13-118")])
    .withBoard("p2", [character("attacker", attacker, { playedTurn: 1 })])
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "attacker",
    targetInstanceId: "p1-leader",
  });
  return game;
}

describe("the Leader's clause buys the battle or nothing", () => {
  it("rests the two DON!! a 7000 attacker needs, where the ladder rests one", async () => {
    const game = underAttack("op13-luffy-two", "OP11-011", 4);
    expect(game.state.activeAttack).toBeTruthy();

    expect(optionOf(await chosen(game))).toBe("apply");
    game.play({ type: "resolve-effect", optionId: "apply" });

    expect(optionOf(await chosen(game))).toBe("rest-2");
    expect(optionOf(await chosen(game, ["op13-luffy-leader"]))).toBe("rest-1");
  });

  it("declines where every active DON!! still loses and the hand cannot finish it", async () => {
    const game = underAttack("op13-luffy-short", "OP11-011", 1);

    expect(optionOf(await chosen(game))).toBe("skip");
    expect(optionOf(await chosen(game, ["op13-luffy-leader"]))).toBe("apply");
  });
});

describe("the Counter phase keeps the refresh engine", () => {
  it("counters to save OP14-022 Usopp, where the generic phase lets it go", async () => {
    const game = scenario()
      .decks(LUFFY, OPPONENT)
      .seed("op13-luffy-counter")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withLife("p1", copies(4, "EB04-007", "life"))
      .withBoard("p1", [character("usopp", "OP14-022", { rested: true })])
      .withHand("p1", [instance("counter", "OP01-016")])
      .withBoard("p2", [character("attacker", "ST32-004", { playedTurn: 1 })])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "usopp",
    });
    while (game.state.phase === "block") game.pass();
    expect(game.state.phase).toBe("counter");

    expect((await chosen(game)).type).toBe("counter");
    expect((await chosen(game, ["op13-luffy-counter"])).type).toBe("pass");
  });
});

describe("the opening hand", () => {
  async function decisionFor(hand: ReturnType<typeof instance>[]) {
    const game = scenario()
      .decks(LUFFY, OPPONENT)
      .seed("op13-luffy-mulligan")
      .withHand("p1", hand)
      .allowPartialState()
      .build();
    const action = await chosen(game);
    return action.type === "mulligan-decision" ? action.decision : action.type;
  }

  it("keeps a hand holding a 1-cost Straw Hat search", async () => {
    expect(
      await decisionFor([
        instance("search", "EB02-017"),
        ...copies(4, "EB04-007", "zoro"),
      ]),
    ).toBe("keep");
  });

  it("sends back a hand whose only cheap cards open nothing", async () => {
    expect(
      await decisionFor([
        ...copies(2, "OP15-035", "laboon"),
        ...copies(2, "OP05-038", "charlestone"),
        instance("gatling", "OP06-018"),
      ]),
    ).toBe("mulligan");
  });

  it("keeps the Land of Wano build's Garp or Bonney", async () => {
    expect(
      await decisionFor([
        instance("garp", "OP13-016"),
        ...copies(2, "OP17-022", "shanks"),
        ...copies(2, "OP01-055", "samurai"),
      ]),
    ).toBe("keep");
    expect(
      await decisionFor([
        instance("bonney", "EB05-001"),
        ...copies(2, "OP17-022", "shanks"),
        ...copies(2, "OP01-055", "samurai"),
      ]),
    ).toBe("keep");
  });

  it("ships a Land of Wano hand with neither Garp nor Bonney", async () => {
    expect(
      await decisionFor([
        ...copies(2, "OP07-022", "otama"),
        ...copies(2, "ST30-004", "ivankov"),
        instance("samurai", "OP01-055"),
      ]),
    ).toBe("mulligan");
  });
});
