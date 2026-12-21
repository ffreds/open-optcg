import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import {
  policiesForDeck,
  policyContext,
  RegistryRulesAgent,
  tactics,
} from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, copies, instance, scenario } from "./support/index.js";

function contributions(
  state: Parameters<typeof observe>[0],
  moduleId: string,
  viewer: "p1" | "p2" = "p1",
): { action: LegalAction; score: number }[] {
  const observation = observe(state, viewer);
  const context = policyContext(observation);
  const module = policiesForDeck(observation.self.leader.cardNumber).find(
    (candidate) => candidate.id === moduleId,
  );
  if (!module) throw new Error(`no module ${moduleId}`);
  return observation.legalActions.flatMap((action) => {
    const ranked = module.rank?.(context, action);
    if (ranked === undefined) return [];
    return [
      {
        action,
        score: typeof ranked === "number" ? ranked : ranked.score,
      },
    ];
  });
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
  if (!found) throw new Error("agent chose an action not on offer");
  return found;
}

const MR_1 = "OP16-054";
const MR_2 = "OP16-055";
const LUFFY = "OP16-034";
const CROCODILE = "OP16-045";

function luffyTurn(options: {
  hand?: ReturnType<typeof instance>[];
  selfBoard?: ReturnType<typeof character>[];
  opponentBoard?: ReturnType<typeof character>[];
  active?: number;
}) {
  const life = (player: "p1" | "p2") => copies(4, "OP16-042", `${player}-life`);
  return scenario()
    .decks(
      "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
      "(Green) Roronoa Zoro - OP17 Post-Ban List",
    )
    .seed("op16-luffy-don-tempo")
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", life("p1"))
    .withLife("p2", life("p2"))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand ?? []);
}

describe("replacement-tempo", () => {
  it("gives up the body played this turn, not the one holding an attack", async () => {
    const game = luffyTurn({
      hand: [instance("croc", CROCODILE)],
      selfBoard: [
        character("mr1-a", MR_1),
        character("mr1-b", MR_1),
        character("mr2", MR_1, { playedTurn: 7 }),
        character("filler-a", CROCODILE),
        character("filler-b", CROCODILE),
      ],
    }).build();
    game.play({ type: "play-card", cardNumber: CROCODILE });

    const opinions = contributions(game.state, "replacement-tempo");
    expect(opinions).not.toHaveLength(0);
    for (const entry of opinions) {
      expect(entry.action.type).toBe("resolve-effect");
      if (entry.action.type !== "resolve-effect")
        throw new Error("unreachable");
      expect(
        entry.action.option.kind === "card" &&
          entry.action.option.card.instanceId,
      ).toBe("mr2");
      expect(entry.score).toBeGreaterThan(0);
    }

    const action = await chosen(game.state);
    expect(action.type).toBe("resolve-effect");
    if (action.type !== "resolve-effect") throw new Error("unreachable");
    expect(action.option.kind === "card" && action.option.card.instanceId).toBe(
      "mr2",
    );
  });

  it("stays silent when every body on the board can still swing", async () => {
    const game = luffyTurn({
      hand: [instance("croc", CROCODILE)],
      selfBoard: [
        character("mr1-a", MR_1),
        character("mr1-b", MR_1),
        character("mr2", MR_2),
        character("filler-a", CROCODILE),
        character("filler-b", CROCODILE),
      ],
    }).build();
    game.play({ type: "play-card", cardNumber: CROCODILE });

    expect(contributions(game.state, "replacement-tempo")).toHaveLength(0);
  });
});

describe("enabling attachment", () => {
  it("develops first, refunds two DON!!, and still lifts the Character over the Leader", async () => {
    const game = luffyTurn({
      hand: [instance("mr1-hand", MR_1)],
      selfBoard: [character("mr1-board", MR_1)],
    })
      .withDonDeck("p1", 7)
      .build();

    const first = await chosen(game.state);
    expect(first.type).toBe("play-card");
    if (first.type !== "play-card") throw new Error("unreachable");
    expect(first.cardInstanceId).toBe("mr1-hand");
    game.play({ type: "play-card", cardNumber: MR_1 });

    const second = await chosen(game.state);
    expect(second.type).toBe("activate-main");
    if (second.type !== "activate-main") throw new Error("unreachable");
    expect(second.sourceCardNumber).toBe("OP16-022");
    game.play({ type: "activate-main", sourceCardNumber: "OP16-022" });
    expect(observe(game.state, "p1").self.activeDon).toBe(3);

    const third = await chosen(game.state);
    expect(third.type).toBe("attach-don");
    if (third.type !== "attach-don") throw new Error("unreachable");
    expect(third.targetInstanceId).toBe("mr1-board");
  });

  it("develops instead when no attachment can finish the conversion", async () => {
    const game = luffyTurn({
      hand: [instance("mr1-hand", MR_1)],
      selfBoard: [character("mr1-board", MR_1)],
    })
      .withDonDeck("p1", 8)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("play-card");
  });
});

describe("donToReach", () => {
  it("prices a [DON!! x1] lift by simulating the attachment, not by dividing", () => {
    const game = luffyTurn({
      selfBoard: [
        character("luffy", LUFFY),
        character("mr1", MR_1),
        character("mr2", MR_2),
      ],
    }).build();
    const observation = observe(game.state, "p1");
    const leader = observation.opponent.leader.currentPower;
    const priced = new Map(
      observation.legalActions.flatMap((action) =>
        action.type === "attack" && action.targetInstanceId === "p2-leader"
          ? [[action.attackerInstanceId, action]]
          : [],
      ),
    );

    expect(priced.get("mr2")?.attackPower).toBe(1_000);
    expect(priced.get("mr2")?.donToReach).toBe(1);

    expect(priced.get("luffy")?.attackPower).toBe(0);
    expect(priced.get("luffy")?.donToReach).toBe(2);

    // Hand stays under 5 cards so Mr.1's conditional [DON!! x1] +3000 remains off as the control.
    expect(priced.get("mr1")?.attackPower).toBe(2_000);
    expect(priced.get("mr1")?.donToReach).toBe(3);
    expect(leader).toBe(5_000);
  });

  it("buys the conversion the old price put out of reach", async () => {
    const game = luffyTurn({
      hand: [instance("mr1-hand", MR_1)],
      selfBoard: [character("mr2", MR_2)],
    })
      .withDonDeck("p1", 9)
      .build();

    const action = await chosen(game.state);
    expect(action.type).toBe("attach-don");
    if (action.type !== "attach-don") throw new Error("unreachable");
    expect(action.targetInstanceId).toBe("mr2");
  });
});

describe("while-attacking power", () => {
  it("prices a switched-on Mr.2 at the attack the engine offers, not at its body", async () => {
    const game = luffyTurn({ selfBoard: [character("mr2", MR_2)] })
      .withDonDeck("p1", 8)
      .withGivenDon("p1", "mr2", 1)
      .build();

    const observation = observe(game.state, "p1");
    const mr2Attack = observation.legalActions.find(
      (action) =>
        action.type === "attack" && action.attackerInstanceId === "mr2",
    );
    if (mr2Attack?.type !== "attack") throw new Error("no Mr.2 attack offered");
    const { attackPower } = mr2Attack;
    if (attackPower === undefined) throw new Error("unpriced attack");
    expect(attackPower).toBe(observation.opponent.leader.currentPower + 1_000);
    expect(
      observation.self.board.find((card) => card.instanceId === "mr2")
        ?.currentPower,
    ).toBeLessThan(attackPower);

    expect(
      tactics(observation).viableAttacks.map(
        (action) => action.attackerInstanceId,
      ),
    ).toContain("mr2");
  });

  it("takes that attack once the Leader has swung", async () => {
    const game = luffyTurn({ selfBoard: [character("mr2", MR_2)] })
      .withDonDeck("p1", 8)
      .withGivenDon("p1", "mr2", 1)
      .build();
    game.play({ type: "attack", attackerInstanceId: "p1-leader" });
    game.play((action) => action.actionId.endsWith(":pass-block"));
    game.play((action) => action.actionId.endsWith(":pass-counter"));

    const action = await chosen(game.state);
    expect(action.type).toBe("attack");
    if (action.type !== "attack") throw new Error("unreachable");
    expect(action.attackerInstanceId).toBe("mr2");
  });
});
