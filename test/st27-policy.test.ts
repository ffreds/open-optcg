import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, instance, scenario } from "./support/index.js";

const ST27 = "(Black) Marshall.D.Teach - Starter Deck 27";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP09-081";

async function chosen(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

const table = (seed: string) =>
  scenario().decks(ST27, OPPONENT).seed(seed).atTurn(11, { active: "p1" });

describe("ST-27 does not spend its Leader's negation down to an empty hand", () => {
  const handOf = (size: number) =>
    Array.from({ length: size }, (_, index) =>
      instance(`hand-${index}`, "ST27-003"),
    );

  it("declines the activation at the hand floor", async () => {
    const game = table("st27-floor-at")
      .withHand("p1", handOf(4))
      .withDon("p1", { rested: 10 })
      .build();

    const action = await chosen(game);
    expect(
      action.type === "activate-main" && action.sourceCardNumber === "OP09-081",
    ).toBe(false);
  });

  it("takes it with a hand above the floor", async () => {
    // All DON!! must be rested so the ladder does not develop instead of choosing the Leader activation.
    const game = table("st27-floor-above")
      .withHand("p1", handOf(5))
      .withDon("p1", { rested: 10 })
      .build();

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe("OP09-081");
  });

  it("takes it on an empty hand once the rule is off, which is the bug", async () => {
    const game = table("st27-floor-off")
      .withHand("p1", handOf(2))
      .withDon("p1", { rested: 10 })
      .build();

    const action = await chosen(game, ["st27-teach#leader-negation-price"]);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe("OP09-081");
  });
});

async function negationsPaidInOneTurn(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
): Promise<number> {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  let paid = 0;
  for (let step = 0; step < 24; step += 1) {
    const observation = observe(game.state, "p1");
    if (observation.phase !== "main") break;
    if (observation.legalActions.length === 0) break;
    const action = await agent.chooseAction(observation);
    if (action.type === "pass") break;
    if (action.type === "activate-main" && action.sourceCardNumber === LEADER) {
      paid += 1;
    }
    game.submit(action);
  }
  return paid;
}

describe("ST-27 does not pay again for a negation that is already up", () => {
  const bigHand = () =>
    Array.from({ length: 8 }, (_, index) =>
      instance(`hand-${index}`, "ST27-003"),
    );

  it("pays once, then leaves the clause alone for the rest of the turn", async () => {
    const game = table("st27-negation-up")
      .withHand("p1", bigHand())
      .withDon("p1", { rested: 10 })
      .build();

    expect(await negationsPaidInOneTurn(game)).toBe(1);
  });

  it("pays down to the hand floor once the rule is off, which is the bug", async () => {
    const game = table("st27-negation-up-off")
      .withHand("p1", bigHand())
      .withDon("p1", { rested: 10 })
      .build();

    expect(
      await negationsPaidInOneTurn(game, ["st27-teach#negation-already-up"]),
    ).toBeGreaterThan(1);
  });
});

describe("ST-27 pays a trash cost with the smallest body in hand", () => {
  // Order matters: OP09-093 must precede OP09-095 so the fallback picks the 12000 first.
  const mixedHand = () => [
    instance("finisher", "OP09-093"),
    instance("laffitte", "OP09-095"),
    instance("kuzan", "ST27-003"),
    instance("burgess", "OP09-086"),
    instance("shiryu", "PRB02-015"),
    instance("sabo", "PRB02-014"),
  ];

  it("pitches the 1000-power searcher, not the 12000 finisher", async () => {
    const game = table("st27-pitch").withHand("p1", mixedHand()).build();
    game.play({ type: "activate-main", optionId: "mechanic-main:p1-leader" });

    const action = await chosen(game);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    if (action.option.kind !== "card") throw new Error("expected a card");
    expect(action.option.card.cardNumber).toBe("OP09-095");
  });

  it("pitches whatever hand order offers first once the rule is off", async () => {
    const game = table("st27-pitch-off").withHand("p1", mixedHand()).build();
    game.play({ type: "activate-main", optionId: "mechanic-main:p1-leader" });

    const action = await chosen(game, ["st27-teach-pitch"]);
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    if (action.option.kind !== "card") throw new Error("expected a card");
    expect(action.option.card.cardNumber).toBe("OP09-093");
  });
});

describe("ST-27 does not spend a cost debuff with nothing to convert it", () => {
  const posed = (seed: string, own: ReturnType<typeof character>[]) =>
    table(seed)
      .withBoard("p1", own)
      .withBoard("p2", [character("target", "OP09-083")])
      .withHand("p1", [])
      .build();

  it("declines Laboon while no K.O. clause is standing", async () => {
    const game = posed("st27-debuff-alone", [character("laboon", "EB01-048")]);

    const action = await chosen(game);
    expect(
      action.type === "activate-main" && action.sourceCardNumber === "EB01-048",
    ).toBe(false);
  });

  it("declines it with the K.O. clause out but already rested", async () => {
    const game = posed("st27-debuff-rested-killer", [
      character("laboon", "EB01-048"),
      character("teach", "ST27-005", { rested: true }),
    ]);

    const action = await chosen(game);
    expect(
      action.type === "activate-main" && action.sourceCardNumber === "EB01-048",
    ).toBe(false);
  });

  it("spends it once a K.O. clause is standing to convert it", async () => {
    const game = posed("st27-debuff-with-killer", [
      character("laboon", "EB01-048"),
      character("teach", "ST27-005"),
    ]);

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(["EB01-048", "ST27-005"]).toContain(action.sourceCardNumber);
  });

  it("covers OP09-089 Stronger too, which the narrow arm exempted", async () => {
    const game = posed("st27-debuff-stronger", [
      character("stronger", "OP09-089"),
    ]);

    const action = await chosen(game);
    expect(
      action.type === "activate-main" && action.sourceCardNumber === "OP09-089",
    ).toBe(false);
  });

  it("spends the debuff once the rule is off, which is the bug", async () => {
    const game = posed("st27-debuff-off", [character("laboon", "EB01-048")]);

    const action = await chosen(game, ["st27-teach#debuff-needs-a-killer"]);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe("EB01-048");
  });
});

describe("ST-27 does not feed its own bodies to a Counter", () => {
  const underAttack = (seed: string) => {
    const game = scenario()
      .decks(ST27, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .withHand("p1", [
        instance("sabo", "PRB02-014"),
        instance("stronger", "OP09-089"),
      ])
      .withBoard("p2", [character("attacker", "OP09-083")])
      // p1 must be at 1 Life so the hit is lethal and the generic policy cannot just take the damage.
      .withLife("p1", 1)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    while (game.state.phase === "block") game.pass();
    return game;
  };

  it("spends Stronger and keeps Sabo, though both print 2000", async () => {
    const game = underAttack("st27-counter");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
    if (action.type !== "counter") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("stronger");
  });

  it("has no preference between them once the rule is off", async () => {
    const game = underAttack("st27-counter-off");

    const action = await chosen(game, ["st27-teach-defense"]);
    expect(action.type).toBe("counter");
    if (action.type !== "counter") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("sabo");
  });
});
