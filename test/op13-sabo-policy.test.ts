import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import { character, copies, instance, scenario } from "./support/index.js";

const ELBAPH = "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10";
const ST35 = "(Red/Black) Sabo - Starter Deck 35";
const OPPONENT = "(Green) Roronoa Zoro - Starter Deck 32";

const decideFor = async (
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
): Promise<string> => {
  const agent = new RegistryRulesAgent("OP13-004");
  const action = await agent.chooseAction(observe(game.state, "p1"));
  return action.actionId;
};

describe("OP13-004 shared between two decks", () => {
  it("keeps an Elbaph opening hand holding a giant", async () => {
    const game = scenario()
      .decks(ELBAPH, OPPONENT)
      .seed("op13-sabo-keep")
      .withHand("p1", [
        instance("saul", "OP17-089"),
        instance("nami", "OP17-086"),
        ...copies(3, "OP17-095", "zoro"),
      ])
      .allowPartialState()
      .build();

    const decided = await decideFor(game);
    const chosen = game
      .legalActions()
      .find((action) => action.actionId === decided);
    expect(chosen?.type).toBe("mulligan-decision");
    expect(chosen).toMatchObject({ decision: "keep" });
  });

  it("mulligans an Elbaph hand of nothing but 2-drops", async () => {
    const game = scenario()
      .decks(ELBAPH, OPPONENT)
      .seed("op13-sabo-mulligan")
      .withHand("p1", [
        ...copies(3, "OP17-095", "zoro"),
        ...copies(2, "OP17-084", "chopper"),
      ])
      .allowPartialState()
      .build();

    const decided = await decideFor(game);
    const chosen = game
      .legalActions()
      .find((action) => action.actionId === decided);
    expect(chosen).toMatchObject({
      type: "mulligan-decision",
      decision: "mulligan",
    });
  });

  it("still applies the ST-35 mulligan rule to the ST-35 list", async () => {
    const game = scenario()
      .decks(ST35, OPPONENT)
      .seed("st35-keep")
      .withHand("p1", [
        instance("koala", "ST35-004"),
        ...copies(4, "OP13-005", "inazuma"),
      ])
      .allowPartialState()
      .build();

    const decided = await decideFor(game);
    const chosen = game
      .legalActions()
      .find((action) => action.actionId === decided);
    expect(chosen).toMatchObject({
      type: "mulligan-decision",
      decision: "keep",
    });
  });
});

describe("the Elbaph rank layer", () => {
  it("plays the giant before the 2-drop that the giant grows", async () => {
    const game = scenario()
      .decks(ELBAPH, OPPONENT)
      .seed("op13-sabo-order")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withLife("p1", copies(4, "OP17-086", "life"))
      // p2 needs >0 Life; at 0 Life from bareTable(), lethal-close suppresses normal play ordering.
      .withLife("p2", copies(4, "OP17-086", "opponent-life"))
      .withHand("p1", [
        instance("zoro", "OP17-095"),
        instance("saul", "OP17-089"),
      ])
      .build();

    const decided = await decideFor(game);
    const chosen = game
      .legalActions()
      .find((action) => action.actionId === decided);
    expect(chosen).toMatchObject({
      type: "play-card",
      cardInstanceId: "saul",
    });
  });

  it("does not rest six DON!! for a K.O. with nothing in range", async () => {
    const game = scenario()
      .decks(ELBAPH, OPPONENT)
      .seed("op13-sabo-kong-gun")
      .atTurn(13, { active: "p1" })
      .bareTable()
      .withLife("p1", copies(4, "OP17-086", "life"))
      .withBoard("p1", [character("saul", "OP17-089")])
      .withHand("p1", [instance("kong-gun", "OP17-098")])
      .build();

    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceCardNumber === "OP17-098",
        ),
    ).toBe(true);

    const decided = await decideFor(game);
    const chosen = game
      .legalActions()
      .find((action) => action.actionId === decided);
    expect(chosen?.type).not.toBe("activate-main");
  });

  it("puts the last DON!! on the Leader rather than on a 1-cost body", async () => {
    const game = scenario()
      .decks(ELBAPH, OPPONENT)
      .seed("op13-sabo-aura-last-don")
      // Turn 5 keeps the test inside the ramp window where don-reservation is active.
      .atTurn(5, { active: "p1" })
      .bareTable()
      .withLife("p1", copies(3, "OP17-086", "life"))
      // p2 needs >1 Life because don-reservation is gated on opponent being above 1 Life.
      .withLife("p2", copies(4, "OP17-086", "opp-life"))
      .withBoard("p1", [
        character("saul", "OP17-089"),
        character("zoro", "OP17-095"),
      ])
      .withHand("p1", [instance("nami", "OP17-086")])
      .withDonDeck("p1", 9)
      .withDon("p1", { rested: 4 })
      .build();

    const actions = game.legalActions();
    expect(
      actions.some(
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "nami",
      ),
    ).toBe(true);
    expect(
      actions.some(
        (action) =>
          action.type === "attach-don" &&
          action.targetInstanceId === "p1-leader",
      ),
    ).toBe(true);

    const decided = await decideFor(game);
    expect(actions.find((action) => action.actionId === decided)).toMatchObject(
      { type: "attach-don", targetInstanceId: "p1-leader" },
    );
  });

  it("plays the giant the last DON!! would price out, rather than the aura", async () => {
    const game = scenario()
      .decks(ELBAPH, OPPONENT)
      .seed("op13-sabo-aura-over-giant")
      .atTurn(6, { active: "p1" })
      .bareTable()
      .withLife("p1", copies(3, "OP17-086", "life"))
      .withLife("p2", copies(4, "OP17-086", "opp-life"))
      .withBoard("p1", [character("saul", "OP17-089")])
      .withHand("p1", [
        instance("loki", "OP17-119"),
        instance("nami", "OP17-086"),
      ])
      .withDonDeck("p1", 4)
      .withDon("p1", { rested: 0 })
      .build();

    const actions = game.legalActions();
    expect(
      actions.some(
        (action) =>
          action.type === "play-card" && action.cardInstanceId === "loki",
      ),
    ).toBe(true);

    const decided = await decideFor(game);
    expect(actions.find((action) => action.actionId === decided)).toMatchObject(
      { type: "play-card", cardInstanceId: "loki" },
    );
  });
});

describe("the price of an Elbaph giant in Counter cards", () => {
  function giantUnderAttack(board: ReturnType<typeof character>[]) {
    return (
      scenario()
        .decks(ELBAPH, OPPONENT)
        .seed("op13-sabo-giant-price")
        .atTurn(6, { active: "p2" })
        // p1 must be at <=3 Life; at 4+ Life the policy vetoes Counters to take Life instead.
        .withLife("p1", 3)
        .withBoard("p1", board)
        .withBoard("p2", [character("attacker", "OP17-095")])
        .withHand("p1", [
          instance("nami-a", "OP17-086"),
          instance("nami-b", "OP17-086"),
        ])
        .withActiveAttack(
          {
            attackerPlayerId: "p2",
            defenderPlayerId: "p1",
            attackerInstanceId: "attacker",
            targetInstanceId: "saul",
            attackPower: 7_500,
            counterPower: 0,
          },
          "counter",
        )
        .build()
    );
  }

  it("spends two Counter cards on the giant holding a 2-drop up", async () => {
    const game = giantUnderAttack([
      character("saul", "OP17-089"),
      character("zoro", "OP17-095"),
    ]);
    const actions = game.legalActions();
    expect(actions.some((action) => action.type === "counter")).toBe(true);

    const decided = await decideFor(game);
    expect(actions.find((action) => action.actionId === decided)).toMatchObject(
      { type: "counter" },
    );
  });

  it("pays the ordinary one-card price for a giant holding nothing up", async () => {
    const game = giantUnderAttack([character("saul", "OP17-089")]);
    const actions = game.legalActions();
    expect(actions.some((action) => action.type === "counter")).toBe(true);

    const decided = await decideFor(game);
    expect(actions.find((action) => action.actionId === decided)).toMatchObject(
      { type: "pass" },
    );
  });
});
