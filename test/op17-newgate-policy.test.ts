import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { character, instance, scenario } from "./support/index.js";

const DECK = "(Red) Edward.Newgate - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

function attackedBy(
  seed: string,
  attacker: string,
  hand: ReturnType<typeof instance>[],
) {
  const game = scenario()
    .decks(DECK, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .bareTable()
    .withHand("p1", hand)
    .withBoard("p2", [character("attacker", attacker)])
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "attacker",
    targetInstanceId: "p1-leader",
  });
  return game;
}

const newgateAgent = () => new RegistryRulesAgent("OP17-001");

const BLANK = "OP17-008";

describe("OP17-001 Edward.Newgate's defensive ability", () => {
  it("trashes a card when 4000 is what the battle is short by", async () => {
    const game = attackedBy("newgate-pays", "OP17-006", [
      instance("pitch", BLANK),
    ]);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });

  it("keeps the card when the attack already fails", async () => {
    const game = attackedBy("newgate-already-fails", "ST31-003", [
      instance("pitch", BLANK),
    ]);
    const battle = observe(game.state, "p1").activeBattle;
    expect(battle?.attackPower).toBe(3_000);
    expect(battle?.counterShortfall).toBe(0);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "skip" });
  });

  it("keeps the card when 4000 and the whole hand still lose the battle", async () => {
    const game = attackedBy("newgate-unsalvageable", "OP17-005", [
      instance("pitch", BLANK),
      instance("pitch-b", BLANK),
    ]);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "skip" });
  });

  it("pays into the same battle once the hand can finish it", async () => {
    const game = attackedBy("newgate-reachable", "OP17-005", [
      instance("ctr-a", "OP17-016"),
      instance("ctr-b", "OP17-016"),
      instance("ctr-c", "OP17-004"),
    ]);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });

  it("pays the cost with the smallest body in hand, not the first card offered", async () => {
    const game = attackedBy("newgate-cost-choice", "OP17-006", [
      instance("big", "OP17-005"),
      instance("oden", "OP17-007"),
      instance("rakuyo", "OP17-016"),
    ]);
    const agent = newgateAgent();

    const accept = await agent.chooseAction(observe(game.state, "p1"));
    expect(accept).toMatchObject({ optionId: "apply" });
    game.submit(accept);

    const paid = await agent.chooseAction(observe(game.state, "p1"));

    expect(paid).toMatchObject({ type: "resolve-effect", optionId: "rakuyo" });
  });

  it("counts a Counter the hand was granted rather than the one it prints", async () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("newgate-granted-counter")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withHand("p1", [instance("pitch", BLANK), instance("pitch-b", BLANK)])
      .withBoard("p1", [character("ace", "OP16-118")])
      .withBoard("p2", [character("attacker", "OP17-005")])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });

    const hand = observe(game.state, "p1").self.hand;
    expect(hand.map((card) => card.counter)).toEqual([0, 0]);
    expect(hand.map((card) => card.currentCounter)).toEqual([2_000, 2_000]);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });
  it("pays for a rested Character, whose only other defence is none", async () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("newgate-last-attack")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withHand("p1", [instance("pitch", BLANK)])
      .withBoard("p1", [character("izo", "OP17-003", { rested: true })])
      .withBoard("p2", [character("attacker", "OP17-006")])
      .withRestedLeader("p2")
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "izo",
    });

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });

  it("pays on the hit that ends the game, where lifeCost reads 0", async () => {
    const game = attackedBy("newgate-lethal", "OP17-006", [
      instance("pitch", BLANK),
    ]);

    const battle = observe(game.state, "p1").activeBattle;
    expect(battle?.targetInstanceId).toBe("p1-leader");
    expect(battle?.lifeCost).toBe(0);
    expect(observe(game.state, "p1").self.life).toHaveLength(0);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "apply" });
  });
  it("spends a Counter card to keep Jozu, which the generic policy lets die", async () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("newgate-counter-keeps-jozu")
      .atTurn(12, { active: "p2" })
      .bareTable()
      // Economical Counter gate requires Life to spare even when defending a Character; bareTable() clears Life.
      .withLife("p1", [
        instance("life-a", BLANK),
        instance("life-b", BLANK),
        instance("life-c", BLANK),
      ])
      .withHand("p1", [instance("ctr", "OP17-016")])
      .withBoard("p1", [character("jozu", "OP17-008", { rested: true })])
      .withBoard("p2", [character("attacker", "OP17-006", { rested: true })])
      .withRestedLeader("p2")
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "jozu",
          attackPower: 8_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const observation = observe(game.state, "p1");
    expect(observation.activeBattle?.counterShortfall).toBe(1);

    const action = await newgateAgent().chooseAction(observation);

    expect(action).toMatchObject({ type: "counter", cardInstanceId: "ctr" });
  });
});
describe("OP17-007 Kouzuki Oden's free deploy", () => {
  function odenTurn(seed: string, hand: ReturnType<typeof instance>[]) {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("oden", "OP17-007"), ...hand])
      .build();
    game.play({ type: "play-card", cardInstanceId: "oden" });
    return game;
  }

  it("deploys the 6000 rather than the 2000 the hand happens to start with", async () => {
    const game = odenTurn("newgate-oden-largest", [
      instance("rakuyo", "OP17-016"),
      instance("marco", "OP17-015"),
    ]);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      optionId: "marco",
    });
  });

  it("prefers Izo among equals, because the same 6000 is also an attack", async () => {
    const game = odenTurn("newgate-oden-izo", [
      instance("marco", "OP17-015"),
      instance("izo", "OP17-003"),
    ]);

    const action = await newgateAgent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "resolve-effect", optionId: "izo" });
  });
});
