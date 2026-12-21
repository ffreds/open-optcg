import { describe, expect, it } from "vitest";
import { hasPrintedText } from "./support/printed-text.js";
import {
  clearPrintedText,
  loadPrintedText,
  loadedPrintedTextPack,
  UNIMPLEMENTED_CLAUSES,
} from "@one-piece-sim/cards";
import { GameService, observe } from "@one-piece-sim/engine-core";
import {
  deckStrategyDossier,
  llmMatchContext,
} from "@one-piece-sim/agents/llm-dossiers";
import { deckManifests, resolveDeck } from "@one-piece-sim/decks";
import type { LegalAction } from "@one-piece-sim/protocol";
import { character, instance, scenario } from "./support/index.js";
import {
  LlmAgent,
  OpenAiChatClient,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
} from "@one-piece-sim/agents/llm";

function labelMatching(content: string, needle: string): string | undefined {
  for (const line of content.split("\n")) {
    const match = /^- (action-\d+): (.*)$/.exec(line);
    if (match && match[2]!.toLowerCase().includes(needle.toLowerCase())) {
      return match[1];
    }
  }
  return undefined;
}

class RecordingClient implements LlmChatClient {
  readonly requests: LlmChatRequest[] = [];

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    this.requests.push(structuredClone(request));
    const latest = request.messages.at(-1);
    if (!latest || latest.role !== "user") throw new Error("MISSING_REQUEST");
    if (!latest.content.includes("# AVAILABLE ACTIONS")) {
      throw new Error("MISSING_LEGAL_ACTIONS");
    }
    const first = /action-\d+/.exec(latest.content)?.[0];
    if (!first) throw new Error("MISSING_ACTION_ID");
    return {
      content: JSON.stringify({
        actionIds: [first],
        reasoning: "This is the visible decision reasoning.",
      }),
      reasoningSummary: "This is the provider's reasoning summary.",
    };
  }
}

describe("LLM agent", () => {
  it("retries transient provider failures", async () => {
    let attempts = 0;
    const fetch = async () => {
      attempts += 1;
      if (attempts === 1) return new Response(null, { status: 520 });
      return new Response(
        JSON.stringify({
          id: "response-after-retry",
          object: "response",
          created_at: 0,
          status: "completed",
          model: "test-model",
          output: [
            {
              id: "message",
              type: "message",
              status: "completed",
              role: "assistant",
              content: [
                {
                  type: "output_text",
                  text: '{"actionIds":["r0:pass"],"reasoning":"Pass."}',
                  annotations: [],
                  logprobs: [],
                },
              ],
            },
          ],
        }),
        { headers: { "content-type": "application/json" } },
      );
    };

    const response = await new OpenAiChatClient({
      model: "test-model",
      apiKey: "test",
      maxRetries: 1,
      fetch,
    }).complete({ messages: [{ role: "user", content: "Choose" }] });

    expect(attempts).toBe(2);
    expect(response.content).toBe(
      '{"actionIds":["r0:pass"],"reasoning":"Pass."}',
    );
  });

  it("retries a socket closing while the response body is read", async () => {
    let attempts = 0;
    const fetch = async () => {
      attempts += 1;
      if (attempts === 1) {
        const body = new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"id":"partial"'));
            controller.error(
              Object.assign(new TypeError("terminated"), {
                cause: Object.assign(new Error("other side closed"), {
                  code: "UND_ERR_SOCKET",
                }),
              }),
            );
          },
        });
        return new Response(body, {
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          id: "response-after-socket-close",
          object: "response",
          created_at: 0,
          status: "completed",
          model: "test-model",
          output: [
            {
              id: "message",
              type: "message",
              status: "completed",
              role: "assistant",
              content: [
                {
                  type: "output_text",
                  text: '{"actionIds":["r0:pass"],"reasoning":"Pass."}',
                  annotations: [],
                  logprobs: [],
                },
              ],
            },
          ],
        }),
        { headers: { "content-type": "application/json" } },
      );
    };

    const response = await new OpenAiChatClient({
      model: "test-model",
      apiKey: "test",
      maxRetries: 1,
      fetch,
    }).complete({ messages: [{ role: "user", content: "Choose" }] });

    expect(attempts).toBe(2);
    expect(response.content).toBe(
      '{"actionIds":["r0:pass"],"reasoning":"Pass."}',
    );
  });

  it("omits temperature by default and sends an explicit override", async () => {
    const bodies: unknown[] = [];
    const fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof init?.body !== "string") {
        throw new Error("MISSING_REQUEST_BODY");
      }
      bodies.push(JSON.parse(init.body) as unknown);
      return new Response(
        JSON.stringify({
          id: "response",
          object: "response",
          created_at: 0,
          status: "completed",
          model: "test-model",
          output: [
            {
              id: "reasoning",
              type: "reasoning",
              summary: [
                {
                  type: "summary_text",
                  text: "The provider evaluated the legal actions.",
                },
              ],
            },
            {
              id: "message",
              type: "message",
              status: "completed",
              role: "assistant",
              content: [
                {
                  type: "output_text",
                  text: '{"actionIds":["r0:pass"],"reasoning":"Preserve resources."}',
                  annotations: [],
                  logprobs: [],
                },
              ],
            },
          ],
        }),
        { headers: { "content-type": "application/json" } },
      );
    };
    const request = {
      messages: [{ role: "user", content: "Choose" }] as const,
    };

    const defaultResponse = await new OpenAiChatClient({
      model: "test-model",
      apiKey: "test",
      fetch,
    }).complete(request);
    await new OpenAiChatClient({
      model: "test-model",
      apiKey: "test",
      temperature: 0.5,
      fetch,
    }).complete(request);

    expect(bodies[0]).not.toHaveProperty("temperature");
    expect(bodies[0]).toMatchObject({ store: false });
    expect(bodies[0]).not.toHaveProperty("reasoning");
    expect(bodies[1]).toMatchObject({ temperature: 0.5 });
    expect(bodies[1]).not.toHaveProperty("previous_response_id");
    expect((bodies[1] as { input: unknown[] }).input).toHaveLength(
      request.messages.length,
    );
    expect(defaultResponse).toMatchObject({
      content: '{"actionIds":["r0:pass"],"reasoning":"Preserve resources."}',
      reasoningSummary: "The provider evaluated the legal actions.",
      rawExchange: { request: bodies[0] },
    });

    await new OpenAiChatClient({
      model: "gpt-5.6",
      apiKey: "test",
      fetch,
    }).complete({
      messages: [
        { role: "system", content: "Stable deck context" },
        ...request.messages,
      ],
      promptCacheKey: "stable-decks",
    });
    expect(bodies[2]).toMatchObject({
      prompt_cache_key: "stable-decks",
      prompt_cache_options: { mode: "explicit", ttl: "30m" },
      store: false,
    });
    expect(
      (bodies[2] as { input: [{ content: unknown }, { content: unknown }] })
        .input[0].content,
    ).toMatchObject([{ prompt_cache_breakpoint: { mode: "explicit" } }]);
    expect(
      (bodies[2] as { input: [{ content: unknown }, { content: unknown }] })
        .input[1].content,
    ).not.toMatchObject([{ prompt_cache_breakpoint: { mode: "explicit" } }]);
  });

  it("sends one bounded request per decision and retains only the latest exchange", async () => {
    const service = new GameService();
    let observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-history",
    });
    const client = new RecordingClient();
    const agent = new LlmAgent(client);

    const first = await agent.chooseAction(observation);
    observation = service.act(
      observation.gameId,
      observation.revision,
      first.actionId,
    );
    await agent.chooseAction(observation);

    expect(client.requests).toHaveLength(2);
    expect(client.requests[0]?.messages.map((message) => message.role)).toEqual(
      ["system", "user"],
    );
    expect(client.requests[0]?.messages[0]?.content).toContain(
      "think the whole turn through before acting and write it out in the `turnPlan` field",
    );
    expect(client.requests[0]?.messages[0]?.content).not.toContain(
      "submitted list or hidden game information",
    );
    expect(client.requests[0]?.messages[0]?.content).toContain(
      "Conditions and continuous abilities are reevaluated after every action",
    );
    expect(client.requests[0]?.messages[0]?.content).toContain(
      "If it gains Rush later that turn, it becomes eligible to attack",
    );
    expect(client.requests[0]?.messages[0]?.content).toContain(
      "A revision has to be earned by something that changed since you wrote the plan",
    );
    expect(client.requests[0]?.messages[0]?.content).toContain(
      "Rush: Character allows that immediate attack only against Characters",
    );
    expect(client.requests[0]?.messages[0]?.content).toContain(
      "Banish trashes a Life card instead of adding it to hand",
    );
    expect(client.requests[0]?.messages[0]?.content).not.toContain(
      "Roronoa Zoro [OP12-020]",
    );
    expect(client.requests[1]?.messages.map((message) => message.role)).toEqual(
      ["system", "user"],
    );
    expect(agent.history).toHaveLength(3);
    expect(agent.lastReasoning).toBe("This is the visible decision reasoning.");
    expect(agent.lastReasoningSummary).toBe(
      "This is the provider's reasoning summary.",
    );

    const latest = client.requests[1]!.messages.at(-1)!.content;
    expect(latest).toContain("# YOUR STATE");
    expect(latest).toContain("# OPPONENT'S STATE");
    expect(latest).toContain("# RECENT EVENTS");
    expect(latest).toContain("# AVAILABLE ACTIONS");
    expect(latest).toContain(`- leader: ${observation.self.leader.cardNumber}`);
    expect(latest).toContain(`${observation.self.leader.currentPower} power`);
    expect(latest).toContain(
      `- ${observation.self.lifeCount} life cards left.`,
    );
    expect(latest).toContain(
      `- hand-1: ${observation.self.hand[0]!.cardNumber}`,
    );

    const counterPowerInHand = observation.self.hand.reduce(
      (sum, card) => sum + card.counter,
      0,
    );
    expect(latest).toContain(`- ownLife: ${observation.self.lifeCount}`);
    expect(latest).toContain(
      `- opponentLife: ${observation.opponent.lifeCount}`,
    );
    expect(latest).toContain(`- counterPowerInHand: ${counterPowerInHand}`);
    expect(latest).toContain("- incomingAttacksLeftThisTurn: 0");
    expect(latest).toContain(
      `- yourAttackersNextTurn: ${1 + observation.self.board.length}`,
    );

    observation.legalActions.forEach((action, index) => {
      expect(latest).toContain(`- action-${index + 1}: ${action.summary}`);
    });
    expect(latest).not.toContain(observation.legalActions[0]!.actionId);

    const firstRequest = client.requests[0]!.messages.at(-1)!.content;
    expect(firstRequest).toContain("# CARD TEXT NOT IN MATCH CONTEXT");
    expect(firstRequest).toContain(
      `- ${observation.self.leader.cardNumber}: {`,
    );
    expect(firstRequest).toContain(observation.self.leader.name);
  });

  it("formats the automatically loaded dossier as concise Markdown and XML", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-dossier-format",
    });
    const context = llmMatchContext(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!,
      "(Green) Roronoa Zoro - Starter Deck 32",
      deckManifests["(Green) Roronoa Zoro - Starter Deck 32"]!,
    );
    const client = new RecordingClient();
    const agent = new LlmAgent(client, context);

    await agent.chooseAction(observation);

    const prompt = client.requests[0]!.messages[0]!.content;
    const matchContext = prompt.slice(prompt.indexOf("# Match Context"));
    expect(matchContext).toContain("<own_deck>");
    expect(matchContext).toContain("## Opponent Scouting");
    expect(matchContext).toContain('<card number="ST31-001" name="Sanji"');
    expect(matchContext).toContain('count="2"');
    expect(matchContext).toContain("Sanji can free-play Chopper");
    expect(matchContext).toContain("not the opponent's submitted deck list");
    expect(matchContext).not.toContain('"selfDeck"');
    expect(matchContext).not.toContain("officialTextHash");
    expect(matchContext).not.toContain("retrievedAt");
    expect(matchContext.length).toBeLessThan(JSON.stringify(context).length);
  });

  it("sends the engine's text for an own-deck card the dossier named without it", async () => {
    // Regression: deduping by cardNumber alone omitted cardFacts text when dossier was built without the text pack.
    const restore = loadedPrintedTextPack();
    clearPrintedText();
    try {
      const service = new GameService();
      const created = service.create({
        p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
        p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
        seed: "llm-own-deck-text",
      });
      const context = llmMatchContext(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!,
        "(Green) Roronoa Zoro - Starter Deck 32",
        deckManifests["(Green) Roronoa Zoro - Starter Deck 32"]!,
      );
      const client = new RecordingClient();
      const agent = new LlmAgent(client, context);
      const own = Object.keys(created.cardFacts).find(
        (cardNumber) =>
          deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!.cards[
            cardNumber
          ] !== undefined,
      );
      expect(own).toBeDefined();
      loadPrintedText({
        [own!]: { effect: "[On Play] SENTINEL CLAUSE", trigger: "" },
      });

      await agent.chooseAction(service.observe(created.gameId, "p1"));

      const prompt = client.requests[0]!.messages[0]!.content;
      const request = client.requests[0]!.messages[1]!.content;
      expect(prompt).toContain(`<card number="${own!}"`);
      expect(prompt).not.toContain("SENTINEL CLAUSE");
      expect(request).toContain("# CARD TEXT NOT IN MATCH CONTEXT");
      expect(request).toContain("SENTINEL CLAUSE");
    } finally {
      clearPrintedText();
      loadPrintedText(restore);
    }
  });

  it("does not repeat text the dossier already carries", async () => {
    const restore = loadedPrintedTextPack();
    clearPrintedText();
    try {
      const service = new GameService();
      const created = service.create({
        p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
        p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
        seed: "llm-own-deck-text",
      });
      const own = Object.keys(created.cardFacts).find(
        (cardNumber) =>
          deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!.cards[
            cardNumber
          ] !== undefined,
      )!;
      loadPrintedText({
        [own]: { effect: "[On Play] SENTINEL CLAUSE", trigger: "" },
      });
      const client = new RecordingClient();
      const agent = new LlmAgent(
        client,
        llmMatchContext(
          "(Red) Monkey.D.Luffy - Starter Deck 31",
          deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!,
          "(Green) Roronoa Zoro - Starter Deck 32",
          deckManifests["(Green) Roronoa Zoro - Starter Deck 32"]!,
        ),
      );

      await agent.chooseAction(service.observe(created.gameId, "p1"));

      const prompt = client.requests[0]!.messages[0]!.content;
      const request = client.requests[0]!.messages[1]!.content;
      expect(prompt).toContain("SENTINEL CLAUSE");
      expect(request).not.toContain("SENTINEL CLAUSE");
    } finally {
      clearPrintedText();
      loadPrintedText(restore);
    }
  });

  it("has no printed clause left to mark as unresolved", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Blue/Yellow) Nami - Official Feature Deck"),
      p2: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      seed: "llm-unimplemented-clause",
    });
    const context = llmMatchContext(
      "(Blue/Yellow) Nami - Official Feature Deck",
      deckManifests["(Blue/Yellow) Nami - Official Feature Deck"]!,
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!,
    );
    const client = new RecordingClient();
    const agent = new LlmAgent(client, context);

    await agent.chooseAction(observation);

    const prompt = client.requests[0]!.messages[0]!.content;
    expect(UNIMPLEMENTED_CLAUSES).toEqual([]);
    expect(prompt).toContain('number="OP16-119"');
    expect(prompt).not.toContain("<unimplemented>");
    if (hasPrintedText()) {
      const teach = prompt.slice(prompt.indexOf('number="OP16-119"'));
      const card = teach.slice(0, teach.indexOf("</card>"));
      expect(card).toContain("add up to 1 card to the top of your Life cards");
    }
  });

  it("provides ST32-specific Zoro sequencing and defense guidance", () => {
    const dossier = deckStrategyDossier(
      "(Green) Roronoa Zoro - Starter Deck 32",
    );

    expect(dossier.archetype).toContain("rested-DON!! engine");
    expect(dossier.gamePlan.join(" ")).toContain(
      "Develop first when spending DON!! enables Kuina or Tashigi",
    );
    expect(dossier.priorities.join(" ")).toContain(
      "Treat Life as a resource, not free damage",
    );
    expect(dossier.sources).toHaveLength(3);
  });

  it("plans multiple hand counters and the final pass in one provider call", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-counter-bundle",
    });
    const firstCardId = base.self.hand[0]!.instanceId;
    const secondCardId = base.self.hand[1]!.instanceId;
    const counterActions = (revision: number) => [
      {
        actionId: `r${revision}:counter:${firstCardId}`,
        type: "counter" as const,
        cardInstanceId: firstCardId,
        summary: "Counter with first card (+1000)",
      },
      {
        actionId: `r${revision}:counter:${secondCardId}`,
        type: "counter" as const,
        cardInstanceId: secondCardId,
        summary: "Counter with second card (+1000)",
      },
      {
        actionId: `r${revision}:pass-counter`,
        type: "pass" as const,
        summary: "Resolve battle",
      },
    ];
    const observation = {
      ...base,
      phase: "counter" as const,
      legalActions: counterActions(0),
    };
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        return {
          content: JSON.stringify({
            actionIds: observation.legalActions.map(
              (action) => action.actionId,
            ),
            reasoning: "Commit two counters, then resolve the defended attack.",
          }),
        };
      },
    });

    const first = await agent.chooseAction(observation);
    const second = await agent.chooseAction({
      ...observation,
      revision: 1,
      legalActions: counterActions(1).slice(1),
    });
    const pass = await agent.chooseAction({
      ...observation,
      revision: 2,
      legalActions: counterActions(2).slice(2),
    });

    expect([first.type, second.type, pass.type]).toEqual([
      "counter",
      "counter",
      "pass",
    ]);
    expect(calls).toBe(1);
    expect(agent.lastRawExchange).toBeUndefined();
  });

  it("plans multiple DON!! attachments to the same target in one provider call", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-don-bundle",
    });
    const targetInstanceId = "leader-p1";
    const attachActions = (revision: number) => [
      {
        actionId: `r${revision}:attach:${targetInstanceId}`,
        type: "attach-don" as const,
        targetInstanceId,
        summary: "Attach 1 DON!! to Leader (+1000 power this turn)",
      },
      {
        actionId: `r${revision}:pass`,
        type: "pass" as const,
        summary: "End the turn",
      },
    ];
    const observation = {
      ...base,
      phase: "main" as const,
      legalActions: attachActions(0),
    };
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        const attachActionId = observation.legalActions[0]!.actionId;
        return {
          content: JSON.stringify({
            actionIds: [attachActionId, attachActionId, attachActionId],
            reasoning: "Give three DON!! to the Leader before attacking.",
          }),
        };
      },
    });

    const first = await agent.chooseAction(observation);
    const second = await agent.chooseAction({
      ...observation,
      revision: 1,
      legalActions: attachActions(1),
    });
    const third = await agent.chooseAction({
      ...observation,
      revision: 2,
      legalActions: attachActions(2),
    });

    for (const action of [first, second, third]) {
      expect(action.type).toBe("attach-don");
      expect(action.type === "attach-don" && action.targetInstanceId).toBe(
        targetInstanceId,
      );
    }
    expect(calls).toBe(1);
  });

  it("declares the attack a DON!! plan ends with, without asking again", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-don-then-attack",
    });
    const targetInstanceId = "leader-p1";
    const attackerInstanceId = "leader-p1";
    const defenderInstanceId = "leader-p2";
    const mainActions = (revision: number) => [
      {
        actionId: `r${revision}:attach:${targetInstanceId}`,
        type: "attach-don" as const,
        targetInstanceId,
        summary: "Attach 1 DON!! to Leader (+1000 power this turn)",
      },
      {
        actionId: `r${revision}:attack:${attackerInstanceId}`,
        type: "attack" as const,
        attackerInstanceId,
        targetInstanceId: defenderInstanceId,
        summary: "Attack the opposing Leader",
      },
    ];
    const observation = {
      ...base,
      phase: "main" as const,
      legalActions: mainActions(0),
    };
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        const [attach, attack] = observation.legalActions;
        return {
          content: JSON.stringify({
            actionIds: [attach!.actionId, attach!.actionId, attack!.actionId],
            reasoning: "Two DON!! on the Leader, then swing with it.",
          }),
        };
      },
    });

    const steps = [
      await agent.chooseAction(observation),
      await agent.chooseAction({
        ...observation,
        revision: 1,
        legalActions: mainActions(1),
      }),
      await agent.chooseAction({
        ...observation,
        revision: 2,
        legalActions: mainActions(2),
      }),
    ];

    expect(steps.map((step) => step.type)).toEqual([
      "attach-don",
      "attach-don",
      "attack",
    ]);
    const attack = steps[2]!;
    expect(attack.type === "attack" && attack.attackerInstanceId).toBe(
      attackerInstanceId,
    );
    expect(attack.actionId).toBe(`r2:attack:${attackerInstanceId}`);
    expect(calls).toBe(1);
  });

  it("drops a DON!! plan whose attack the board no longer offers", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-don-attack-stale",
    });
    const targetInstanceId = "leader-p1";
    const attach = (revision: number) => ({
      actionId: `r${revision}:attach:${targetInstanceId}`,
      type: "attach-don" as const,
      targetInstanceId,
      summary: "Attach 1 DON!! to Leader (+1000 power this turn)",
    });
    const attack = (revision: number) => ({
      actionId: `r${revision}:attack:${targetInstanceId}`,
      type: "attack" as const,
      attackerInstanceId: targetInstanceId,
      targetInstanceId: "character-p2",
      summary: "Attack the Character",
    });
    const observation = {
      ...base,
      phase: "main" as const,
      legalActions: [attach(0), attack(0)],
    };
    let calls = 0;
    const agent = new LlmAgent({
      async complete(request) {
        calls += 1;
        const content = request.messages.at(-1)?.content ?? "";
        const offered = [...content.matchAll(/^- (action-\d+): (.*)$/gm)];
        const ids = offered
          .filter((match) => !match[2]!.startsWith("Attack") || calls === 1)
          .map((match) => match[1]!);
        return {
          content: JSON.stringify({
            actionIds: ids,
            reasoning: "Pump, then kill the Character.",
          }),
        };
      },
    });

    expect((await agent.chooseAction(observation)).type).toBe("attach-don");
    const next = await agent.chooseAction({
      ...observation,
      revision: 1,
      legalActions: [
        attach(1),
        { ...attack(1), targetInstanceId: "leader-p2" },
      ],
    });
    expect(next.type).toBe("attach-don");
    expect(calls).toBe(2);
  });

  it("rejects an attack named before the DON!! it would be raised by", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-attack-first",
    });
    const targetInstanceId = "leader-p1";
    const legalActions = [
      {
        actionId: "r0:attach:leader-p1",
        type: "attach-don" as const,
        targetInstanceId,
        summary: "Attach 1 DON!! to Leader (+1000 power this turn)",
      },
      {
        actionId: "r0:attack:leader-p1",
        type: "attack" as const,
        attackerInstanceId: targetInstanceId,
        targetInstanceId: "leader-p2",
        summary: "Attack the opposing Leader",
      },
    ];
    const observation = { ...base, phase: "main" as const, legalActions };
    const corrections: string[] = [];
    let calls = 0;
    const agent = new LlmAgent({
      async complete(request) {
        calls += 1;
        if (calls === 1) {
          return {
            content: JSON.stringify({
              actionIds: ["r0:attack:leader-p1", "r0:attach:leader-p1"],
              reasoning: "Swing, then pump.",
            }),
          };
        }
        corrections.push(request.messages.at(-1)?.content ?? "");
        return {
          content: JSON.stringify({
            actionIds: ["r0:attach:leader-p1"],
            reasoning: "Pump first.",
          }),
        };
      },
    });

    const action = await agent.chooseAction(observation);
    expect(action.type).toBe("attach-don");
    expect(calls).toBe(2);
    expect(corrections[0]).toContain("attack must be last");
  });

  it("spreads one DON!! plan across several targets", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-don-spread",
    });
    const legalActions: LegalAction[] = [
      {
        actionId: "r5:attach:leader-p1",
        type: "attach-don",
        targetInstanceId: "leader-p1",
        summary: "Attach 1 DON!! to Leader (+1000 power this turn)",
      },
      {
        actionId: "r5:attach:p1-card-1",
        type: "attach-don",
        targetInstanceId: "p1-card-1",
        summary: "Attach 1 DON!! to Character (+1000 power this turn)",
      },
      { actionId: "r5:pass", type: "pass", summary: "End the turn" },
    ];
    const observation = { ...base, phase: "main" as const, legalActions };
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        return {
          content: JSON.stringify({
            actionIds: ["r5:attach:leader-p1", "r5:attach:p1-card-1"],
            reasoning: "Give one DON!! to each.",
          }),
        };
      },
    });

    const first = await agent.chooseAction(observation);
    expect(first.actionId).toBe("r5:attach:leader-p1");
    const second = await agent.chooseAction({
      ...observation,
      revision: 6,
      legalActions: [
        {
          actionId: "r6:attach:p1-card-1",
          type: "attach-don",
          targetInstanceId: "p1-card-1",
          summary: "Attach 1 DON!! to Character (+1000 power this turn)",
        },
        { actionId: "r6:pass", type: "pass", summary: "End the turn" },
      ],
    });
    expect(second.actionId).toBe("r6:attach:p1-card-1");
    expect(calls).toBe(1);
  });

  it("rejects repeated action IDs outside a DON!! attachment plan and retries", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-don-bundle-invalid",
    });
    const legalActions: LegalAction[] = [
      {
        actionId: "r5:attach:leader-p1",
        type: "attach-don",
        targetInstanceId: "leader-p1",
        summary: "Attach 1 DON!! to Leader (+1000 power this turn)",
      },
      {
        actionId: "r5:play:1:p1-card-1",
        type: "play-card",
        cardInstanceId: "p1-card-1",
        summary: "Play a Character (cost 1 DON!!)",
      },
      { actionId: "r5:pass", type: "pass", summary: "End the turn" },
    ];
    const observation = { ...base, phase: "main" as const, legalActions };
    const corrections: string[] = [];
    let calls = 0;
    const agent = new LlmAgent({
      async complete(request) {
        calls += 1;
        if (calls === 1) {
          return {
            content: JSON.stringify({
              actionIds: ["r5:attach:leader-p1", "r5:play:1:p1-card-1"],
              reasoning: "Pump, then develop.",
            }),
          };
        }
        corrections.push(request.messages.at(-1)?.content ?? "");
        return {
          content: JSON.stringify({
            actionIds: ["r5:attach:leader-p1"],
            reasoning: "Give the Leader one DON!! instead.",
          }),
        };
      },
    });

    const action = await agent.chooseAction(observation);

    expect(action.actionId).toBe("r5:attach:leader-p1");
    expect(calls).toBe(2);
    expect(corrections[0]).toContain("must be an attach-don");
  });

  it("completes a hand-counter plan when the model omits the final pass", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-counter-pass-omission",
    });
    const cardInstanceId = base.self.hand[0]!.instanceId;
    const counterActions = (revision: number) => [
      {
        actionId: `r${revision}:counter:${cardInstanceId}`,
        type: "counter" as const,
        cardInstanceId,
        summary: "Counter with card (+1000)",
      },
      {
        actionId: `r${revision}:pass-counter`,
        type: "pass" as const,
        summary: "Resolve battle",
      },
    ];
    const observation = {
      ...base,
      phase: "counter" as const,
      legalActions: counterActions(0),
    };
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        return {
          content: JSON.stringify({
            actionIds: [observation.legalActions[0]!.actionId],
            reasoning: "Use one hand counter.",
          }),
        };
      },
    });

    const counter = await agent.chooseAction(observation);
    const pass = await agent.chooseAction({
      ...observation,
      revision: 1,
      legalActions: counterActions(1).slice(1),
    });

    expect([counter.type, pass.type]).toEqual(["counter", "pass"]);
    expect(calls).toBe(1);
  });

  it("rejects a counter plan that falls short of the shortfall and retries", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-counter-shortfall",
    });
    const usoppId = base.self.hand[0]!.instanceId;
    const jinbeId = base.self.hand[1]!.instanceId;
    const legalActions: LegalAction[] = [
      {
        actionId: "r97:counter:p2-card-26",
        type: "counter",
        cardInstanceId: usoppId,
        counterPower: 2000,
        summary: "Counter with Usopp [OP11-003] (+2000; still hit)",
      },
      {
        actionId: "r97:counter:p2-card-13",
        type: "counter",
        cardInstanceId: jinbeId,
        counterPower: 1000,
        summary: "Counter with Jinbe [ST31-002] (+1000; still hit)",
      },
      {
        actionId: "r97:pass-counter",
        type: "pass",
        summary: "Resolve battle without more counters (still hit)",
      },
    ];
    const observation = {
      ...base,
      phase: "counter" as const,
      legalActions,
      activeBattle: {
        attackerInstanceId: "p1-card-7",
        targetInstanceId: "p2-card-39",
        attackPower: 6000,
        targetPower: 3000,
        counterPower: 0,
        counterShortfall: 3001,
        lifeCost: 0,
      },
    };
    let calls = 0;
    const agent = new LlmAgent({
      async complete(request) {
        calls += 1;
        if (calls === 1) {
          return {
            content: JSON.stringify({
              actionIds: legalActions.map((action) => action.actionId),
              reasoning:
                "Spend the two Character counters without the Counter Event.",
            }),
          };
        }
        const latest = request.messages.at(-1)!;
        expect(latest.content).toContain("LLM_INSUFFICIENT_COUNTER_PLAN");
        expect(latest.content).toContain("3000");
        expect(latest.content).toContain("3001");
        return {
          content: JSON.stringify({
            actionIds: ["r97:pass-counter"],
            reasoning:
              "Neither counter closes the gap; keep both cards instead.",
          }),
        };
      },
    });

    const action = await agent.chooseAction(observation);

    expect(action.actionId).toBe("r97:pass-counter");
    expect(calls).toBe(2);
  });

  it("keeps reasoning continuation without serializing a turn plan", async () => {
    const service = new GameService();
    const observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-plan-carry",
    });
    const payloads: string[] = [];
    const agent = new LlmAgent({
      async complete(request) {
        payloads.push(request.messages.at(-1)!.content);
        return {
          content: JSON.stringify({
            actionIds: ["action-1"],
            reasoning: "Develop before attacking.",
          }),
          conversationDelta: [
            { type: "message", role: "user" },
            { type: "reasoning", id: `reasoning-${payloads.length}` },
          ],
        };
      },
    });

    await agent.chooseAction(observation);
    expect(payloads[0]).not.toContain("previousPlan");

    await agent.chooseAction({
      ...observation,
      revision: 1,
      legalActions: observation.legalActions.map((action) => ({
        ...action,
        actionId: action.actionId.replace(/^r0:/, "r1:"),
      })),
    });
    expect(payloads[1]).not.toContain("previousPlan");

    await agent.chooseAction({
      ...observation,
      turn: observation.turn + 1,
      revision: 2,
      legalActions: observation.legalActions.map((action) => ({
        ...action,
        actionId: action.actionId.replace(/^r0:/, "r2:"),
      })),
    });
    expect(payloads[2]).not.toContain("previousPlan");
  });

  it("treats a counter-event effect choice as a normal single action", async () => {
    const base = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-counter-effect-choice",
    });
    const effectAction = (
      instanceId: string,
      cardNumber: string,
      name: string,
    ): LegalAction => ({
      actionId: `r76:effect:${instanceId}`,
      type: "resolve-effect",
      optionId: instanceId,
      optionCardNumber: cardNumber,
      effectKind: "bad-manners-counter",
      sourceCardNumber: "OP04-016",
      option: {
        kind: "card",
        owner: "self",
        zone: "hand",
        card: {
          instanceId,
          cardNumber,
          name,
          category: cardNumber === "OP04-016" ? "event" : "character",
          cost: cardNumber === "OP04-016" ? 0 : 4,
          power: cardNumber === "OP04-016" ? 0 : 5000,
          counter: cardNumber === "OP04-016" ? 0 : 1000,
        },
      },
      summary: `Trash ${name} [${cardNumber}]`,
    });
    const selected = effectAction(
      "p2-card-45",
      "OP04-016",
      "Bad Manners Kick Course",
    );
    const observation = {
      ...base,
      revision: 76,
      phase: "counter" as const,
      legalActions: [
        effectAction("p2-card-40", "P-101", "Tony Tony.Chopper"),
        selected,
      ],
    };
    let requestPayload = "";
    const agent = new LlmAgent({
      async complete(request) {
        requestPayload = request.messages.at(-1)!.content;
        return {
          content: JSON.stringify({
            actionIds: [selected.actionId],
            reasoning: "Trash the expendable event.",
          }),
        };
      },
    });

    await expect(agent.chooseAction(observation)).resolves.toEqual(selected);
    expect(requestPayload).toContain("Then reply with: one action id");
  });

  it("keeps response continuation when the previous action is still legal", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-repeated-observation",
    });
    const client = new RecordingClient();
    const agent = new LlmAgent(client);

    const first = await agent.chooseAction(observation);
    await agent.chooseAction(observation);

    expect(client.requests[1]?.messages.map((message) => message.role)).toEqual(
      ["system", "user"],
    );
    expect(client.requests[1]!.messages[1]!.content).toContain(
      `Your last action: ${first.summary}`,
    );
  });

  it("names the reason it gave for the action it took last", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-previous-reasoning",
    });
    const client = new RecordingClient();
    const agent = new LlmAgent(client);

    await agent.chooseAction(observation);
    await agent.chooseAction(observation);

    expect(client.requests[1]!.messages[1]!.content).toContain(
      "Why you chose it: This is the visible decision reasoning.",
    );
    expect(client.requests[0]!.messages[1]!.content).not.toContain(
      "Why you chose it:",
    );
  });

  it("counts given DON!! into what each seat can spend next turn", async () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("llm-don-next-turn")
      .atTurn(8, { active: "p2" })
      .withBoard("p2", [character("zoro", "ST32-004")])
      .withGivenDon("p2", "zoro", 3)
      .build();
    const client = new RecordingClient();
    const agent = new LlmAgent(client);

    await agent.chooseAction(observe(game.state, "p2"));

    const content = client.requests[0]!.messages[1]!.content;
    expect(content).toContain(
      "- DON!! next turn: 10 (5 in the cost area, 3 given and returning at your Refresh, 2 added from the DON!! deck).",
    );
    expect(content).toMatch(
      /- DON!! next turn: \d+ \(\d+ in the cost area, \d+ given and returning at their Refresh, \d+ added from the DON!! deck\)\./,
    );
  });

  it("subtracts DON!! an effect holds back from the seat's next Refresh", async () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("llm-don-held")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("nami", "OP10-033")])
      .withBoard("p1", [
        character("odyssey-1", "OP10-038", { rested: true }),
        character("odyssey-2", "OP10-038", { rested: true }),
      ])
      .withDonDeck("p2", 4)
      .withDon("p2", { rested: 3 })
      .withDeckTop("p2", [instance("their-draw", "ST32-004")])
      .build();
    game.play({ type: "play-card", cardNumber: "OP10-033" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
    const client = new RecordingClient();
    const agent = new LlmAgent(client);

    await agent.chooseAction(observe(game.state, "p1"));

    expect(client.requests[0]!.messages[1]!.content).toContain(
      "- DON!! next turn: 9 (8 in the cost area, 0 given and returning at their Refresh, 1 added from the DON!! deck).",
    );
  });

  it("uses the answer's reasoning when the provider summarises nothing", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-reasoning-fallback",
    });
    const action = observation.legalActions[0]!;
    const agent = new LlmAgent({
      async complete() {
        return {
          content: JSON.stringify({
            actionIds: [action.actionId],
            reasoning:
              "Taking Life preserves counters for later lethal attacks.",
          }),
        };
      },
    });

    await agent.chooseAction(observation);

    expect(agent.lastReasoning).toBe(
      "Taking Life preserves counters for later lethal attacks.",
    );
    expect(agent.lastReasoningSummary).toBeUndefined();
  });

  it("still reads the reasoning a conversation wrote as a rationale", async () => {
    const service = new GameService();
    const observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-legacy-rationale",
    });
    const action = observation.legalActions[0]!;
    const agent = new LlmAgent({
      async complete() {
        return {
          content: JSON.stringify({
            actionIds: [action.actionId],
            rationale: "Keep the opening hand.",
          }),
        };
      },
    });

    await agent.chooseAction(observation);

    expect(agent.lastReasoning).toBe("Keep the opening hand.");
  });

  it("rejects an invented action after spending one correction round", async () => {
    const service = new GameService();
    const observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-invalid-action",
    });
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        return {
          content: '{"actionIds":["invented"]}',
          rawExchange: {
            request: { model: "test" },
            response: { output_text: '{"actionIds":["invented"]}' },
          },
        };
      },
    });

    await expect(agent.chooseAction(observation)).rejects.toThrow(
      "LLM_ILLEGAL_ACTION: invented",
    );
    expect(calls).toBe(2);
    expect(agent.history).toHaveLength(3);
  });

  it("names the legal action IDs in the correction request", async () => {
    const service = new GameService();
    const observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-invalid-action",
    });
    const requests: LlmChatRequest[] = [];
    const agent = new LlmAgent({
      async complete(request) {
        requests.push(request);
        return {
          content:
            requests.length === 1
              ? '{"actionIds":["invented"]}'
              : JSON.stringify({
                  actionIds: [observation.legalActions[0]!.actionId],
                }),
        };
      },
    });

    const action = await agent.chooseAction(observation);

    expect(action.actionId).toBe(observation.legalActions[0]!.actionId);
    expect(requests[1]?.messages.at(-1)?.content).toContain("# CORRECTION");
    expect(requests[1]?.messages.at(-1)?.content).toContain("action-1");
  });

  it("accepts a legal action ID punctuated with the wrong separator", async () => {
    const service = new GameService();
    const observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-invalid-action",
    });
    const wanted = observation.legalActions[0]!.actionId;
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        return {
          content: JSON.stringify({ actionIds: [wanted.replace(":", "-")] }),
        };
      },
    });

    const action = await agent.chooseAction(observation);

    expect(action.actionId).toBe(wanted);
    expect(calls).toBe(1);
  });

  it("returns a forced action without calling the client", async () => {
    let calls = 0;
    const agent = new LlmAgent({
      async complete() {
        calls += 1;
        throw new Error("UNEXPECTED_LLM_CALL");
      },
    });
    const service = new GameService();
    let observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-forced-action",
    });
    observation = {
      ...observation,
      legalActions: [observation.legalActions[0]!],
    };

    const action = await agent.chooseAction(observation);

    expect(action).toBe(observation.legalActions[0]);
    expect(calls).toBe(0);
    expect(agent.lastReasoning).toBeUndefined();
    expect(agent.history).toHaveLength(1);
  });

  it("sends the same two messages however long the game runs", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-stateless-length",
    });
    const client = new RecordingClient();
    const agent = new LlmAgent(client);

    await agent.chooseAction(observation);
    for (let revision = 1; revision <= 45; revision += 1) {
      await agent.chooseAction({
        ...observation,
        revision,
        legalActions: observation.legalActions.map((action) => ({
          ...action,
          actionId: action.actionId.replace(/^r0:/, `r${revision}:`),
        })),
      });
    }

    expect(client.requests).toHaveLength(46);
    for (const request of client.requests) {
      expect(request.messages.map((message) => message.role)).toEqual([
        "system",
        "user",
      ]);
    }
    const systems = new Set(
      client.requests.map((request) => request.messages[0]!.content),
    );
    expect(systems.size).toBe(1);
  });

  it("leaves out card text the system prompt already carries", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-card-facts-dedupe",
    });
    const client = new RecordingClient();
    const agent = new LlmAgent(
      client,
      llmMatchContext(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!,
        "(Green) Roronoa Zoro - Starter Deck 32",
        deckManifests["(Green) Roronoa Zoro - Starter Deck 32"]!,
      ),
    );
    await agent.chooseAction(observation);

    const system = client.requests[0]!.messages[0]!.content;
    const user = client.requests[0]!.messages[1]!.content;
    const section = user.split("# CARD TEXT NOT IN MATCH CONTEXT")[1] ?? "";
    const unlistedNumbers = [...section.matchAll(/^- ([A-Z0-9-]+): \{/gm)].map(
      (match) => match[1]!,
    );
    for (const cardNumber of unlistedNumbers) {
      expect(system).not.toContain(`<card number="${cardNumber}"`);
    }
    for (const cardNumber of Object.keys(observation.cardFacts)) {
      const described =
        system.includes(`<card number="${cardNumber}"`) ||
        unlistedNumbers.includes(cardNumber);
      expect(described).toBe(true);
    }
  });

  it("recounts events the way the history modal writes them", async () => {
    const service = new GameService();
    let observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-event-prose",
      startingPlayer: "p1",
    });
    const requests: LlmChatRequest[] = [];
    const agent = new LlmAgent({
      async complete(request) {
        requests.push(structuredClone(request));
        const content = request.messages.at(-1)!.content;
        const chosen =
          labelMatching(content, "without more counters") ??
          labelMatching(content, "End turn") ??
          "action-1";
        return {
          content: JSON.stringify({ actionIds: [chosen], reasoning: "n/a" }),
        };
      },
    });
    for (let step = 0; step < 30; step += 1) {
      if (observation.phase === "finished") break;
      const action = await agent.chooseAction(observation);
      observation = service.act(
        observation.gameId,
        observation.revision,
        action.actionId,
      );
    }

    const withEvents = requests
      .map((request) => request.messages[1]!.content)
      .map(
        (content) =>
          (content.split("# RECENT EVENTS")[1] ?? "").split("# SITUATION")[0] ??
          "",
      )
      .filter((events) => events.includes("- "));
    expect(withEvents.length).toBeGreaterThan(0);
    for (const events of withEvents) {
      expect(events).not.toMatch(/p[12]-(?:card-\d+|leader)/);
      expect(events).not.toContain("cardInstanceId=");
    }
    expect(withEvents.join("\n")).toMatch(/- (?:You|Opponent|The opponent's) /);
  });

  it("sends no derived count of the attacks that reach the Leader", async () => {
    const service = new GameService();
    const observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-brief-caveat",
      startingPlayer: "p1",
    });
    const requests: LlmChatRequest[] = [];
    const agent = new LlmAgent({
      async complete(request) {
        requests.push(structuredClone(request));
        return {
          content: JSON.stringify({
            actionIds: ["action-1"],
            reasoning: "n/a",
          }),
        };
      },
    });
    await agent.chooseAction(observation);

    const content = requests[0]!.messages[1]!.content;
    const situation = (content.split("# SITUATION")[1] ?? "").split("\n#")[0]!;
    expect(situation).not.toContain("attacksReachingLeaderNow");
    expect(situation).not.toContain("lifeDamageReachingLeaderNow");
    expect(situation).toMatch(/^- ownLife: \d+$/m);
    expect(situation).toMatch(/^- opponentLife: \d+$/m);
    expect(requests[0]!.messages[0]!.content).toContain(
      "it is the AVAILABLE ACTIONS list, which is the engine's own answer and cannot be wrong",
    );
  });

  it("says outright that a Character played this turn cannot attack", async () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("llm-summoning-sick")
      .atTurn(3, { active: "p1" })
      .withHand("p1", [instance("fresh", "ST31-003")])
      .withBoard("p1", [character("veteran", "ST31-003", { playedTurn: 1 })])
      .build();
    game.play({ type: "play-card", cardNumber: "ST31-003" });
    game.play({ type: "attack" });
    game.play({ summary: "Do not block" });

    const client = new RecordingClient();
    const agent = new LlmAgent(client);
    await agent.chooseAction(observe(game.state, "p2"));

    const board = (
      client.requests[0]!.messages[1]!.content.split(
        "## OPPONENT'S BOARD",
      )[1] ?? ""
    ).split("## OPPONENT'S TRASH")[0]!;
    expect(board).toContain(
      "cannot attack this turn: played turn 3 and has no [Rush]",
    );
    expect(board.split("cannot attack this turn")).toHaveLength(2);
    expect(board).toContain("played turn 1");
  });

  it("names an ability the board holds and cannot use, and the keyword it would switch on", async () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed("llm-dormant-leader-gift")
      .atTurn(7, { active: "p1" })
      .withBoard("p1", [character("luffy", "ST31-004", { playedTurn: 7 })])
      .withStage("p1", { instanceId: "sunny", cardNumber: "ST31-005" })
      .withDon("p1", { rested: 7 })
      .build();

    const client = new RecordingClient();
    const agent = new LlmAgent(client);
    await agent.chooseAction(observe(game.state, "p1"));
    const content = client.requests[0]!.messages[1]!.content;

    const leader = (content.split("## YOUR LEADER")[1] ?? "").split("##")[0]!;
    expect(leader).toContain(
      "[Activate: Main] not available right now: needs 1 or more DON!! attached to this card",
    );
    const board = (content.split("## YOUR BOARD")[1] ?? "").split("##")[0]!;
    expect(board).toContain(
      "its own text can switch on [Rush] this turn -- meet that condition and it attacks",
    );
    expect(board).not.toContain("[Activate: Main] not available");
  });

  it("says outright that a [Rush: Character] body cannot reach the Leader", async () => {
    const game = scenario()
      .decks(
        "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("llm-rush-character")
      .atTurn(11, { active: "p1" })
      .withHand("p1", [instance("fresh", "EB04-007")])
      .withBoard("p1", [character("veteran", "EB04-007", { playedTurn: 9 })])
      // OP16-011 has printed 8000 power, which is required to enable EB04-007's activation.
      .withBoard("p2", [character("vista", "OP16-011", { rested: true })])
      .build();
    game.play({ type: "play-card", cardNumber: "EB04-007" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
    game.play({ type: "activate-main", sourceInstanceId: "fresh" });

    const client = new RecordingClient();
    await new LlmAgent(client).chooseAction(observe(game.state, "p1"));
    const content = client.requests[0]!.messages[1]!.content;
    const board = (content.split("## YOUR BOARD")[1] ?? "").split(
      "- stage:",
    )[0]!;

    expect(board).toContain("keywords: Rush: Character");
    expect(board).toContain("can attack Characters ONLY this turn");
    expect(board.split("can attack Characters ONLY")).toHaveLength(2);

    const offers = (content.split("# AVAILABLE ACTIONS")[1] ?? "").split("\n");
    const leaderSwings = offers.filter((line) =>
      line.includes("target op-leader"),
    );
    expect(leaderSwings.length).toBeGreaterThan(0);
    for (const swing of leaderSwings) {
      expect(swing).not.toContain("attacker board-2");
    }
    expect(
      offers.some(
        (line) =>
          line.includes("attacker board-2") &&
          line.includes("target op-board-1"),
      ),
    ).toBe(true);
  });

  it("recounts two turns of events, not the whole game", async () => {
    const service = new GameService();
    let observation = service.create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-event-window",
      startingPlayer: "p1",
    });
    const requests: LlmChatRequest[] = [];
    const agent = new LlmAgent({
      async complete(request) {
        requests.push(structuredClone(request));
        // Prefer declining counters because answering a Counter step with one arbitrary card is rejected by the engine.
        const content = request.messages.at(-1)!.content;
        const chosen =
          labelMatching(content, "without more counters") ??
          labelMatching(content, "End the turn") ??
          "action-1";
        return {
          content: JSON.stringify({ actionIds: [chosen], reasoning: "n/a" }),
        };
      },
    });
    for (let step = 0; step < 120; step += 1) {
      if (observation.phase === "finished") break;
      const action = await agent.chooseAction(observation);
      observation = service.act(
        observation.gameId,
        observation.revision,
        action.actionId,
      );
    }

    const contents = requests.map((request) => request.messages[1]!.content);
    const late = contents.filter((content) => {
      const turn = /^Turn (\d+)\./m.exec(content);
      return turn ? Number(turn[1]) > 4 : false;
    });
    expect(late.length).toBeGreaterThan(0);
    for (const content of late) {
      const events = (content.split("# RECENT EVENTS")[1] ?? "").split(
        "# SITUATION",
      )[0]!;
      expect(events).not.toContain("game-created");
      expect(events.split("turn-ended").length - 1).toBeLessThanOrEqual(2);
    }
  });

  it("sends the reasoning effort the phase is configured for", async () => {
    const observation = new GameService().create({
      p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
      p2: resolveDeck("(Green) Roronoa Zoro - Starter Deck 32"),
      seed: "llm-effort",
    });
    const client = new RecordingClient();
    const agent = new LlmAgent(client, undefined, {
      reasoningEffort: { default: "high", byPhase: { mulligan: "low" } },
    });
    const plain = new RecordingClient();

    await agent.chooseAction(observation);
    await new LlmAgent(plain).chooseAction(observation);

    expect(observation.phase).toBe("mulligan");
    expect(client.requests[0]?.reasoningEffort).toBe("low");
    expect(plain.requests[0]).not.toHaveProperty("reasoningEffort");
  });
});

describe("prompt cache breakpoints", () => {
  const respond =
    (bodies: unknown[]) => async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return new Response(
        JSON.stringify({
          id: "response",
          object: "response",
          created_at: 0,
          status: "completed",
          model: "gpt-5.6",
          output: [
            {
              id: "message",
              type: "message",
              status: "completed",
              role: "assistant",
              content: [
                {
                  type: "output_text",
                  text: '{"actionIds":["r0:pass"],"reasoning":"Pass."}',
                  annotations: [],
                  logprobs: [],
                },
              ],
            },
          ],
        }),
        { headers: { "content-type": "application/json" } },
      );
    };
  const markedIndexes = (body: unknown) =>
    (body as { input: { content?: unknown }[] }).input.flatMap((item, index) =>
      Array.isArray(item.content) &&
      item.content.some(
        (block: { prompt_cache_breakpoint?: unknown }) =>
          block.prompt_cache_breakpoint !== undefined,
      )
        ? [index]
        : [],
    );

  it("marks the system message and nothing else", async () => {
    const bodies: unknown[] = [];
    await new OpenAiChatClient({
      model: "gpt-5.6",
      apiKey: "test",
      fetch: respond(bodies) as unknown as typeof globalThis.fetch,
    }).complete({
      messages: [
        { role: "system", content: "rules" },
        { role: "user", content: "turn 4" },
      ],
      promptCacheKey: "stable",
    });

    expect(markedIndexes(bodies[0])).toEqual([0]);
  });

  it("marks nothing on a model without explicit caching", async () => {
    const bodies: unknown[] = [];
    await new OpenAiChatClient({
      model: "gpt-4.1",
      apiKey: "test",
      fetch: respond(bodies) as unknown as typeof globalThis.fetch,
    }).complete({
      messages: [
        { role: "system", content: "rules" },
        { role: "user", content: "turn 1" },
      ],
    });

    expect(markedIndexes(bodies[0])).toEqual([]);
    expect(
      (bodies[0] as { input: { content: unknown }[] }).input[0]!.content,
    ).toBe("rules");
  });

  it("keeps the response format identical as the legal actions change", async () => {
    const bodies: unknown[] = [];
    const fetch = respond(bodies) as unknown as typeof globalThis.fetch;
    const client = new OpenAiChatClient({
      model: "gpt-5.6",
      apiKey: "test",
      fetch,
    });
    await client.complete({
      messages: [{ role: "user", content: "turn 1" }],
      promptCacheKey: "stable",
    });
    await client.complete({
      messages: [{ role: "user", content: "turn 2" }],
      promptCacheKey: "stable",
    });

    const format = (body: unknown) => (body as { text: unknown }).text;
    expect(format(bodies[1])).toEqual(format(bodies[0]));
    expect(JSON.stringify(format(bodies[0]))).not.toContain("r0:pass");
    const pattern = new RegExp(
      (
        format(bodies[0]) as {
          format: {
            schema: {
              properties: { actionIds: { items: { pattern: string } } };
            };
          };
        }
      ).format.schema.properties.actionIds.items.pattern,
    );
    expect(pattern.test("action-1")).toBe(true);
    expect(pattern.test("action-12")).toBe(true);
    expect(pattern.test("r77:pass-counter")).toBe(false);
    expect(pattern.test("action-")).toBe(false);
  });

  it("asks for a provider summary only when a run opts into one", async () => {
    const bodies: unknown[] = [];
    const fetch = respond(bodies) as unknown as typeof globalThis.fetch;
    await new OpenAiChatClient({
      model: "gpt-5.6",
      apiKey: "test",
      fetch,
    }).complete({
      messages: [{ role: "user", content: "choose" }],
      reasoningEffort: "low",
    });
    await new OpenAiChatClient({
      model: "gpt-5.6",
      apiKey: "test",
      fetch,
      reasoningSummary: "detailed",
    }).complete({
      messages: [{ role: "user", content: "choose" }],
      reasoningEffort: "low",
    });

    expect(bodies[0]).toMatchObject({ reasoning: { effort: "low" } });
    expect((bodies[0] as { reasoning: object }).reasoning).not.toHaveProperty(
      "summary",
    );
    expect(bodies[1]).toMatchObject({
      reasoning: { effort: "low", summary: "detailed" },
    });
  });
});
