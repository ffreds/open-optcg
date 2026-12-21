import Anthropic from "@anthropic-ai/sdk";
import {
  TURN_PLAN_DESCRIPTION,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
  type ReasoningEffort,
} from "./types.js";

export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

export interface ClaudeChatClientOptions {
  apiKey?: string;
  model?: string;
  /** Used when a request names no effort. Claude Opus 5.5 defaults to "medium" server-side. */
  effort?: ClaudeEffort;
  maxRetries?: number;
  /** Set in the browser app: the player's own key is sent straight to the Claude API. */
  browser?: boolean;
  fetch?: typeof globalThis.fetch;
}

type ClaudeEffort = "low" | "medium" | "high" | "xhigh" | "max";

// Mirrors the chat-completions schema so every client returns the same reply shape.
const ACTION_SCHEMA = {
  type: "object",
  properties: {
    turnPlan: {
      type: "array",
      items: { type: "string" },
      description: TURN_PLAN_DESCRIPTION,
    },
    reasoning: {
      type: "string",
      description:
        "Why this line, in one or two sentences: the candidate you rejected and what decided it.",
    },
    actionIds: {
      type: "array",
      items: { type: "string", pattern: "^action-[0-9]+$" },
      minItems: 1,
    },
  },
  required: ["turnPlan", "reasoning", "actionIds"],
  additionalProperties: false,
} as const;

function claudeEffort(
  effort: ReasoningEffort | undefined,
  fallback: ClaudeEffort | undefined,
): ClaudeEffort | undefined {
  if (effort === undefined) return fallback;
  // Claude Opus 5.5 cannot turn thinking off; "low" is the lightest setting.
  return effort === "none" ? "low" : effort;
}

/**
 * The agent's conversation in Messages API form: its first system message
 * becomes the cached `system` prompt, and any later system note rides on the
 * next user turn so the history stays append-only for caching.
 */
export function claudeMessages(request: LlmChatRequest): {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
} {
  const [first, ...rest] = request.messages;
  const system = first?.role === "system" ? first.content : "";
  const turns = first?.role === "system" ? rest : request.messages;
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  let pendingNotes: string[] = [];
  for (const message of turns) {
    if (message.role === "system") {
      pendingNotes.push(message.content);
      continue;
    }
    const content =
      message.role === "user" && pendingNotes.length > 0
        ? `${pendingNotes.join("\n\n")}\n\n${message.content}`
        : message.content;
    if (message.role === "user") pendingNotes = [];
    messages.push({ role: message.role, content });
  }
  if (pendingNotes.length > 0) {
    messages.push({ role: "user", content: pendingNotes.join("\n\n") });
  }
  return { system, messages };
}

export class ClaudeChatClient implements LlmChatClient {
  readonly #client: Anthropic;
  readonly #model: string;
  readonly #effort: ClaudeEffort | undefined;

  constructor(options: ClaudeChatClientOptions = {}) {
    this.#client = new Anthropic({
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
      maxRetries: options.maxRetries ?? 2,
      ...(options.browser ? { dangerouslyAllowBrowser: true } : {}),
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    this.#model = options.model ?? DEFAULT_CLAUDE_MODEL;
    this.#effort = options.effort;
  }

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    const { system, messages } = claudeMessages(request);
    const effort = claudeEffort(request.reasoningEffort, this.#effort);
    const body: Anthropic.Beta.MessageCreateParamsNonStreaming = {
      model: this.#model,
      max_tokens: 16_000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // The rules prompt and match context never change within a game, so the prefix caches.
      system: [
        { type: "text", text: system, cache_control: { type: "ephemeral" } },
      ],
      cache_control: { type: "ephemeral" },
      messages,
      output_config: {
        ...(effort ? { effort } : {}),
        format: { type: "json_schema", schema: ACTION_SCHEMA },
      },
    };
    const response = await this.#client.beta.messages.create(
      body,
      request.signal ? { signal: request.signal } : undefined,
    );
    if (response.stop_reason === "refusal") {
      throw new Error(
        `CLAUDE_REFUSAL: ${response.stop_details?.explanation ?? "the request was declined"}`,
      );
    }
    if (response.stop_reason === "max_tokens") {
      throw new Error("CLAUDE_MAX_TOKENS: the reply was cut off");
    }
    const content = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("");
    if (content.length === 0) {
      throw new Error(`CLAUDE_EMPTY_RESPONSE: ${response.stop_reason ?? ""}`);
    }
    return { content, rawExchange: { request: body, response } };
  }
}
