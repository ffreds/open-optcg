import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { character, copies, covers, scenario } from "./support/index.js";

// Bandai OP16 Q&A & CR 10-1-4-1: a wildcard Leader can gain [Blocker] and rest to redirect an attack on another card.

const DECK = "(Green/Blue) Monkey.D.Luffy - Official Feature Deck";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";
const WILDCARD = "SEALED-LUFFY";

const defending = (seed: string, leader?: string) => {
  const builder = scenario()
    .decks(DECK, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .bareTable()
    .withLife("p1", copies(4, "OP16-011", "life"))
    .withBoard("p1", [
      character("buggy", "OP16-048"),
      character("vista", "OP16-011", { rested: true }),
    ])
    .withBoard("p2", [character("attacker", "ST31-002")]);
  return leader ? builder.withLeader("p1", leader) : builder;
};

describe("OP16-048 Buggy granting [Blocker] to a Leader", () => {
  covers("OP16-048", "[On Play]");

  it("offers the grant to a Leader with every card name", () => {
    const game = defending("op16-048-leader-offer", WILDCARD).build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "vista",
    });

    expect(game.state.pendingEffect).toMatchObject({
      kind: "grant-prisoner-blocker",
      eligibleInstanceIds: ["p1-leader"],
    });
    expect(game.summaries("p1")).toContain(
      "Give Monkey.D.Luffy Blocker for this turn",
    );
  });

  it("lets that Leader block an attack on a Character and take it to Life", () => {
    const game = defending("op16-048-leader-block", WILDCARD).build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "vista",
    });
    game.play({ type: "resolve-effect", optionId: "p1-leader" });

    expect(observe(game.state, "p1").self.leader.effectiveKeywords).toContain(
      "Blocker",
    );

    game.play({ type: "block", blockerInstanceId: "p1-leader" });
    expect(game.events).toContainEqual({
      type: "attack-blocked",
      playerId: "p1",
      blockerInstanceId: "p1-leader",
    });
    expect(game.state.players.p1.leaderRested).toBe(true);
    expect(game.state.activeAttack?.targetInstanceId).toBe("p1-leader");

    game.pass();
    expect(game.state.activeAttack).toBeNull();
    expect(game.events).toContainEqual(
      expect.objectContaining({
        type: "battle-resolved",
        targetInstanceId: "p1-leader",
        outcome: "damage",
      }),
    );
    expect(game.state.players.p1.life).toHaveLength(3);
    expect(
      game.state.players.p1.board.map((card) => card.instanceId),
    ).toContain("vista");
  });

  it("does not let the granted Leader block an attack on itself", () => {
    const game = defending("op16-048-leader-self", WILDCARD).build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    game.play({ type: "resolve-effect", optionId: "p1-leader" });

    expect(
      game.legalActions("p1").some((action) => action.type === "block"),
    ).toBe(false);
  });

  it("is not offered to a rested Leader", () => {
    const game = defending("op16-048-leader-rested", WILDCARD)
      .withRestedLeader("p1")
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "vista",
    });

    expect(game.state.pendingEffect).toBeNull();
    expect(
      game.legalActions("p1").some((action) => action.type === "block"),
    ).toBe(false);
  });

  it("gives an ordinary Leader nothing to block with", () => {
    const game = defending("op16-048-leader-plain").build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "vista",
    });

    expect(game.state.pendingEffect).toBeNull();
    expect(
      game.legalActions("p1").some((action) => action.type === "block"),
    ).toBe(false);
  });
});

describe("OP16-048 Buggy's [Blocker] for a Prisoner, once Buggy has gone", () => {
  // The grant lasts the turn whatever happens to Buggy, so the log has to
  // record it: without the event, a Prisoner blocking after Buggy is K.O.'d
  // has a [Blocker] nothing on the table explains.
  const game = () =>
    scenario()
      .decks(DECK, OPPONENT)
      .seed("op16-048-grant-outlasts-buggy")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withBoard("p1", [
        character("buggy", "OP16-048", { rested: true }),
        character("prisoner", "OP16-042"),
      ])
      .withBoard("p2", [
        character("first", "EB04-007"),
        character("second", "EB04-007"),
      ])
      .build();

  it("logs the [Blocker] it gives, and the Prisoner keeps it after Buggy is K.O.'d", () => {
    const table = game();
    table.play({
      type: "attack",
      attackerInstanceId: "first",
      targetInstanceId: "buggy",
    });
    table.play({ type: "resolve-effect", optionId: "prisoner" });
    expect(table.events).toContainEqual({
      type: "keyword-granted",
      playerId: "p1",
      targetInstanceId: "prisoner",
      targetCardNumber: "OP16-042",
      keyword: "Blocker",
      expiresAtTurn: 12,
      sourceCardNumber: "OP16-048",
    });
    table.pass();
    table.pass();
    expect(table.state.players.p1.board.map((card) => card.instanceId)).toEqual(
      ["prisoner"],
    );

    table.play({ type: "attack", attackerInstanceId: "second" });
    table.play({ type: "block", blockerInstanceId: "prisoner" });
    expect(table.events).toContainEqual({
      type: "attack-blocked",
      playerId: "p1",
      blockerInstanceId: "prisoner",
    });
  });
});
