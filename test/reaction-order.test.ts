import { describe, expect, it } from "vitest";
import { getLegalActions } from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import type { PublicEvent } from "@one-piece-sim/protocol";
import { character, instance, scenario, type Game } from "./support/index.js";

const P1 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const P2 = "(Green) Roronoa Zoro - Starter Deck 32";

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

function payTwo(seed: string, board = [character("pudding", "OP08-067")]) {
  const game = scenario()
    .decks(P1, P2)
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable()
    .withLeader("p1", "OP09-061")
    .withBoard("p1", board)
    .withHand("p1", [instance("lightning", "OP09-077")])
    .withBoard("p2", [character("victim", "ST32-004")])
    .build();
  const seen: PublicEvent[] = [];
  const play = (action: Parameters<Game["play"]>[0]) => {
    game.play(action);
    seen.push(...game.events);
  };
  play({ summary: "[OP09-077]" });
  if (effectOptions(game.state).includes("apply")) {
    play({ type: "resolve-effect", optionId: "apply" });
  }
  while (effectOptions(game.state).some((id) => id.startsWith("return-don:"))) {
    play({ type: "resolve-effect" });
  }
  play({ type: "resolve-effect", optionId: "victim" });
  return { game, seen, play };
}

const added = (seen: readonly PublicEvent[]) =>
  seen.flatMap((event) =>
    event.type === "don-added"
      ? [
          {
            source: event.sourceCardNumber,
            count: event.count,
            rested: event.rested,
          },
        ]
      : [],
  );

describe("ordering simultaneous automatic clauses", () => {
  it("asks which DON!!-returned clause resolves first, naming both", () => {
    const { game } = payTwo("order-offer");

    expect(game.state.players.p1.donDeck).toHaveLength(2);
    const offers = getLegalActions(game.state, "p1").filter(
      (action) => action.type === "resolve-effect",
    );
    expect(offers.map((action) => action.optionId)).toEqual([
      "reaction:p1-leader",
      "reaction:pudding",
    ]);
    expect(offers.map((action) => action.summary)).toEqual([
      "Resolve Monkey.D.Luffy [OP09-061]'s effect first",
      "Resolve Charlotte Pudding [OP08-067]'s effect first",
    ]);
    expect(added(game.events)).toEqual([]);
  });

  it("resolves Pudding first when picked, leaving the Leader one DON!!", () => {
    const { game, seen, play } = payTwo("order-pudding");
    const rested = game.state.players.p1.restedDon.length;
    const active = game.state.players.p1.activeDon.length;

    play({ type: "resolve-effect", optionId: "reaction:pudding" });

    expect(game.state.pendingEffect).toBeNull();
    expect(added(seen)).toEqual([
      { source: "OP08-067", count: 1, rested: true },
      { source: "OP09-061", count: 1, rested: false },
    ]);
    expect(game.state.players.p1.donDeck).toHaveLength(0);
    expect(game.state.players.p1.restedDon).toHaveLength(rested + 1);
    expect(game.state.players.p1.activeDon).toHaveLength(active + 1);
  });

  it("resolves the Leader first when picked, and Pudding has nothing left to add", () => {
    const { game, seen, play } = payTwo("order-leader");
    const active = game.state.players.p1.activeDon.length;

    play({ type: "resolve-effect", optionId: "reaction:p1-leader" });

    expect(game.state.pendingEffect).toBeNull();
    expect(added(seen)).toEqual([
      { source: "OP09-061", count: 1, rested: false },
      { source: "OP09-061", count: 1, rested: true },
    ]);
    expect(game.state.players.p1.activeDon).toHaveLength(active + 1);
    expect(
      seen.some(
        (event) =>
          event.type === "ability-triggered" &&
          event.sourceCardNumber === "OP08-067",
      ),
    ).toBe(false);
    // Per Bandai ST34-001#1, a mandatory clause that yields nothing still fires and spends its once-per-turn use.
    expect(
      game.state.oncePerTurn.some((key) => key.includes(":pudding:")),
    ).toBe(true);
  });

  it("does not ask for an order when only one card answers", () => {
    const { game, seen } = payTwo("order-alone", [
      character("bystander", "ST32-004"),
    ]);

    expect(game.state.pendingEffect).toBeNull();
    expect(added(seen).map((entry) => entry.source)).toEqual([
      "OP09-061",
      "OP09-061",
    ]);
  });

  it("refuses a card that is not among the reactions", () => {
    const { game } = payTwo("order-invalid");
    expect(() =>
      game.play({ type: "resolve-effect", optionId: "reaction:victim" }),
    ).toThrow();
  });
});

describe("the Leader, Pudding and Kid on one returned pair", () => {
  it("asks for the order twice, then the last one has nothing left to add", () => {
    const { game, seen, play } = payTwo("order-three", [
      character("pudding", "OP08-067"),
      character("kid", "OP05-074"),
    ]);

    expect(effectOptions(game.state)).toEqual([
      "reaction:p1-leader",
      "reaction:pudding",
      "reaction:kid",
    ]);
    play({ type: "resolve-effect", optionId: "reaction:kid" });
    expect(effectOptions(game.state)).toEqual([
      "reaction:p1-leader",
      "reaction:pudding",
    ]);
    play({ type: "resolve-effect", optionId: "reaction:pudding" });

    expect(game.state.pendingEffect).toBeNull();
    expect(added(seen)).toEqual([
      { source: "OP05-074", count: 1, rested: false },
      { source: "OP08-067", count: 1, rested: true },
    ]);
    // Per Bandai ST34-001#1, the mandatory Leader clause still fires and spends its use even with 0 DON!! left to add.
    expect(game.state.players.p1.donDeck).toHaveLength(0);
    expect(
      seen.some(
        (event) =>
          event.type === "ability-triggered" &&
          event.sourceCardNumber === "OP09-061",
      ),
    ).toBe(false);
    expect(
      game.state.oncePerTurn.some((key) => key.includes(":OP09-061:")),
    ).toBe(true);
  });
});
