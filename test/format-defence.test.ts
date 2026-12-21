import { describe, expect, it } from "vitest";
import { St31RulesAgent, tactics } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, copies, scenario } from "./support/index.js";
import { blankState, view } from "./format-support.js";

describe("Counter threshold arithmetic", () => {
  const t = tactics(view(blankState()));

  it("puts the thresholds where whole Counter cards are added", () => {
    expect(t.cardsToSurviveLeaderHit(5_000)).toBe(1);
    expect(t.cardsToSurviveLeaderHit(6_000)).toBe(1);
    expect(t.cardsToSurviveLeaderHit(7_000)).toBe(2);
    expect(t.cardsToSurviveLeaderHit(8_000)).toBe(2);
    expect(t.cardsToSurviveLeaderHit(9_000)).toBe(3);
  });

  it("makes the value of one DON!! depend on where it lands", () => {
    const gain = (power: number) =>
      t.cardsToSurviveLeaderHit(power + 1_000) -
      t.cardsToSurviveLeaderHit(power);
    expect(gain(6_000)).toBe(1);
    expect(gain(5_000)).toBe(0);
    expect(gain(8_000)).toBe(1);
    expect(gain(7_000)).toBe(0);
  });

  it("charges nothing for an attack the defender already survives", () => {
    expect(t.cardsToSurviveLeaderHit(4_000)).toBe(0);
  });
});

function blockWindow(options: {
  life: number;
  selfBoard: ReturnType<typeof character>[];
  opponentBoard?: ReturnType<typeof character>[];
  attackPower: number;
  leaderSpent?: boolean;
}) {
  const rest = (game: ReturnType<typeof scenario>) =>
    options.leaderSpent ? game.withRestedLeader("p2") : game;
  return rest(
    scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Blue) Kuzan - Starter Deck 33",
      )
      .seed("format-block")
      .bareTable()
      .atTurn(6, { active: "p2" })
      .withLife("p1", copies(options.life, "OP11-003", "p1-life"))
      .withLife("p2", copies(4, "OP11-003", "p2-life"))
      .withBoard("p1", options.selfBoard)
      .withBoard("p2", options.opponentBoard ?? [])
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "p2-leader",
        targetInstanceId: "p1-leader",
        attackPower: options.attackPower,
        counterPower: 0,
      }),
  ).build();
}

const SMALL_BLOCKER = "OP17-012";

const BIG_BLOCKER = "OP17-108";

describe("choosing which Blocker to spend", () => {
  it("blocks with the Blocker that survives, not the cheapest body", async () => {
    const game = blockWindow({
      life: 1,
      selfBoard: [
        character("small", SMALL_BLOCKER),
        character("big", BIG_BLOCKER),
      ],
      opponentBoard: [character("second-attacker", "OP12-023")],
      attackPower: 3_000,
    });
    const observation = observe(game.state, "p1");
    expect(
      observation.legalActions.filter((action) => action.type === "block"),
    ).toHaveLength(2);

    const action = await new St31RulesAgent().chooseAction(observation);

    expect(action).toMatchObject({ type: "block", blockerInstanceId: "big" });
  });

  it("falls back to the cheapest body when no Blocker survives the hit", async () => {
    const game = blockWindow({
      life: 1,
      selfBoard: [
        character("small", SMALL_BLOCKER),
        character("big", BIG_BLOCKER),
      ],
      opponentBoard: [character("second-attacker", "OP12-023")],
      attackPower: 5_000,
    });

    const action = await new St31RulesAgent().chooseAction(
      observe(game.state, "p1"),
    );

    expect(action).toMatchObject({ type: "block", blockerInstanceId: "small" });
  });

  it("takes a free block for a deck outside sealed", async () => {
    const game = blockWindow({
      life: 4,
      selfBoard: [character("big", BIG_BLOCKER)],
      attackPower: 3_000,
      leaderSpent: true,
    });
    const agent = new St31RulesAgent();

    const action = await agent.chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "block", blockerInstanceId: "big" });
    expect(agent.lastDecision?.moduleId).toBe("free-block");
  });

  it("still preserves a Blocker that would die for a survivable hit", async () => {
    const game = blockWindow({
      life: 4,
      selfBoard: [character("small", SMALL_BLOCKER)],
      attackPower: 3_000,
      leaderSpent: true,
    });
    const agent = new St31RulesAgent();

    const action = await agent.chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("pass");
    expect(agent.lastDecision?.reasons.join(" ")).toContain(
      "Preserve Blockers",
    );
  });
});
