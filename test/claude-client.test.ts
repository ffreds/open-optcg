import { describe, expect, it } from "vitest";
import { ClaudeChatClient, claudeMessages } from "@one-piece-sim/agents/claude";
import { createChatClient } from "@one-piece-sim/agents/chat-client";

interface Sent {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}

function fakeClaude(reply: Record<string, unknown>) {
  const sent: Sent[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      url: input instanceof Request ? input.url : input.toString(),
      headers: new Headers(init?.headers),
      body: JSON.parse(init?.body as string) as Record<string, unknown>,
    });
    return new Response(
      JSON.stringify({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "claude-opus-5-5",
        content: [],
        stop_reason: "end_turn",
        stop_details: null,
        usage: { input_tokens: 1, output_tokens: 1 },
        ...reply,
      }),
      { headers: { "content-type": "application/json" } },
    );
  }) as typeof globalThis.fetch;
  return { fetch, sent };
}

const answer = JSON.stringify({
  turnPlan: [],
  reasoning: "Attack the Leader.",
  actionIds: ["action-2"],
});

describe("Claude chat client", () => {
  it("caches the rules prompt and asks for the action schema", async () => {
    const { fetch, sent } = fakeClaude({
      content: [{ type: "text", text: answer }],
    });
    const client = new ClaudeChatClient({ apiKey: "test-key", fetch });

    const reply = await client.complete({
      messages: [
        { role: "system", content: "rules" },
        { role: "user", content: "state 1" },
      ],
      reasoningEffort: "high",
    });

    expect(reply.content).toBe(answer);
    const [request] = sent;
    expect(new URL(request!.url).pathname).toBe("/v1/messages");
    const credential = `${request!.headers.get("x-api-key") ?? ""} ${request!.headers.get("authorization") ?? ""}`;
    expect(credential).toContain("test-key");
    expect(request!.headers.get("anthropic-beta")).toContain(
      "server-side-fallback-2026-07-01",
    );
    const body = request!.body as {
      model: string;
      system: { text: string; cache_control: unknown }[];
      messages: unknown;
      fallbacks: unknown;
      output_config: {
        effort: string;
        format: { type: string; schema: { required: string[] } };
      };
    };
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.fallbacks).toBe("default");
    expect(body.system).toEqual([
      { type: "text", text: "rules", cache_control: { type: "ephemeral" } },
    ]);
    expect(body.messages).toEqual([{ role: "user", content: "state 1" }]);
    expect(body.output_config.effort).toBe("high");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.output_config.format.schema.required).toEqual([
      "turnPlan",
      "reasoning",
      "actionIds",
    ]);
  });

  it("maps effort none to low, since thinking cannot be turned off", async () => {
    const { fetch, sent } = fakeClaude({
      content: [{ type: "text", text: answer }],
    });
    await new ClaudeChatClient({ apiKey: "k", fetch }).complete({
      messages: [{ role: "user", content: "state" }],
      reasoningEffort: "none",
    });
    expect(
      (sent[0]!.body as { output_config: { effort: string } }).output_config
        .effort,
    ).toBe("low");
  });

  it("reports a refusal instead of returning an empty move", async () => {
    const { fetch } = fakeClaude({
      stop_reason: "refusal",
      stop_details: { type: "refusal", category: null, explanation: "no" },
    });
    await expect(
      new ClaudeChatClient({ apiKey: "k", fetch }).complete({
        messages: [{ role: "user", content: "state" }],
      }),
    ).rejects.toThrow(/CLAUDE_REFUSAL/);
  });

  it("folds later system notes into the next user turn", () => {
    expect(
      claudeMessages({
        messages: [
          { role: "system", content: "rules" },
          { role: "user", content: "state 1" },
          { role: "assistant", content: "{}" },
          { role: "system", content: "note" },
          { role: "user", content: "state 2" },
        ],
      }),
    ).toEqual({
      system: "rules",
      messages: [
        { role: "user", content: "state 1" },
        { role: "assistant", content: "{}" },
        { role: "user", content: "note\n\nstate 2" },
      ],
    });
  });

  it("is picked for a claude- model when an Anthropic key is set", () => {
    const client = createChatClient({
      model: "claude-opus-5-5",
      env: { ANTHROPIC_API_KEY: "k" },
    });
    expect(client).toBeInstanceOf(ClaudeChatClient);
  });
});
