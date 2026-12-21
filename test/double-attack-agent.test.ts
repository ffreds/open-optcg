import { describe, expect, it } from "vitest";
import {
  LlmAgent,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
} from "@one-piece-sim/agents/llm";
import { observe, type GameState } from "@one-piece-sim/engine-core";
import type { LegalAction } from "@one-piece-sim/protocol";
import { character, instance, scenario, type Game } from "./support/index.js";

function traceEighteenTurnNine(): Game {
  return (
    scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Portgas.D.Ace - Official Feature Deck",
      )
      .seed("trace-18-turn-9")
      .atTurn(9, { active: "p2" })
      .bareTable()
      .withBoard("p2", [
        character("newgate", "OP16-003", { playedTurn: 1 }),
        character("luffy", "OP16-015", { rested: true, playedTurn: 5 }),
        character("vista", "OP16-011", { rested: true, playedTurn: 7 }),
      ])
      .withGivenDon("p2", "p2-leader", 1)
      .withLife("p2", [instance("p2-life", "OP16-005")])
      .withLife("p1", [instance("p1-life", "OP01-016")])
      .withBoard("p1", [
        character("zoro", "ST21-015", { rested: true, playedTurn: 4 }),
        character("sanji", "ST21-014", { rested: true, playedTurn: 6 }),
      ])
      // withDeckTop keeps decks non-empty after bareTable() so returning the turn does not end the game by deck-out.
      .withDeckTop("p1", [
        instance("p1-deck-a", "OP01-016"),
        instance("p1-deck-b", "OP01-016"),
        instance("p1-deck-c", "OP01-016"),
      ])
      .withDeckTop("p2", [
        instance("p2-deck-a", "OP16-005"),
        instance("p2-deck-b", "OP16-005"),
      ])
      .build()
  );
}

function leaderAttack(state: GameState): LegalAction {
  const action = observe(state, "p2").legalActions.find(
    (candidate) =>
      candidate.type === "attack" &&
      candidate.attackerInstanceId === "p2-leader" &&
      candidate.targetInstanceId === "p1-leader",
  );
  if (!action) throw new Error("the recorded Leader attack is not legal here");
  return action;
}

interface Offer {
  label: string;
  summary: string;
}

function offers(content: string): Offer[] {
  return [...content.matchAll(/^- (action-\d+): (.*)$/gm)].map((match) => ({
    label: match[1]!,
    summary: match[2]!,
  }));
}

class ScriptedClient implements LlmChatClient {
  readonly requests: LlmChatRequest[] = [];

  constructor(private readonly pick: (offered: Offer[]) => Offer) {}

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    this.requests.push(structuredClone(request));
    const latest = request.messages.at(-1);
    if (!latest) throw new Error("MISSING_REQUEST");
    const chosen = this.pick(offers(latest.content));
    return {
      content: JSON.stringify({
        actionIds: [chosen.label],
        rationale: "Scripted for the test.",
      }),
    };
  }

  payload(index: number): string {
    const message = this.requests[index]?.messages.at(-1);
    if (!message) throw new Error(`no request ${index}`);
    return message.content;
  }
}

const takeTheSwing = (offered: Offer[]): Offer => {
  const attack = offered.find((offer) =>
    /^Attack .* with .* \(Leader,/.test(offer.summary),
  );
  if (!attack) throw new Error("no Leader attack on offer");
  return attack;
};

const countHitsAndPass = (offered: Offer[]): Offer => {
  const pass = offered.find((offer) => offer.summary.startsWith("End turn"));
  if (!pass) throw new Error("no pass on offer");
  return pass;
};

describe("what the LLM is told about a [Double Attack] Leader", () => {
  it("names the keyword on the Leader carrying it", async () => {
    const game = traceEighteenTurnNine();
    const client = new ScriptedClient(takeTheSwing);
    await new LlmAgent(client).chooseAction(observe(game.state, "p2"));

    expect(client.payload(0)).toContain("keywords: Double Attack");
  });

  it("prices each attack in Life, so lethal is visible without re-reading card text", async () => {
    const game = traceEighteenTurnNine();
    const client = new ScriptedClient(takeTheSwing);
    await new LlmAgent(client).chooseAction(observe(game.state, "p2"));
    const payload = client.payload(0);

    expect(payload).toContain("- opponentLife: 1");
    const offers = payload.split("# AVAILABLE ACTIONS")[1]!;
    const leaderSwings = offers
      .split("\n")
      .filter((line) => line.includes("target op-leader"));
    expect(leaderSwings).toHaveLength(2);
    for (const swing of leaderSwings) {
      expect(swing).toContain("Life card to their hand");
    }
    expect(leaderSwings[0]).toContain("[attacker leader, target op-leader]");
    expect(leaderSwings[1]).toContain("[attacker board-1, target op-leader]");
  });

  it("repeats both the keyword and the card text at every decision", async () => {
    const game = traceEighteenTurnNine();
    const client = new ScriptedClient((offered) => {
      const attach = offered.find((offer) =>
        offer.summary.startsWith("Attach 1 DON!!"),
      );
      return attach ?? takeTheSwing(offered);
    });
    const agent = new LlmAgent(client);

    const first = await agent.chooseAction(observe(game.state, "p2"));
    game.submit(first);
    await agent.chooseAction(observe(game.state, "p2"));

    for (const index of [0, 1]) {
      expect(client.payload(index)).toContain(
        "# CARD TEXT NOT IN MATCH CONTEXT",
      );
      expect(client.payload(index)).toContain("keywords: Double Attack");
    }
  });

  it("no longer tells the model that hits are what count", async () => {
    const game = traceEighteenTurnNine();
    const client = new ScriptedClient(takeTheSwing);
    await new LlmAgent(client).chooseAction(observe(game.state, "p2"));
    const system = client.requests[0]?.messages[0]?.content ?? "";

    expect(system).not.toContain("Count hits, not damage");
    expect(system).toContain("Count damage, not hits");
    expect(system).toContain("reaches 0 Life from 2 and does NOT win from 1");
    expect(system).toContain(
      "Nothing wins except an attack declared while the opponent is already at 0 Life",
    );
    expect(system).toContain("Above 0 Life no single hit is the game");
  });
});

describe("what the recreated position is really worth", () => {
  it("empties the Life stack on the Leader swing, and does not win", () => {
    const game = traceEighteenTurnNine();
    game.submit(leaderAttack(game.state));
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.winner).toBeNull();
    expect(game.state.players.p1.life).toEqual([]);
    expect(game.state.players.p1.hand).toHaveLength(1);
  });

  it("hands the turn back when the model counts hits and passes instead", async () => {
    const game = traceEighteenTurnNine();
    const action = await new LlmAgent(
      new ScriptedClient(countHitsAndPass),
    ).chooseAction(observe(game.state, "p2"));
    game.submit(action);

    expect(game.state.winner).toBeNull();
    expect(observe(game.state, "p1").turnPlayer).toBe("p1");
  });
});
