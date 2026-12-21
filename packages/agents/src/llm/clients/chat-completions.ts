import {
  isTransientHttpError,
  withTransientRetry,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
  TURN_PLAN_DESCRIPTION,
} from "./types.js";

export interface ChatCompletionsClientOptions {
  model: string;
  baseURL: string;
  apiKey?: string;
  temperature?: number;
  maxRetries?: number;
  structuredOutputs?: StructuredOutputMode;
  fetch?: typeof globalThis.fetch;
}

export const STRUCTURED_OUTPUT_MODES = [
  "json_schema",
  "json_object",
  "off",
] as const;
export type StructuredOutputMode = (typeof STRUCTURED_OUTPUT_MODES)[number];

const ACTION_ID_PATTERN = "^action-[0-9]+$";

export function chatCompletionsBody(
  model: string,
  options: {
    temperature?: number | undefined;
    structuredOutputs?: StructuredOutputMode | undefined;
  },
  request: LlmChatRequest,
): Record<string, unknown> {
  const mode = options.structuredOutputs ?? "json_schema";
  const messages = request.messages.map(({ role, content }) => ({
    role,
    content,
  }));
  // DeepSeek's json_object mode returns 400 unless a message literally contains the word "json".
  if (
    mode === "json_object" &&
    !messages.some((m) => /json/i.test(m.content))
  ) {
    const last = messages.at(-1);
    if (last) last.content = `${last.content}\n\nReply with json only.`;
    else messages.push({ role: "user", content: "Reply with json only." });
  }
  return {
    model,
    messages,
    ...(options.temperature === undefined
      ? {}
      : { temperature: options.temperature }),
    ...(request.reasoningEffort
      ? { reasoning_effort: request.reasoningEffort }
      : {}),
    ...(mode === "off"
      ? {}
      : mode === "json_object"
        ? { response_format: { type: "json_object" } }
        : {
            response_format: {
              type: "json_schema",
              json_schema: {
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
                        "Why this line, in one or two sentences: the candidate you rejected and what decided it.",
                    },
                    actionIds: {
                      type: "array",
                      items: { type: "string", pattern: ACTION_ID_PATTERN },
                      minItems: 1,
                    },
                  },
                  required: ["turnPlan", "reasoning", "actionIds"],
                  additionalProperties: false,
                },
              },
            },
          }),
  };
}

function isResponseFormatRejection(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  if (status !== 400) return false;
  const message = error instanceof Error ? error.message : String(error);
  // DeepSeek's missing-"json" prompt error mentions response_format; do not treat it as an unsupported mode.
  if (/must contain the word/i.test(message)) return false;
  return /response_format|json_schema|response format/i.test(message);
}

export class ChatCompletionsChatClient implements LlmChatClient {
  readonly #options: ChatCompletionsClientOptions;
  readonly #fetch: typeof globalThis.fetch;
  readonly #maxRetries: number;
  #mode: StructuredOutputMode;

  constructor(options: ChatCompletionsClientOptions) {
    this.#options = options;
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#mode = options.structuredOutputs ?? "json_schema";
  }

  get structuredOutputMode(): StructuredOutputMode {
    return this.#mode;
  }

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    for (;;) {
      try {
        return await this.#attempt(request);
      } catch (error) {
        const next =
          STRUCTURED_OUTPUT_MODES[
            STRUCTURED_OUTPUT_MODES.indexOf(this.#mode) + 1
          ];
        if (!isResponseFormatRejection(error) || !next) throw error;
        console.warn(
          `LLM_RESPONSE_FORMAT_UNSUPPORTED: ${this.#options.model} refused ` +
            `${this.#mode}; falling back to ${next} for the rest of this run.`,
        );
        this.#mode = next;
      }
    }
  }

  async #attempt(request: LlmChatRequest): Promise<LlmChatResponse> {
    const body = chatCompletionsBody(
      this.#options.model,
      {
        temperature: this.#options.temperature,
        structuredOutputs: this.#mode,
      },
      request,
    );
    const url = `${this.#options.baseURL.replace(/\/$/, "")}/chat/completions`;
    const result = await withTransientRetry(
      this.#maxRetries,
      isTransientHttpError,
      async () => {
        const response = await this.#fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(this.#options.apiKey
              ? { authorization: `Bearer ${this.#options.apiKey}` }
              : {}),
          },
          body: JSON.stringify(body),
          ...(request.signal ? { signal: request.signal } : {}),
        });
        if (!response.ok) {
          const detail = await response.text();
          throw Object.assign(
            new Error(
              `CHAT_COMPLETIONS_${response.status}: ${detail.slice(0, 400)}`,
            ),
            { status: response.status },
          );
        }
        return (await response.json()) as unknown;
      },
    );
    return readChatCompletionsResult(result, body);
  }
}

function readChatCompletionsResult(
  result: unknown,
  body: Record<string, unknown>,
): LlmChatResponse {
  const choice = (
    result as { choices?: { message?: { content?: unknown } }[] } | null
  )?.choices?.[0];
  const message = choice?.message;
  const content = message?.content;
  if (typeof content !== "string" || content.length === 0) {
    throw new Error(
      `CHAT_COMPLETIONS_EMPTY_RESPONSE: ${JSON.stringify(result).slice(0, 300)}`,
    );
  }
  const reasoning = (message as { reasoning_content?: unknown })
    .reasoning_content;
  return {
    content,
    ...(typeof reasoning === "string" && reasoning.length > 0
      ? { reasoningSummary: reasoning }
      : {}),
    rawExchange: { request: body, response: result },
  };
}
