import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import {
  RegistryRulesAgent,
  chooseWithModules,
  policiesForDeck,
} from "@one-piece-sim/agents/local";
import { character, instance, scenario } from "./support/index.js";

describe("EB04-001 holds its Life floor at 1 instead of Countering to 2", () => {
  const BONNEY_ONE_DROP = "EB04-002";

  function counterWindow(options: {
    life: number;
    attackPower?: number;
    doubleAttack?: boolean;
  }) {
    return scenario()
      .decks(
        "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed(
        `bonney-life-floor-${options.life}-${options.doubleAttack ?? false}`,
      )
      .atTurn(6, { active: "p2" })
      .withLife("p1", options.life)
      .withBoard("p2", [
        character("attacker-a", options.doubleAttack ? "OP13-118" : "ST31-003"),
      ])
      .withHand("p1", [
        instance("held-0", BONNEY_ONE_DROP),
        instance("held-1", BONNEY_ONE_DROP),
        instance("held-2", BONNEY_ONE_DROP),
      ])
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker-a",
          targetInstanceId: "p1-leader",
          attackPower: options.attackPower ?? 6_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();
  }

  const agent = () => new RegistryRulesAgent("EB04-001");

  it("takes the hit at 2 Life, holding the Counter cards it was offered", async () => {
    const game = counterWindow({ life: 2 });
    const observation = observe(game.state, "p1");
    expect(
      observation.legalActions.some((action) => action.type === "counter"),
    ).toBe(true);

    const action = await agent().chooseAction(observation);

    expect(action.type).toBe("pass");
  });

  it("takes the hit at 3 Life as well: the floor is 1, not 2", async () => {
    const game = counterWindow({ life: 3 });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("pass");
  });

  it("defends at 1 Life, where the trade is over and the +2000 is already on", async () => {
    const game = counterWindow({ life: 1, attackPower: 9_000 });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("counter");
  });

  it("defends a [Double Attack] at 2 Life rather than decline into an empty Life stack", async () => {
    const game = counterWindow({ life: 2, doubleAttack: true });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("counter");
  });
});

describe("EB04-001 declines the dying block but not the surviving one", () => {
  // Keep p1's hand empty so counter-over-dying-block cannot mask eb04-bonney-dying-block
  function blockWindow(options: { life: number; attackPower: number }) {
    return scenario()
      .decks(
        "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed(`bonney-dying-block-${options.life}-${options.attackPower}`)
      .atTurn(6, { active: "p2" })
      .withLife("p1", options.life)
      .withHand("p1", [])
      .withBoard("p1", [character("blocker", "EB04-058")])
      .withBoard("p2", [character("attacker-a", "ST31-003")])
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "attacker-a",
        targetInstanceId: "p1-leader",
        attackPower: options.attackPower,
        counterPower: 0,
      })
      .build();
  }

  const decide = (game: ReturnType<typeof blockWindow>) =>
    chooseWithModules(observe(game.state, "p1"), policiesForDeck("EB04-001"));

  it("declines a block the Blocker does not survive, at 2 Life", () => {
    const decision = decide(blockWindow({ life: 2, attackPower: 7_000 }));

    expect(decision.action.type).toBe("pass");
    expect(decision.narrowedBy ?? []).toContain("eb04-bonney-dying-block");
  });

  it("leaves a block the Blocker survives to `free-block`", () => {
    const decision = decide(blockWindow({ life: 2, attackPower: 5_000 }));

    expect(decision.narrowedBy ?? []).not.toContain("eb04-bonney-dying-block");
  });

  it("says nothing at 1 Life, where the floor is reached", () => {
    const decision = decide(blockWindow({ life: 1, attackPower: 7_000 }));

    expect(decision.narrowedBy ?? []).not.toContain("eb04-bonney-dying-block");
  });
});

describe("EB04-001 pays a hand cost with the card that defends nothing", () => {
  // fatty must be first in hand so the test cannot pass trivially on engine offer order
  function handCostWindow() {
    return scenario()
      .decks(
        "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("bonney-hand-cost-choice")
      .atTurn(13, { active: "p1" })
      .withLife("p1", 1)
      .withHand("p1", [
        instance("kuma", "OP12-119"),
        instance("fatty", "EB04-061"),
        instance("counter", "OP07-107"),
        instance("cheap", "OP07-114"),
      ])
      .build();
  }

  const agent = () => new RegistryRulesAgent("EB04-001");

  it("spends the cheapest card with no [Counter], not the first one offered", async () => {
    const game = handCostWindow();
    game.play({ type: "play-card", cardInstanceId: "kuma" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    const observation = observe(game.state, "p1");
    expect(
      observation.legalActions.some(
        (action) =>
          action.type === "resolve-effect" && action.optionId === "fatty",
      ),
    ).toBe(true);

    const action = await agent().chooseAction(observation);

    expect(action.type).toBe("resolve-effect");
    expect(action.type === "resolve-effect" && action.optionId).toBe("cheap");
  });
});

describe("EB04-001 keeps its Pacifista wall at 1 Life", () => {
  function fullBoard(life: number) {
    return scenario()
      .decks(
        "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed(`bonney-wall-${life}`)
      .atTurn(13, { active: "p1" })
      .withLife("p1", life)
      .withBoard("p1", [
        // wall-a must be first on board so the test cannot pass trivially on engine offer order
        character("wall-a", "EB04-056", { playedTurn: 1 }),
        character("wall-b", "EB04-056", { playedTurn: 1 }),
        character("wall-c", "EB04-056", { playedTurn: 1 }),
        character("spent", "EB04-002", { playedTurn: 1 }),
        character("big", "ST29-010", { playedTurn: 1 }),
      ])
      .withHand("p1", [instance("incoming", "OP12-119")])
      .build();
  }

  const agent = () => new RegistryRulesAgent("EB04-001");

  it("gives up the spent one-drop instead of a Pacifista at 1 Life", async () => {
    const game = fullBoard(1);
    game.play({ type: "play-card", cardInstanceId: "incoming" });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("resolve-effect");
    expect(action.type === "resolve-effect" && action.optionId).toBe("spent");
  });

  it("still gives up a Pacifista at 2 Life, where the wall is two hits away", async () => {
    const game = fullBoard(2);
    game.play({ type: "play-card", cardInstanceId: "incoming" });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("resolve-effect");
    expect(action.type === "resolve-effect" && action.optionId).toBe("wall-a");
  });

  it("never gives up the big body to keep the wall", async () => {
    const game = fullBoard(1);
    game.play({ type: "play-card", cardInstanceId: "incoming" });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type === "resolve-effect" && action.optionId).not.toBe("big");
  });
});
