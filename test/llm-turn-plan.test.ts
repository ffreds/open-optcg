import { describe, expect, it } from "vitest";
import {
  LlmAgent,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
} from "@one-piece-sim/agents/llm";
import { observe } from "@one-piece-sim/engine-core";
import type { GameObservation } from "@one-piece-sim/protocol";
import { character, scenario, type Game } from "./support/index.js";

// Uses full decks instead of bareTable() so advancing past p1's turn does not deck out the opponent on Draw Phase.
function ownTurn(): Game {
  return scenario()
    .decks(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Red) Portgas.D.Ace - Official Feature Deck",
    )
    .seed("llm-turn-plan")
    .atTurn(7, { active: "p1" })
    .withBoard("p1", [
      character("zoro", "ST21-015", { playedTurn: 3 }),
      character("sanji", "ST21-014", { playedTurn: 5 }),
    ])
    .withBoard("p2", [character("vista", "OP16-011", { playedTurn: 5 })])
    .withLife("p1", 3)
    .withLife("p2", 3)
    .build();
}

class PlanningClient implements LlmChatClient {
  readonly requests: LlmChatRequest[] = [];
  #calls = 0;

  constructor(private readonly plans: readonly (string[] | undefined)[]) {}

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    this.requests.push(structuredClone(request));
    const latest = request.messages.at(-1);
    if (!latest) throw new Error("MISSING_REQUEST");
    const offered = [...latest.content.matchAll(/^- (action-\d+): (.*)$/gm)];
    const chosen = offered[0]?.[1];
    if (!chosen) throw new Error("MISSING_ACTION_ID");
    const plan = this.plans[this.#calls];
    this.#calls += 1;
    return {
      content: JSON.stringify({
        ...(plan ? { turnPlan: plan } : {}),
        reasoning: "n/a",
        actionIds: [chosen],
      }),
    };
  }

  planSection(index: number): string | undefined {
    const content = this.requests[index]?.messages.at(-1)?.content;
    if (content === undefined) throw new Error(`no request ${index}`);
    if (!content.includes("# YOUR PLAN FOR THIS TURN")) return undefined;
    return content.split("# YOUR PLAN FOR THIS TURN")[1]!.split("\n#")[0]!;
  }
}

async function twoDecisions(game: Game, client: PlanningClient): Promise<void> {
  const agent = new LlmAgent(client);
  const first = await agent.chooseAction(observe(game.state, "p1"));
  game.submit(first);
  await agent.chooseAction(observe(game.state, "p1"));
}

describe("the turn plan the model states for itself", () => {
  it("says outright when this is the first action of the turn", async () => {
    const client = new PlanningClient([["attack op-leader with leader"]]);
    await new LlmAgent(client).chooseAction(observe(ownTurn().state, "p1"));

    const section = client.planSection(0);
    expect(section).toContain("This is your FIRST action of this turn");
    expect(section).toContain("`turnPlan`");
  });

  it("reads the stated plan back at the next decision of the same turn", async () => {
    const client = new PlanningClient([
      ["attach 1 DON!! to board-1", "attack op-leader with board-1"],
      undefined,
    ]);
    await twoDecisions(ownTurn(), client);

    const section = client.planSection(1)!;
    expect(section).toContain("1. attach 1 DON!! to board-1");
    expect(section).toContain("2. attack op-leader with board-1");
    expect(section).not.toContain("This is your FIRST action");
    expect(section).toContain("RECENT EVENTS");
  });

  it("keeps the plan through an answer that says nothing about it", async () => {
    const client = new PlanningClient([
      ["attack op-leader with leader"],
      undefined,
      undefined,
    ]);
    const game = ownTurn();
    const agent = new LlmAgent(client);
    for (let step = 0; step < 3; step += 1) {
      const action = await agent.chooseAction(observe(game.state, "p1"));
      game.submit(action);
    }

    expect(client.planSection(2)).toContain("1. attack op-leader with leader");
  });

  it("replaces the plan when the answer states a new one", async () => {
    const client = new PlanningClient([
      ["attack op-leader with leader"],
      ["K.O. op-board-1 with board-1", "end turn"],
      undefined,
    ]);
    const game = ownTurn();
    const agent = new LlmAgent(client);
    for (let step = 0; step < 3; step += 1) {
      const action = await agent.chooseAction(observe(game.state, "p1"));
      game.submit(action);
    }

    const section = client.planSection(2)!;
    expect(section).toContain("1. K.O. op-board-1 with board-1");
    expect(section).not.toContain("attack op-leader with leader");
  });

  it("shows no plan section on a decision inside the opponent's turn", async () => {
    const game = ownTurn();
    game.play({ type: "attack", attackerInstanceId: "zoro" });
    game.play({ type: "pass" });
    const counterStep: GameObservation = observe(game.state, "p2");
    expect(counterStep.turnPlayer).toBe("p1");
    expect(counterStep.activePlayer).toBe("p2");

    const client = new PlanningClient([undefined]);
    await new LlmAgent(client).chooseAction(counterStep);

    expect(client.planSection(0)).toBeUndefined();
  });

  it("drops the plan when the turn moves on", async () => {
    const client = new PlanningClient([
      ["attack op-leader with leader"],
      undefined,
    ]);
    const game = ownTurn();
    const agent = new LlmAgent(client);
    await agent.chooseAction(observe(game.state, "p1"));
    const startingTurn = game.state.turn;
    while (game.state.turn <= startingTurn + 1) game.pass();
    expect(game.state.activePlayer).toBe("p1");
    expect(game.state.phase).toBe("main");

    await agent.chooseAction(observe(game.state, "p1"));

    expect(client.planSection(1)).toContain("This is your FIRST action");
  });
});
