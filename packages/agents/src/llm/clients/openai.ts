import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { promptRecord } from "../prompt-record.js";
import {
  isTransientTransportError,
  withTransientRetry,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
  TURN_PLAN_DESCRIPTION,
} from "./types.js";

export interface OpenAiChatClientOptions {
  model: string;
  apiKey?: string;
  baseURL?: string;
  temperature?: number;
  maxRetries?: number;
  fetch?: typeof globalThis.fetch;
  reasoningSummary?: "auto" | "concise" | "detailed" | null;
}

function isTransientOpenAiError(error: unknown): boolean {
  if (error instanceof OpenAI.APIUserAbortError) return false;
  if (
    error instanceof OpenAI.APIConnectionError ||
    error instanceof OpenAI.InternalServerError
  ) {
    return true;
  }
  return isTransientTransportError(error);
}

// Keep pattern constant across calls (never derive an enum from legal IDs); response format is part of the cached prefix.
const ACTION_ID_PATTERN = "^action-[0-9]+$";

function cacheBreakpoints(
  items: readonly { role: string; content: string }[],
): unknown[] {
  return items.map((item, index) =>
    index === 0
      ? {
          ...item,
          content: [
            {
              type: "input_text" as const,
              text: item.content,
              prompt_cache_breakpoint: { mode: "explicit" as const },
            },
          ],
        }
      : item,
  );
}

export function responsesRequestBody(
  model: string,
  options: {
    temperature?: number | undefined;
    reasoningSummary?: "auto" | "concise" | "detailed" | null | undefined;
  },
  request: LlmChatRequest,
): Record<string, unknown> {
  const { temperature } = options;
  const summary = options.reasoningSummary;
  const reasoningSummary = summary ? { summary } : {};
  const explicitCache = /^(?:[a-z-]+:)?gpt-5\.(?:[6-9]|\d{2,})(?:-|$)/.test(
    model,
  );
  const rendered = request.messages.map(({ role, content }) => ({
    role,
    content,
  }));
  const input = explicitCache ? cacheBreakpoints(rendered) : rendered;
  const body = {
    model,
    input,
    ...(temperature === undefined ? {} : { temperature }),
    ...(request.promptCacheKey
      ? { prompt_cache_key: request.promptCacheKey }
      : {}),
    ...(explicitCache
      ? { prompt_cache_options: { mode: "explicit", ttl: "30m" } }
      : {}),
    store: false,
    ...(request.reasoningEffort || summary
      ? {
          reasoning: {
            ...(request.reasoningEffort
              ? { effort: request.reasoningEffort }
              : {}),
            ...reasoningSummary,
          },
        }
      : {}),
    text: {
      format: {
        type: "json_schema",
        name: "legal_action",
        strict: true,
        schema: {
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
                "Why this line, in one or two sentences: the candidate you rejected and what decided it. Written before the action IDs so it is the thinking that produced them.",
            },
            actionIds: {
              type: "array",
              items: { type: "string", pattern: ACTION_ID_PATTERN },
              minItems: 1,
              description:
                "One action ID normally; to give several DON!! to the same target in one response, repeat that attach-don action ID once per DON!! to give; during the counter phase, ordered hand-counter action IDs followed by pass-counter.",
            },
          },
          required: ["turnPlan", "reasoning", "actionIds"],
          additionalProperties: false,
        },
      },
    },
  };
  return body;
}

interface ResponsesResult {
  output_text?: unknown;
  output?: unknown;
}

export function readResponsesResult(
  result: unknown,
  request: unknown,
): LlmChatResponse {
  const narrowed: ResponsesResult = promptRecord(result) ?? {};
  const content = narrowed.output_text;
  if (typeof content !== "string" || !content) {
    throw new Error("LLM_INVALID_RESPONSE: missing message content");
  }
  const output: readonly unknown[] = Array.isArray(narrowed.output)
    ? (narrowed.output as readonly unknown[])
    : [];
  const reasoningSummary = output
    .map((item) => promptRecord(item))
    .filter((item) => item?.type === "reasoning")
    .flatMap((item): readonly unknown[] =>
      Array.isArray(item?.summary) ? (item.summary as readonly unknown[]) : [],
    )
    .map((part) => promptRecord(part)?.text)
    .map((text) => (typeof text === "string" ? text.trim() : ""))
    .filter(Boolean)
    .join("\n\n");
  return {
    content,
    ...(reasoningSummary ? { reasoningSummary } : {}),
    rawExchange: { request, response: result },
  };
}

export class OpenAiChatClient implements LlmChatClient {
  readonly #client: OpenAI;
  readonly #model: string;
  readonly #temperature: number | undefined;
  readonly #maxRetries: number;
  readonly #reasoningSummary: OpenAiChatClientOptions["reasoningSummary"];

  constructor(options: OpenAiChatClientOptions) {
    this.#reasoningSummary = options.reasoningSummary;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#client = new OpenAI({
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      ...(options.fetch ? { fetch: options.fetch } : {}),
      maxRetries: this.#maxRetries,
    });
    this.#model = options.model;
    this.#temperature = options.temperature;
  }

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    const body = responsesRequestBody(
      this.#model,
      {
        temperature: this.#temperature,
        reasoningSummary: this.#reasoningSummary,
      },
      request,
    );
    const result = await withTransientRetry(
      this.#maxRetries,
      isTransientOpenAiError,
      () =>
        this.#client.responses.create(
          body as unknown as ResponseCreateParamsNonStreaming,
          request.signal ? { signal: request.signal } : undefined,
        ),
    );
    return readResponsesResult(result, body);
  }
}
