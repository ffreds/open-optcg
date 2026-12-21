import { describe, expect, it } from "vitest";
import {
  currentPower,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, instance, scenario, type Game } from "./support/index.js";

const DECK = "(Black/Yellow) Marshall.D.Teach - Official Feature Deck";

const defending = (seed: string) =>
  scenario()
    .decks("(Red) Monkey.D.Luffy - Starter Deck 31", DECK)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable();

async function defend(game: Game): Promise<{
  state: GameState;
  chosen: LegalAction[];
}> {
  const agent = new RegistryRulesAgent("OP16-080");
  const chosen: LegalAction[] = [];
  let state = game.state;
  for (let guard = 0; guard < 20; guard += 1) {
    if (state.phase !== "block" && state.phase !== "counter") break;
    const action = await agent.chooseAction(observe(state, "p2"));
    chosen.push(action);
    state = game.submit(action);
  }
  return { state, chosen };
}

const redirectTarget = (chosen: LegalAction[]): string | undefined =>
  chosen
    .filter(
      (action): action is Extract<LegalAction, { type: "resolve-effect" }> =>
        action.type === "resolve-effect",
    )
    .find(
      (action) =>
        action.sourceCardNumber === "OP16-080" &&
        action.option.kind === "card" &&
        action.option.zone !== "hand",
    )?.optionId;

const paidForRedirect = (chosen: LegalAction[]): boolean =>
  chosen.some(
    (action) =>
      action.type === "resolve-effect" &&
      action.sourceCardNumber === "OP16-080" &&
      action.option.kind === "confirm",
  );

describe("OP16-080's redirect, as the rules seat plays it", () => {
  // Attack must be declared via play("attack"), not set via activeAttack, or [On Your Opponent's Attack] will not trigger.
  const traceLikePosition = (seed: string) =>
    defending(seed)
      .withBoard("p2", [
        character("vasco", "OP16-110"),
        character("docq", "OP16-109"),
        character("augur", "OP16-103"),
      ])
      .withBoard("p1", [character("newgate", "OP16-003", { playedTurn: 1 })])
      .withHand("p2", [
        instance("fuel", "OP16-110"),
        instance("finisher", "OP09-093"),
      ])
      .withLife("p2", 4);

  it("points a connecting attack at a payoff body, not at the Leader", async () => {
    const game = traceLikePosition("teach-redirect-payoff").build();
    const life = game.state.players.p2.life.length;
    game.play({
      type: "attack",
      attackerInstanceId: "newgate",
      targetInstanceId: "p2-leader",
    });

    const { state, chosen } = await defend(game);

    expect(paidForRedirect(chosen)).toBe(true);
    expect(redirectTarget(chosen)).not.toBe("p2-leader");
    expect(["vasco", "docq", "augur"]).toContain(redirectTarget(chosen));
    expect(state.players.p2.board).toHaveLength(2);
    expect(state.players.p2.life).toHaveLength(life);
    expect(state.players.p2.hand.map((card) => card.cardNumber)).toContain(
      "OP09-093",
    );
  });

  it("redirects on a single [Trigger] card, because the payoff body refunds it", async () => {
    const game = traceLikePosition("teach-redirect-refund").build();
    game.play({
      type: "attack",
      attackerInstanceId: "newgate",
      targetInstanceId: "p2-leader",
    });

    expect(paidForRedirect((await defend(game)).chosen)).toBe(true);
  });

  it("leaves an attack alone when it is already killing a payoff body", async () => {
    const game = defending("teach-redirect-already-good")
      .withBoard("p2", [character("vasco", "OP16-110", { rested: true })])
      .withBoard("p1", [character("newgate", "OP16-003", { playedTurn: 1 })])
      .withHand("p2", [
        instance("fuel", "OP16-110"),
        instance("more-fuel", "OP16-109"),
        instance("third", "OP16-103"),
      ])
      .withLife("p2", 4)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "newgate",
      targetInstanceId: "vasco",
    });

    const { chosen } = await defend(game);

    expect(paidForRedirect(chosen)).toBe(false);
    expect(redirectTarget(chosen)).toBeUndefined();
  });

  it("leaves an attack alone when it already fails against its target", async () => {
    const game = defending("teach-redirect-whiff")
      .withBoard("p2", [
        character("burgess", "OP09-086", { rested: true }),
        character("vasco", "OP16-110"),
      ])
      .withBoard("p1", [character("sanji", "ST31-001", { playedTurn: 1 })])
      .withTrash("p2", [
        instance("t1", "OP16-109"),
        instance("t2", "OP16-109"),
        instance("t3", "OP16-103"),
        instance("t4", "OP16-103"),
      ])
      .withHand("p2", [
        instance("fuel", "OP16-110"),
        instance("more-fuel", "OP16-109"),
      ])
      .withLife("p2", 4)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "sanji",
      targetInstanceId: "burgess",
    });

    expect(paidForRedirect((await defend(game)).chosen)).toBe(false);
  });
});

describe("OP16-104's copy-power target, as the rules seat names it", () => {
  const attacking = (seed: string) =>
    scenario()
      .decks("(Red) Monkey.D.Luffy - Starter Deck 31", DECK)
      .seed(seed)
      .atTurn(11, { active: "p2" })
      .bareTable();

  async function swing(game: Game): Promise<LegalAction[]> {
    const agent = new RegistryRulesAgent("OP16-080");
    const chosen: LegalAction[] = [];
    let state = game.state;
    for (let guard = 0; guard < 20; guard += 1) {
      if (!state.pendingEffect) break;
      const action = await agent.chooseAction(observe(state, "p2"));
      chosen.push(action);
      state = game.submit(action);
    }
    return chosen;
  }

  const namedTarget = (chosen: LegalAction[]): string | undefined =>
    chosen
      .filter(
        (action): action is Extract<LegalAction, { type: "resolve-effect" }> =>
          action.type === "resolve-effect",
      )
      .find((action) => action.sourceCardNumber === "OP16-104")?.optionId;

  it("names the biggest body on the board, not the first one in the zone", async () => {
    const game = attacking("teach-devon-strongest")
      .withBoard("p2", [character("devon", "OP16-104", { playedTurn: 1 })])
      .withBoard("p1", [
        character("sanji", "OP10-005"),
        character("luffy", "ST21-014", { rested: true }),
      ])
      .build();

    expect(currentPower(game.state, "p2", "devon")).toBe(3000);
    game.play({
      type: "attack",
      attackerInstanceId: "devon",
      targetInstanceId: "p1-leader",
    });

    expect(namedTarget(await swing(game))).toBe("luffy");
    expect(currentPower(game.state, "p2", "devon")).toBe(6000);
  });
});

describe("OP16-110 Vasco Shot's [On K.O.] rest, as the rules seat plays it", () => {
  async function playThrough(game: Game): Promise<LegalAction[]> {
    const agent = new RegistryRulesAgent("OP16-080");
    const chosen: LegalAction[] = [];
    let state = game.state;
    for (let guard = 0; guard < 20; guard += 1) {
      const isBattle = state.phase === "block" || state.phase === "counter";
      if (!isBattle && !state.pendingEffect) break;
      const action = await agent.chooseAction(observe(state, "p2"));
      chosen.push(action);
      state = game.submit(action);
    }
    return chosen;
  }

  const restedTarget = (chosen: LegalAction[]): string | undefined =>
    chosen.find(
      (action): action is Extract<LegalAction, { type: "resolve-effect" }> =>
        action.type === "resolve-effect" &&
        action.sourceCardNumber === "OP16-110" &&
        action.option.kind === "card" &&
        action.option.owner === "opponent",
    )?.optionId;

  it("rests the opponent's most powerful Character, not just the first one offered", async () => {
    // Nami must precede Sanji on p1's board so a first-option fallback picks Nami instead of passing by accident.
    const game = defending("teach-vasco-rest")
      .withBoard("p2", [character("vasco", "OP16-110", { rested: true })])
      .withBoard("p1", [
        character("newgate", "OP16-003", { playedTurn: 1 }),
        character("nami", "OP01-016", { playedTurn: 1 }),
        character("sanji", "OP10-005", { playedTurn: 1 }),
      ])
      .withGivenDon("p1", "nami", 2)
      .withLife("p2", 4)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "newgate",
      targetInstanceId: "vasco",
    });

    const chosen = await playThrough(game);

    expect(restedTarget(chosen)).toBe("sanji");
  });
});
