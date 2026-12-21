import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { character, covers, scenario } from "./support/index.js";

describe("a rested DON!! gift goes where it can still be spent", () => {
  covers("ST21-014", "[When Attacking]");

  function afterTheLeaderSwung() {
    return scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red/Black) Sabo - Starter Deck 35",
      )
      .seed("rested-don-gift")
      .atTurn(7, { active: "p1" })
      .withBoard("p1", [character("rush-luffy", "ST21-014", { playedTurn: 5 })])
      .withRestedLeader("p1")
      .withDon("p1", { rested: 2 });
  }

  it("states on the offer that the choice hands over DON!!", () => {
    const game = afterTheLeaderSwung().build();
    game.play({ type: "attack", attackerInstanceId: "rush-luffy" });

    const offers = game
      .legalActions("p1")
      .filter(
        (action) =>
          action.type === "resolve-effect" && action.optionId !== "skip",
      );
    expect(offers.length).toBeGreaterThan(1);
    for (const offer of offers) {
      expect(
        offer.type === "resolve-effect" ? offer.donGift : undefined,
      ).toEqual({ count: 1, from: "rested" });
    }
  });

  it("keeps it off a Leader that has already attacked", async () => {
    const game = afterTheLeaderSwung().build();
    game.play({ type: "attack", attackerInstanceId: "rush-luffy" });

    const agent = new RegistryRulesAgent("ST21-001");
    const chosen = await agent.chooseAction(observe(game.state, "p1"));

    expect("optionId" in chosen ? chosen.optionId : undefined).toBe(
      "rush-luffy",
    );
  });

  it("keeps it off a Character that has already swung this turn", async () => {
    const game = afterTheLeaderSwung()
      .withBoard("p1", [
        character("rush-luffy", "ST21-014", { playedTurn: 5 }),
        // CR 6-5-5-2 / 6-2-3: attached DON!! only boosts on controller's turn and refreshes away, so a rested non-attacker gains nothing.
        character("spent", "ST21-015", { rested: true, playedTurn: 5 }),
        character("ready", "OP10-011", { playedTurn: 5 }),
      ])
      .build();
    game.play({ type: "attack", attackerInstanceId: "rush-luffy" });

    const observation = observe(game.state, "p1");
    const agent = new RegistryRulesAgent("ST21-001");
    const chosen = await agent.chooseAction(observation);
    const optionId = "optionId" in chosen ? chosen.optionId : undefined;

    expect(optionId).not.toBe("spent");
    expect(optionId).not.toBe("p1-leader");
    expect(optionId).not.toBe("skip");
  });

  it("prefers the Character the gift turns into a viable attacker", async () => {
    const game = afterTheLeaderSwung()
      .withBoard("p1", [
        character("rush-luffy", "ST21-014", { playedTurn: 5 }),
        character("sanji", "ST21-003", { playedTurn: 5 }),
      ])
      .build();
    game.play({ type: "attack", attackerInstanceId: "rush-luffy" });

    const observation = observe(game.state, "p1");
    expect(observation.opponent.leader.currentPower).toBe(4000);

    const agent = new RegistryRulesAgent("ST21-001");
    const chosen = await agent.chooseAction(observation);

    expect("optionId" in chosen ? chosen.optionId : undefined).toBe("sanji");
  });
});

// Regression from open-optcg-trace(15).jsonl (turn 6, rev 35): cannotRestUntilTurn prevents attacking even when active.
describe("the ST31 Leader's gift goes to a Character that can still attack", () => {
  covers("ST21-001", "[Activate: Main]");

  function withOneLockedAttacker() {
    return (
      scenario()
        .decks(
          "(Red) Monkey.D.Luffy - Starter Deck 31",
          "(Green) Shanks - Official Feature Deck",
        )
        .seed("st31-gift-locked")
        .atTurn(7, { active: "p1" })
        .withBoard("p1", [
          character("brook", "ST31-003", { playedTurn: 2 }),
          character("zoro", "ST21-015", {
            playedTurn: 4,
            cannotRestUntilTurn: 7,
          }),
        ])
        // 1 DON!! on Leader is required both to satisfy [DON!! x1] and to bypass the policy's 'first DON!! on Leader' rung.
        .withGivenDon("p1", "p1-leader", 1)
        .withDon("p1", { rested: 2 })
    );
  }

  it("skips the Character an effect has barred from resting", async () => {
    const game = withOneLockedAttacker().build();
    game.play({ type: "activate-main", optionId: "mechanic-main:p1-leader" });

    const observation = observe(game.state, "p1");
    expect(observation.turn).toBe(7);
    expect(observation.opponent.leader.currentPower).toBe(5000);
    expect(
      observation.legalActions.some(
        (action) =>
          action.type === "attack" && action.attackerInstanceId === "zoro",
      ),
    ).toBe(false);

    const agent = new RegistryRulesAgent("ST21-001");
    const chosen = await agent.chooseAction(observation);

    expect("optionId" in chosen ? chosen.optionId : undefined).toBe("brook");
  });

  it("still feeds a Character whose own [DON!! xN] Rush the gift switches on", async () => {
    const game = withOneLockedAttacker()
      .withBoard("p1", [
        character("brook", "ST31-003", { playedTurn: 2 }),
        character("rush-zoro", "ST21-015", { playedTurn: 7 }),
      ])
      .build();
    game.play({ type: "activate-main", optionId: "mechanic-main:p1-leader" });

    const observation = observe(game.state, "p1");
    expect(
      observation.self.board.find((card) => card.instanceId === "rush-zoro")
        ?.summoningSick,
    ).toBe(true);

    const agent = new RegistryRulesAgent("ST21-001");
    const chosen = await agent.chooseAction(observation);

    expect("optionId" in chosen ? chosen.optionId : undefined).toBe(
      "rush-zoro",
    );
  });
});

// CR 6-5-6-1 / 6-5-5-2 (open-optcg-trace(15).jsonl turn 2 rev 7): no battles on turn 2, so rested DON!! gives 0 value.
describe("a Stage is not trashed for DON!! no attack can read", () => {
  covers("OP16-021", "[Activate: Main]");

  function mobyDickInPlay(turn: number) {
    return scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Portgas.D.Ace - Official Feature Deck",
      )
      .seed("moby-dick-gift")
      .atTurn(turn, { active: "p2" })
      .withStage("p2", { instanceId: "moby", cardNumber: "OP16-021" })
      .withDon("p2", { rested: 2 });
  }

  it("states on the activation that the rested DON!! is all it buys", () => {
    const game = mobyDickInPlay(2).build();

    const activation = game.action({
      type: "activate-main",
      optionId: "mechanic-main:moby",
    });

    expect(
      activation.type === "activate-main" ? activation.donGift : undefined,
    ).toEqual({ count: 1, from: "rested", priced: true });
    expect(
      activation.type === "activate-main"
        ? activation.targetInstanceId
        : undefined,
    ).toBeUndefined();
  });

  it("keeps the Stage on a turn neither player may battle", async () => {
    const game = mobyDickInPlay(2).build();

    const observation = observe(game.state, "p2");
    expect(observation.turn).toBe(2);
    expect(observation.self.leader.couldAttack).toBe(false);
    expect(
      observation.legalActions.some((action) => action.type === "attack"),
    ).toBe(false);

    const agent = new RegistryRulesAgent("OP16-001");
    for (let step = 0; step < 40; step += 1) {
      const chosen = await agent.chooseAction(observe(game.state, "p2"));
      const applied = game.submit(
        game.action((action) => action.actionId === chosen.actionId),
      );
      if (applied.activePlayer !== "p2") break;
    }

    expect(game.state.players.p2.stage?.cardNumber).toBe("OP16-021");
  });

  it("still cashes it in when a body can spend the DON!!", async () => {
    const game = mobyDickInPlay(6)
      .withBoard("p2", [character("thatch", "OP16-011", { playedTurn: 3 })])
      .build();

    const observation = observe(game.state, "p2");
    expect(observation.self.leader.couldAttack).toBe(true);

    const agent = new RegistryRulesAgent("OP16-001");
    const activation = observation.legalActions.find(
      (action) =>
        action.type === "activate-main" &&
        action.optionId === "mechanic-main:moby",
    );

    expect(activation).toBeDefined();
    const vetoed = await agent
      .chooseAction(observation)
      .then(() => false)
      .catch(() => true);
    expect(vetoed).toBe(false);
  });
});
