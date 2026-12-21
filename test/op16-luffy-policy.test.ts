import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import {
  policiesForDeck,
  policyContext,
  RegistryRulesAgent,
} from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, copies, instance, scenario } from "./support/index.js";

function contributions(
  state: Parameters<typeof observe>[0],
  moduleIds: string | readonly string[],
  viewer: "p1" | "p2" = "p1",
): { action: LegalAction; score: number; reason: string | undefined }[] {
  const wanted = typeof moduleIds === "string" ? [moduleIds] : moduleIds;
  const observation = observe(state, viewer);
  const context = policyContext(observation);
  const leader = observation.self.leader.cardNumber;
  const registered = policiesForDeck(leader);
  const modules = wanted.map((id) => {
    const module = registered.find((candidate) => candidate.id === id);
    if (!module) throw new Error(`no module ${id} for ${leader}`);
    return module;
  });
  return observation.legalActions.flatMap((action) =>
    modules.flatMap((module) => {
      const ranked = module.rank?.(context, action);
      const vetoed = module.veto?.(context, action);
      if (ranked === undefined && vetoed === undefined) return [];
      const score = typeof ranked === "number" ? ranked : (ranked?.score ?? 0);
      const reason =
        typeof ranked === "object" ? ranked.reason : (vetoed ?? undefined);
      return [{ action, score, reason }];
    }),
  );
}

async function chosen(
  state: Parameters<typeof observe>[0],
  viewer: "p1" | "p2" = "p1",
): Promise<LegalAction> {
  const observation = observe(state, viewer);
  const agent = new RegistryRulesAgent(observation.self.leader.cardNumber);
  const action = await agent.chooseAction(observation);
  const found = observation.legalActions.find(
    (candidate) => candidate.actionId === action.actionId,
  );
  if (!found) throw new Error(`agent chose an action not on offer`);
  return found;
}

// bareTable() empties decks, so Life must use explicit cards rather than a count (which silently produces 0 Life).
function luffyTurn(options: {
  hand?: ReturnType<typeof instance>[];
  selfBoard?: ReturnType<typeof character>[];
  opponentBoard?: ReturnType<typeof character>[];
  don?: { active?: number; rested?: number };
}) {
  const life = (player: "p1" | "p2") => copies(4, "OP16-042", `${player}-life`);
  const scene = scenario()
    .decks(
      "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
      "(Green) Roronoa Zoro - OP17 Post-Ban List",
    )
    .seed("op16-luffy-policy")
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", life("p1"))
    .withLife("p2", life("p2"))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand ?? []);
  const rested = options.don?.rested ?? 0;
  return rested > 0 ? scene.withDon("p1", { rested }) : scene;
}

const MR_1 = "OP16-054";
const PRISONER = "OP16-042";
const GRAVITY_BLADE = "OP06-058";

describe("own-board removal, format-wide", () => {
  it("refuses to bottom its own Character and leaves the opponent's standing", async () => {
    const game = luffyTurn({
      hand: [instance("gravity", GRAVITY_BLADE)],
      selfBoard: [character("mine", MR_1)],
      opponentBoard: [character("theirs", "OP12-034")],
    }).build();
    game.play({ type: "activate-main", sourceCardNumber: GRAVITY_BLADE });

    const opinions = contributions(game.state, "own-board-removal").filter(
      (entry) => entry.action.type === "resolve-effect",
    );
    const own = opinions.filter(
      (entry) =>
        entry.action.type === "resolve-effect" &&
        entry.action.option.kind === "card" &&
        entry.action.option.owner === "self",
    );
    const theirs = opinions.filter(
      (entry) =>
        entry.action.type === "resolve-effect" &&
        entry.action.option.kind === "card" &&
        entry.action.option.owner === "opponent",
    );

    expect(own).not.toHaveLength(0);
    for (const entry of own)
      expect(entry.reason).toContain("your own Character");
    expect(theirs).toHaveLength(0);

    const action = await chosen(game.state);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option.kind === "card" && action.option.owner).toBe(
      "opponent",
    );
  });
});

describe("OP16 Green/Blue Luffy deck rules", () => {
  it("attacks a Character when the format rules have hidden every Leader hit", async () => {
    // OP16-056 (cost 4, 5000 power, rested) triggers threat-removal (cost >= 4) while staying below Buggy's 6000 power.
    const game = luffyTurn({
      selfBoard: [character("buggy", "OP16-048")],
      opponentBoard: [character("engine", "OP16-056", { rested: true })],
    }).build();

    const hidden = contributions(game.state, "threat-removal").filter(
      (entry) =>
        entry.action.type === "attack" &&
        entry.action.targetInstanceId === "engine",
    );
    expect(hidden).not.toHaveLength(0);
    for (const entry of hidden) expect(entry.score).toBeGreaterThan(0);

    const action = await chosen(game.state);
    expect(action.type).toBe("attack");
    if (action.type !== "attack") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("engine");
  });

  it("declines Crocodile's return cost when the only body on the board is dear", async () => {
    const game = luffyTurn({
      hand: [instance("croc", "OP16-045"), instance("mr1", MR_1)],
      selfBoard: [character("buggy", "OP16-048")],
    }).build();
    game.play({ type: "play-card", cardNumber: "OP16-045" });

    const opinions = contributions(game.state, "op16-luffy-crocodile");
    const dear = opinions.filter(
      (entry) =>
        entry.action.type === "resolve-effect" &&
        entry.action.option.kind === "card" &&
        (entry.action.option.card.cost ?? 0) > 2,
    );
    expect(dear).not.toHaveLength(0);
    for (const entry of dear) expect(entry.score).toBeLessThan(0);

    const action = await chosen(game.state);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option.kind).toBe("skip");
  });

  it("pays Crocodile's return cost with a body no dearer than the one it buys", async () => {
    const game = luffyTurn({
      hand: [instance("croc", "OP16-045"), instance("mr1", MR_1)],
      selfBoard: [character("mr2", "OP16-055")],
    }).build();
    game.play({ type: "play-card", cardNumber: "OP16-045" });

    const action = await chosen(game.state);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option.kind === "card" && action.option.card.cardNumber).toBe(
      "OP16-055",
    );
  });

  it("holds Prisoner of Impel Down rather than paying six DON!! for it", async () => {
    const game = luffyTurn({
      hand: [instance("prisoner", PRISONER), instance("hancock", "OP16-032")],
    }).build();

    const prisoner = contributions(game.state, "op16-luffy-prisoner").filter(
      (entry) =>
        entry.action.type === "play-card" &&
        entry.action.cardInstanceId === "prisoner",
    );
    expect(prisoner).not.toHaveLength(0);
    for (const entry of prisoner) {
      expect(entry.score).toBeLessThan(0);
      expect(entry.reason).toContain("Buggy's free body");
    }

    const action = await chosen(game.state);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("hancock");
  });
  it("switches on a [DON!! x1] attacker before the attack step", async () => {
    const game = luffyTurn({
      selfBoard: [character("luffy", "OP16-034")],
    }).build();

    const vetoes = contributions(game.state, "dead-attachment").filter(
      (entry) =>
        entry.action.type === "attach-don" &&
        entry.action.targetInstanceId === "luffy",
    );
    expect(vetoes).toHaveLength(0);

    const action = await chosen(game.state);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("luffy");
  });

  it("develops before it switches on, because its plays draw cards", async () => {
    // 3 DON!! affords the cost-2 play while staying short of the 4 DON!! OP16-034 needs to beat a 5000 Leader.
    const game = luffyTurn({
      hand: [instance("mr1", MR_1)],
      selfBoard: [character("luffy", "OP16-034")],
    })
      .withDonDeck("p1", 7)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("mr1");
  });

  it("switches on the body that can attack, not the one played this turn", async () => {
    // atTurn(6) advances to turn 7 when making p1 active, so playedTurn: 7 is required for summoning sickness.
    const game = luffyTurn({
      selfBoard: [
        character("sick", MR_1, { playedTurn: 7 }),
        character("luffy", "OP16-034"),
      ],
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("luffy");
  });

  it("spreads DON!! one per body rather than stacking a second on the same one", async () => {
    const game = luffyTurn({
      selfBoard: [
        character("luffy", "OP16-034"),
        character("bentham", "OP16-055"),
      ],
    })
      .withGivenDon("p1", "luffy", 1)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("bentham");
  });
});

function characterUnderAttack(options: {
  body: string;
  attackPower: number;
  bodyPower: number;
}) {
  return scenario()
    .decks(
      "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
      "(Blue/Yellow) Nami - Official Feature Deck",
    )
    .seed(`op16-luffy-save-${options.body}-${options.attackPower}`)
    .bareTable()
    .atTurn(8, { active: "p2" })
    .withLife("p1", copies(4, "OP11-003", "p1-life"))
    .withLife("p2", copies(4, "OP11-003", "p2-life"))
    .withBoard("p1", [character("body", options.body)])
    .withHand("p1", copies(2, "OP16-042", "p1-counter"))
    .withActiveAttack({
      attackerPlayerId: "p2",
      defenderPlayerId: "p1",
      attackerInstanceId: "p2-leader",
      targetInstanceId: "body",
      attackPower: options.attackPower,
      counterPower: 0,
    })
    .build();
}

function atCounterStep(game: ReturnType<typeof characterUnderAttack>) {
  game.play({ type: "pass" });
  return game;
}

describe("what a Character is worth saving for", () => {
  it("pays past the one-card budget for a body the deck is built around", async () => {
    const game = characterUnderAttack({
      body: "OP16-045",
      bodyPower: 6_000,
      attackPower: 7_001,
    });
    atCounterStep(game);
    const action = await new RegistryRulesAgent("OP16-022").chooseAction(
      observe(game.state, "p1"),
    );

    expect(action.type).toBe("counter");
  });

  it("saves the Blocker wall, which the protected set never named", async () => {
    const game = characterUnderAttack({
      body: "OP16-042",
      bodyPower: 6_000,
      attackPower: 7_000,
    });
    atCounterStep(game);
    const action = await new RegistryRulesAgent("OP16-022").chooseAction(
      observe(game.state, "p1"),
    );

    expect(action.type).toBe("counter");
  });
});

function luffyTurnAgainstLife(
  opponentLife: number,
  options: Parameters<typeof luffyTurn>[0],
) {
  return scenario()
    .decks(
      "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
      "(Green) Roronoa Zoro - OP17 Post-Ban List",
    )
    .seed("op16-luffy-policy-lethal")
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", copies(4, "OP16-042", "p1-life"))
    .withLife("p2", copies(opponentLife, "OP16-042", "p2-life"))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand ?? []);
}

const MR_2 = "OP16-055";
const LEADER_ID = "OP16-022";
const IVANKOV = "OP16-026";
const CULVERIN = "OP11-061";
const MR_3 = "OP16-056";

describe("sequencing the Leader's refund", () => {
  it("pays a second cost before refunding, rather than refunding one DON!!", async () => {
    const game = luffyTurn({
      hand: [instance("mr1", MR_1)],
      don: { rested: 1 },
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("mr1");
  });

  it("refunds the moment two DON!! are rested, before the next play", async () => {
    const game = luffyTurn({
      selfBoard: [character("prisoner", "OP16-042", { rested: true })],
      hand: [instance("mr1", MR_1)],
      don: { rested: 2 },
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe("OP16-022");
  });

  it("takes a single refund once nothing else this turn will pay a cost", async () => {
    const game = luffyTurn({
      selfBoard: [character("bentham", MR_2)],
      don: { rested: 1 },
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe("OP16-022");
  });

  it("develops before it lifts a body that could already swing next turn", async () => {
    const game = luffyTurn({
      hand: [instance("ivankov", IVANKOV)],
      selfBoard: [character("bentham", MR_2)],
    })
      .withDonDeck("p1", 6)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("play-card");
    if (action.type !== "play-card") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("ivankov");
  });

  it("converts before developing when the DON!! on hand buys the last hits", async () => {
    const game = luffyTurnAgainstLife(1, {
      hand: [instance("ivankov", IVANKOV)],
      selfBoard: [character("bentham", MR_2)],
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("bentham");
  });
});

describe("what the leftover DON!! buys", () => {
  it("switches on Mr.2 ahead of a Mr.1 whose clause a short hand cannot meet", async () => {
    const game = luffyTurn({
      selfBoard: [character("mr1", MR_1), character("bentham", MR_2)],
    })
      .withDonDeck("p1", 9)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("bentham");
  });

  it("attacks with a bare Leader rather than switching on a Mr.1 that stays short", async () => {
    const game = luffyTurn({
      selfBoard: [character("mr1", MR_1)],
    })
      .withDonDeck("p1", 9)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attack");
    if (action.type !== "attack") throw new Error("unreachable");
    expect(action.attackerInstanceId).toBe("p1-leader");
  });
});

describe("the board-control Events", () => {
  it("holds Culverin when its only target is a one-cost body", async () => {
    const game = luffyTurn({
      hand: [instance("culverin", CULVERIN)],
      opponentBoard: [character("nami", "OP01-016")],
    }).build();

    const action = await chosen(game.state);
    expect(
      action.type === "activate-main" && action.sourceCardNumber === CULVERIN,
    ).toBe(false);
  });

  it("casts Culverin on a Blocker", async () => {
    const game = luffyTurn({
      hand: [instance("culverin", CULVERIN)],
      opponentBoard: [character("croc", "OP16-045")],
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("activate-main");
    if (action.type !== "activate-main") throw new Error("unreachable");
    expect(action.sourceCardNumber).toBe(CULVERIN);
  });

  it("swings with Mr.3 before trashing it for the draw and the lock", async () => {
    const game = luffyTurn({
      selfBoard: [character("mr3", MR_3)],
      opponentBoard: [character("buggy", "OP16-048")],
    }).build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attack");
  });

  it("aims Mr.3's lock at the biggest opposing attacker, not the first offered", async () => {
    const game = luffyTurn({
      selfBoard: [character("mr3", MR_3, { rested: true })],
      opponentBoard: [character("small", MR_1), character("big", "OP16-048")],
    }).build();
    game.play({ type: "activate-main", sourceCardNumber: MR_3 });

    let action = await chosen(game.state);
    while (action.type === "resolve-effect" && action.option.kind !== "card") {
      game.play({ type: "resolve-effect", optionId: action.optionId });
      action = await chosen(game.state);
    }
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option.kind === "card" && action.option.card.instanceId).toBe(
      "big",
    );
  });
});

describe("what a full board gives up", () => {
  it("refuses a Mr.1 that would replace the Mr.2 swinging at the Leader", async () => {
    const game = luffyTurn({
      hand: [instance("mr1-hand", MR_1)],
      selfBoard: [
        character("bentham", MR_2),
        character("croc-a", "OP16-045"),
        character("croc-b", "OP16-045"),
        character("buggy-a", "OP16-048"),
        character("buggy-b", "OP16-048"),
      ],
    }).build();

    const observation = observe(game.state, "p1");
    const context = policyContext(observation);
    const module = policiesForDeck(LEADER_ID).find(
      (candidate) => candidate.id === "op16-luffy-board",
    );
    if (!module) throw new Error("no op16-luffy-board module");
    const play = observation.legalActions.find(
      (action) =>
        action.type === "play-card" && action.cardInstanceId === "mr1-hand",
    );
    expect(play).toBeDefined();
    expect(module.veto?.(context, play!)).toContain("swings for no more");

    const action = await chosen(game.state);
    expect(action.type).not.toBe("play-card");
  });

  it("gives up a Mr.1 rather than the Mr.2 when a swap does go through", async () => {
    const game = luffyTurn({
      hand: [instance("buggy", "OP16-048")],
      selfBoard: [
        character("bentham", MR_2),
        character("mr1", MR_1),
        character("croc-a", "OP16-045"),
        character("croc-b", "OP16-045"),
        character("ivankov", IVANKOV),
      ],
    }).build();
    game.play({ type: "play-card", cardNumber: "OP16-048" });

    const kept = contributions(game.state, "op16-luffy-board").filter(
      (entry) =>
        entry.action.type === "resolve-effect" &&
        entry.action.option.kind === "card" &&
        entry.action.option.card.instanceId === "bentham",
    );
    expect(kept).not.toHaveLength(0);
    for (const entry of kept) expect(entry.score).toBeLessThan(0);

    const action = await chosen(game.state);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option.kind === "card" && action.option.card.instanceId).toBe(
      "mr1",
    );
  });
});
