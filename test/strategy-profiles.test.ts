import { describe, expect, it } from "vitest";
import {
  BUILT_IN_STRATEGY_PROFILES,
  compileProfile,
  LEADERS,
  leadersWithPattern,
  patternOf,
  policiesForDeck,
  prefer,
  registerStrategyProfile,
  resolveProfile,
  strategyProfile,
  type StrategyParams,
} from "@one-piece-sim/agents/local";

const TIERS = new Set(["id", "rank", "veto"]);

describe("strategy profiles", () => {
  it("resolves a chain root-first", () => {
    const { chain } = resolveProfile("red-aggro-luffy-st31");
    expect(chain.map((profile) => profile.id)).toEqual([
      "aggro",
      "red-aggro",
      "red-aggro-luffy-st31",
    ]);
  });

  it("merges parameters child-over-parent, over the root defaults", () => {
    const { params } = resolveProfile("red-aggro-luffy-st31");
    expect(params.leaderCounterBudget).toBe(1);
    expect(params.targetCloseTurn).toBe(5);
    expect(params.targetBoardWidth).toBe(4);
    expect(params.lifeFloor).toBe(2);
    expect(strategyProfile("red-aggro-luffy-st31")?.params).toBeUndefined();
  });

  it("hands a parent's rules the merged parameters, not its own", () => {
    let seen: StrategyParams | undefined;
    registerStrategyProfile({
      id: "test-parent",
      summary: "records what it was given",
      params: { lifeFloor: 9 },
      rules: (params) => {
        seen = params;
        return [prefer("noop").play(() => false)];
      },
    });
    registerStrategyProfile({
      id: "test-child",
      extends: "test-parent",
      summary: "overrides it",
      params: { lifeFloor: 4 },
    });
    compileProfile("test-child");
    expect(seen?.lifeFloor).toBe(4);
  });

  it("compiles one module per layer that has rules", () => {
    expect(compileProfile("red-aggro-luffy-st31").map((m) => m.id)).toEqual([
      "strategy:aggro#press-leader",
      "strategy:aggro#counter-budget",
      "strategy:aggro#board-width",
      "strategy:aggro#don-threshold",
      "strategy:aggro#keep-attacking",
      "strategy:aggro#stabilise",
      "strategy:red-aggro#prefer-rush",
      "strategy:red-aggro#press-unless-lost",
      "strategy:red-aggro#no-late-development",
    ]);
    expect(compileProfile("midrange-unenrolled")).toEqual([]);
    expect(compileProfile("control-unenrolled")).toEqual([]);
  });

  it("never contributes a `decide`, so a deck policy keeps the final say", () => {
    for (const profile of BUILT_IN_STRATEGY_PROFILES) {
      for (const module of compileProfile(profile.id)) {
        // Asserted on keys (not module.decide): omitted via conditional spread, and method access trips @typescript-eslint/unbound-method.
        const tiers = Object.keys(module);
        expect(tiers, `${module.id} must not decide`).not.toContain("decide");
        expect(tiers, `${module.id} must not claim`).not.toContain("owns");
        expect(tiers.every((tier) => TIERS.has(tier))).toBe(true);
      }
    }
  });

  it("rejects an unknown parent rather than truncating the chain", () => {
    registerStrategyProfile({
      id: "test-orphan",
      extends: "nobody",
      summary: "has no parent",
    });
    expect(() => resolveProfile("test-orphan")).toThrow(
      "UNKNOWN_STRATEGY_PROFILE",
    );
  });

  it("agrees with the Leader pattern table for every Leader it claims", () => {
    for (const profile of BUILT_IN_STRATEGY_PROFILES) {
      if (profile.pattern === undefined) continue;
      for (const leader of profile.leaders ?? []) {
        expect(patternOf(leader), `${leader} via ${profile.id}`).toBe(
          profile.pattern,
        );
      }
    }
  });

  it("claims every Leader in the format exactly once", () => {
    const claims = BUILT_IN_STRATEGY_PROFILES.flatMap(
      (profile) => profile.leaders ?? [],
    );
    expect(new Set(claims).size).toBe(claims.length);
    for (const leader of Object.values(LEADERS)) {
      expect(claims, `${leader} has no strategy profile`).toContain(leader);
    }
  });

  it("claims every Leader the pattern table declares", () => {
    const claims = new Set(
      BUILT_IN_STRATEGY_PROFILES.flatMap((profile) => profile.leaders ?? []),
    );
    for (const leader of leadersWithPattern()) {
      expect([...claims], `${leader} has a pattern but no profile`).toContain(
        leader,
      );
    }
  });

  it("registers the compiled layers against the decks that pilot them", () => {
    const ids = policiesForDeck(LEADERS.ST31).map((module) => module.id);
    expect(ids).toContain("strategy:aggro#press-leader");
    expect(ids).toContain("strategy:red-aggro#prefer-rush");
    const st33 = policiesForDeck(LEADERS.ST33).map((module) => module.id);
    expect(st33).not.toContain("strategy:aggro#press-leader");
    expect(st33).toContain("strategy:control#preserve-life");
    expect(st33).toContain("strategy:control-kuzan-st33#stop-the-attacker");
    expect(
      policiesForDeck(LEADERS.NAMI).filter((module) =>
        module.id.startsWith("strategy:"),
      ),
    ).toEqual([]);
    expect(policiesForDeck(LEADERS.ST32).map((module) => module.id)).toContain(
      "strategy:red-aggro-zoro-st32#no-development-in-kill-range",
    );
  });

  it("builds a fresh module per agent, so the Tactics cache cannot leak", () => {
    const [first] = policiesForDeck(LEADERS.ST31).filter((module) =>
      module.id.startsWith("strategy:"),
    );
    const [second] = policiesForDeck(LEADERS.ST31).filter((module) =>
      module.id.startsWith("strategy:"),
    );
    expect(first).toBeDefined();
    expect(first).not.toBe(second);
  });

  it("names every rule, so each is addressable by --disable", () => {
    for (const profile of BUILT_IN_STRATEGY_PROFILES) {
      const ids = compileProfile(profile.id).map((module) => module.id);
      expect(ids.filter((id) => !id.includes("#"))).toEqual([]);
    }
  });

  it("names every built-in profile with a summary", () => {
    for (const profile of BUILT_IN_STRATEGY_PROFILES) {
      expect(strategyProfile(profile.id)).toBe(profile);
      expect(profile.summary.length).toBeGreaterThan(0);
    }
  });
});
