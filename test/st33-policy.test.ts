import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import {
  policiesForDeck,
  policyContext,
  RegistryRulesAgent,
} from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, copies, instance, scenario } from "./support/index.js";

function contribution(
  state: Parameters<typeof observe>[0],
  moduleId: string,
  cardInstanceId: string,
): { score: number; reason: string | undefined } | undefined {
  const observation = observe(state, "p1");
  const context = policyContext(observation);
  const module = policiesForDeck(observation.self.leader.cardNumber).find(
    (candidate) => candidate.id === moduleId,
  );
  if (!module) throw new Error(`no module ${moduleId}`);
  return observation.legalActions.flatMap((action: LegalAction) => {
    if (action.type !== "play-card") return [];
    if (action.cardInstanceId !== cardInstanceId) return [];
    const ranked = module.rank?.(context, action);
    if (ranked === undefined) return [];
    const score = typeof ranked === "number" ? ranked : ranked.score;
    const reason = typeof ranked === "object" ? ranked.reason : undefined;
    return [{ score, reason }];
  })[0];
}

function st33Turn(
  options: {
    opponentBoard?: ReturnType<typeof character>[];
    hand?: ReturnType<typeof instance>[];
  } = {},
) {
  return scenario()
    .decks(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
    )
    .seed("st33-play-rules")
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", copies(4, "OP11-003", "p1-life"))
    .withLife("p2", copies(4, "OP11-003", "p2-life"))
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand ?? [])
    .build();
}

describe("ST33 play ordering", () => {
  it("prefers Garp only when its free play has a body to bring with it", () => {
    const withFollowUp = st33Turn({
      hand: [instance("garp", "ST33-005"), instance("saul", "OP12-050")],
    });
    expect(
      contribution(withFollowUp.state, "st33#garp-follow-up", "garp")?.score,
    ).toBeGreaterThan(0);

    const alone = st33Turn({
      hand: [instance("garp", "ST33-005"), instance("ice", "EB04-028")],
    });
    expect(
      contribution(alone.state, "st33#garp-follow-up", "garp"),
    ).toBeUndefined();
  });

  it("prefers Borsalino only while its discount is actually applied", () => {
    const undiscounted = st33Turn({
      hand: [instance("borsalino", "ST33-004")],
    });
    expect(
      contribution(undiscounted.state, "st33#borsalino-discount", "borsalino"),
    ).toBeUndefined();
  });

  it("scores a two-for-one bottoming above a one-for-one", () => {
    const posed = st33Turn({
      opponentBoard: [
        character("cheap-a", "ST31-003"),
        character("cheap-b", "ST31-003"),
      ],
      hand: [instance("smoker", "ST33-003"), instance("bluegrass", "EB04-026")],
    });

    const smoker = contribution(posed.state, "st33#bottoming-target", "smoker");
    const bluegrass = contribution(
      posed.state,
      "st33#bottoming-target",
      "bluegrass",
    );

    expect(smoker?.score ?? 0).toBeGreaterThan(bluegrass?.score ?? 0);
  });

  it("does not commit the turn to the big Kuzan just because the board is not empty", () => {
    const posed = st33Turn({
      opponentBoard: [character("body", "ST31-002")],
      hand: [instance("kuzan", "OP12-043"), instance("saul", "OP12-050")],
    });

    expect(
      policiesForDeck(observe(posed.state, "p1").self.leader.cardNumber).map(
        (module) => module.id,
      ),
    ).not.toContain("st33#kuzan-lock-target");

    expect(
      contribution(posed.state, "st33#develop-by-value", "kuzan")?.score,
    ).toBeGreaterThan(0);
  });
});

describe("ST33 Counter window", () => {
  const ICE_BLOCK = "OP12-057";
  const BORSALINO = "ST33-004";
  const JANGO = "OP12-045";

  function borsalinoUnderAttack(attackPower: number) {
    return scenario()
      .decks(
        "(Blue) Kuzan - Starter Deck 33",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("st33-counter")
      .bareTable()
      .atTurn(8, { active: "p2" })
      .withLife("p1", copies(4, "OP11-003", "p1-life"))
      .withLife("p2", copies(4, "OP11-003", "p2-life"))
      .withBoard("p1", [character("threatened", BORSALINO)])
      .withBoard("p2", [character("attacker", "ST31-004")])
      .withHand("p1", [
        instance("ice", ICE_BLOCK),
        instance("j1", JANGO),
        instance("j2", JANGO),
      ])
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "threatened",
          attackPower,
          counterPower: 0,
        },
        "counter",
      )
      .build();
  }

  it("spends Ice Block to keep a protected body 3001 short", async () => {
    const game = borsalinoUnderAttack(9_000);
    const agent = new RegistryRulesAgent("OP12-040");

    const action = await agent.chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-counter-event",
      eventInstanceId: "ice",
    });
  });

  it("lets it go once no single card closes the gap", async () => {
    const game = borsalinoUnderAttack(11_000);
    const agent = new RegistryRulesAgent("OP12-040");

    const action = await agent.chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("pass");
    expect(agent.lastDecision?.reasons.join(" ")).toMatch(
      /replaceable Character/,
    );
  });
});
