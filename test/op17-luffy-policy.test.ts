import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { character, copies, instance, scenario } from "./support/index.js";

const LUFFY_LEADER = "OP17-079";
const LUFFY_DECK = "(Black) Monkey.D.Luffy - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const SAUL = "OP17-089";
const LOKI = "OP17-119";
const ZORO = "OP17-095";
const GERD = "OP17-081";
const USOPP = "OP17-080";

const agent = (disableModules: string[] = []) =>
  new RegistryRulesAgent(LUFFY_LEADER, { disableModules });

function luffyUnderAttack(options: {
  hand?: ReturnType<typeof instance>[];
  selfBoard?: ReturnType<typeof character>[];
  opponentBoard?: ReturnType<typeof character>[];
  target: string;
  attackPower: number;
  phase?: "block" | "counter";
}) {
  return scenario()
    .decks(LUFFY_DECK, OPPONENT)
    .seed("op17-luffy-policy")
    .bareTable()
    .atTurn(8, { active: "p2" })
    .withLife("p1", copies(4, ZORO, "p1-life"))
    .withLife("p2", copies(4, "ST34-002", "p2-life"))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard(
      "p2",
      options.opponentBoard ?? [character("attacker", "ST34-002")],
    )
    .withHand("p1", options.hand ?? [])
    .withActiveAttack(
      {
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "attacker",
        targetInstanceId: options.target,
        attackPower: options.attackPower,
        counterPower: 0,
      },
      options.phase ?? "block",
    )
    .build();
}

describe("the block window", () => {
  it("blocks with Loki to save Saul when Loki outpowers the attack", async () => {
    const game = luffyUnderAttack({
      selfBoard: [character("saul", SAUL), character("loki", LOKI)],
      target: "saul",
      attackPower: 7_000,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "block", blockerInstanceId: "loki" });
    const without = await agent(["op17-luffy-block"]).chooseAction(
      observe(game.state, "p1"),
    );
    expect(without.type).not.toBe("block");
  });

  it("leaves a 2-drop to die rather than resting Loki", async () => {
    const game = luffyUnderAttack({
      selfBoard: [character("zoro", ZORO), character("loki", LOKI)],
      target: "zoro",
      attackPower: 7_000,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).not.toBe("block");
  });

  it("does not block for a giant the attack cannot beat", async () => {
    const game = luffyUnderAttack({
      selfBoard: [character("saul", SAUL), character("loki", LOKI)],
      target: "saul",
      attackPower: 5_000,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).not.toBe("block");
  });
});

describe("the Counter window", () => {
  it("spends one 2000 Counter card to keep the only giant alive", async () => {
    const game = luffyUnderAttack({
      selfBoard: [character("saul", SAUL)],
      hand: [instance("gerd", GERD), instance("usopp", USOPP)],
      target: "saul",
      attackPower: 7_000,
      phase: "counter",
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "counter", cardInstanceId: "gerd" });
    const without = await agent(["op17-luffy-counter"]).chooseAction(
      observe(game.state, "p1"),
    );
    expect(without.type).not.toBe("counter");
  });

  it("does not spend Counter on a 2-drop", async () => {
    const game = luffyUnderAttack({
      selfBoard: [character("saul", SAUL), character("zoro", ZORO)],
      hand: [instance("gerd", GERD), instance("usopp", USOPP)],
      target: "zoro",
      attackPower: 6_000,
      phase: "counter",
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).not.toBe("counter");
  });
});

describe("the Community list's conditional giant", () => {
  const TOURNAMENT = "(Black) Monkey.D.Luffy - Open OPTCG 2026-11-23";
  const DOCKING_SIX = "OP15-088";
  const SUNNY = "ST14-017";

  const dockingSixUnderAttack = (withSunny: boolean) => {
    const builder = scenario()
      .decks(TOURNAMENT, OPPONENT)
      .seed("op17-luffy-policy-docking-six")
      .bareTable()
      .atTurn(8, { active: "p2" })
      .withLife("p1", copies(4, ZORO, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [character("docking", DOCKING_SIX)])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .withHand("p1", [instance("gerd", GERD), instance("usopp", USOPP)]);
    return (
      withSunny ? builder.withStage("p1", instance("sunny", SUNNY)) : builder
    )
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "docking",
          attackPower: 8_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();
  };

  it("defends Docking Six as a giant once Thousand Sunny makes it a 12", async () => {
    const game = dockingSixUnderAttack(true);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "counter", cardInstanceId: "gerd" });
  });

  it("leaves Docking Six at 11 to the ordinary price", async () => {
    const game = dockingSixUnderAttack(false);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).not.toBe("counter");
  });
});

describe("the pitch order", () => {
  it("pays Sanji's trash cost with a Nami before a Loki", async () => {
    // Place Loki before Nami in hand so naive index-0 fallback pitches Loki and fails.
    const game = scenario()
      .decks(LUFFY_DECK, OPPONENT)
      .seed("op17-luffy-policy-pitch")
      .bareTable()
      .atTurn(8, { active: "p1" })
      .withHand("p1", [
        instance("loki", LOKI),
        instance("nami", "OP17-086"),
        instance("sanji", "OP17-082"),
      ])
      .withDeckTop("p1", copies(2, SAUL, "drawn"))
      .build();
    game.play({ type: "play-card", cardNumber: "OP17-082" });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      optionCardNumber: "OP17-086",
    });
    const without = await agent(["op17-luffy-pitch"]).chooseAction(
      observe(game.state, "p1"),
    );
    expect(without).toMatchObject({ optionCardNumber: LOKI });
  });
});
