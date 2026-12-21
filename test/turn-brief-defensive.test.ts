import { describe, expect, it } from "vitest";
import {
  LlmAgent,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
} from "@one-piece-sim/agents/llm";
import { observe } from "@one-piece-sim/engine-core";
import type { GameObservation } from "@one-piece-sim/protocol";
import { character, copies, scenario, type Game } from "./support/index.js";

function defensiveDecision(): Game {
  return (
    scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Portgas.D.Ace - Official Feature Deck",
      )
      .seed("turn-brief-defence")
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("zoro", "ST21-015", { playedTurn: 3 }),
        character("sanji", "ST21-014", { playedTurn: 5 }),
      ])
      .withBoard("p2", [
        character("newgate", "OP16-003", { playedTurn: 3 }),
        character("vista", "OP16-011", { playedTurn: 5 }),
      ])
      // Counter cards in p2's hand ensure a real Counter decision so the agent queries the model instead of auto-passing.
      .withHand("p2", copies(3, "OP16-005", "counter"))
      .withLife("p1", 3)
      .withLife("p2", 3)
      .build()
  );
}

function counterStepAgainstP2(game: Game): GameObservation {
  game.play({ type: "attack", attackerInstanceId: "zoro" });
  game.play({ type: "pass" });
  return observe(game.state, "p2");
}

class ScriptedClient implements LlmChatClient {
  readonly requests: LlmChatRequest[] = [];

  constructor(
    private readonly pick: (offered: { label: string; summary: string }[]) => {
      label: string;
      summary: string;
    },
  ) {}

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    this.requests.push(structuredClone(request));
    const latest = request.messages.at(-1);
    if (!latest) throw new Error("MISSING_REQUEST");
    const offered = [
      ...latest.content.matchAll(/^- (action-\d+): (.*)$/gm),
    ].map((match) => ({ label: match[1]!, summary: match[2]! }));
    const chosen = this.pick(offered);
    return {
      content: JSON.stringify({ actionIds: [chosen.label] }),
    };
  }

  brief(index: number): Record<string, number> {
    const message = this.requests[index]?.messages.at(-1);
    if (!message) throw new Error(`no request ${index}`);
    const section = (message.content.split("# SITUATION")[1] ?? "").split(
      "# AVAILABLE ACTIONS",
    )[0]!;
    return Object.fromEntries(
      [...section.matchAll(/^- (\w+): (-?\d+)(?: \(.*\))?$/gm)].map((match) => [
        match[1]!,
        Number(match[2]),
      ]),
    );
  }
}

const declineTheDefence = (
  offered: { label: string; summary: string }[],
): { label: string; summary: string } => {
  const pass = offered.find((offer) =>
    offer.summary.startsWith("Resolve battle without more counters"),
  );
  return pass ?? offered[0]!;
};

async function briefFor(
  observation: GameObservation,
): Promise<Record<string, number>> {
  const client = new ScriptedClient(declineTheDefence);
  await new LlmAgent(client).chooseAction(observation);
  return client.brief(0);
}

describe("turnBrief on a decision taken on the opponent's turn", () => {
  it("describes the turn in progress, not the viewer's dead offence", async () => {
    const game = defensiveDecision();
    const observation = counterStepAgainstP2(game);
    expect(observation.turnPlayer).toBe("p1");
    expect(observation.activePlayer).toBe("p2");

    const brief = await briefFor(observation);

    expect(brief).not.toHaveProperty("opponentAttackersNextTurn");
    expect(brief).not.toHaveProperty("attacksReachingLeaderNow");
  });

  it("counts the attacks the turn player can still declare, not counting the one resolving", async () => {
    const game = defensiveDecision();
    const brief = await briefFor(counterStepAgainstP2(game));

    expect(brief.incomingAttacksLeftThisTurn).toBe(2);
    expect(brief.incomingLifeDamageLeftThisTurn).toBe(2);
  });

  it("counts the viewer's own bodies for the turn that is actually next", async () => {
    const game = defensiveDecision();
    const brief = await briefFor(counterStepAgainstP2(game));

    expect(brief.yourAttackersNextTurn).toBe(3);
  });

  it("still serves the offensive figures on the viewer's own turn", async () => {
    const game = defensiveDecision();
    const brief = await briefFor(observe(game.state, "p1"));

    expect(brief).toHaveProperty("opponentAttackersNextTurn");
    expect(brief).toHaveProperty("blockersYouHold");
    expect(brief).not.toHaveProperty("incomingAttacksLeftThisTurn");
    expect(brief).not.toHaveProperty("yourAttackersNextTurn");
  });

  it("names both halves in the prompt, so neither set of fields is a surprise", async () => {
    const game = defensiveDecision();
    const client = new ScriptedClient(declineTheDefence);
    await new LlmAgent(client).chooseAction(counterStepAgainstP2(game));
    const system = client.requests[0]?.messages[0]?.content ?? "";

    expect(system).toContain("incomingAttacksLeftThisTurn");
    expect(system).toContain("incomingLifeDamageLeftThisTurn");
    expect(system).toContain("yourAttackersNextTurn");
    expect(system).toContain("never read an absent one as a zero");
  });
});
