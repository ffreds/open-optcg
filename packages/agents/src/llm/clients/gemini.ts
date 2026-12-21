import {
  isTransientHttpError,
  withTransientRetry,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
  type ReasoningEffort,
} from "./types.js";

export interface GeminiChatClientOptions {
  model: string;
  apiKey?: string;
  baseURL?: string;
  temperature?: number;
  maxRetries?: number;
  thinkingBudget?: number;
  reasoningSummary?: "auto" | "concise" | "detailed" | null;
  // Off by default because Gemini named CachedContent disables whole-conversation implicit prefix caching.
  explicitCache?: boolean;
  cacheTtlSeconds?: number;
  fetch?: typeof globalThis.fetch;
}

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_CACHE_TTL_SECONDS = 1800;

interface GeminiPart {
  text: string;
  thought?: boolean;
}
interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

// Gemini's responseSchema rejects regex pattern; omitting enum keeps the request static for prefix caching.
const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    turnPlan: { type: "array", items: { type: "string" } },
    reasoning: { type: "string" },
    actionIds: { type: "array", items: { type: "string" }, minItems: 1 },
  },
  required: ["turnPlan", "reasoning", "actionIds"],
} as const;

export function toGeminiRequest(request: LlmChatRequest): {
  systemInstruction?: { parts: GeminiPart[] };
  contents: GeminiContent[];
} {
  const system: string[] = [];
  const contents: GeminiContent[] = [];
  for (const { role, content } of request.messages) {
    if (role === "system") {
      system.push(content);
      continue;
    }
    contents.push({
      role: role === "assistant" ? "model" : "user",
      parts: [{ text: content }],
    });
  }
  return {
    ...(system.length > 0
      ? { systemInstruction: { parts: system.map((text) => ({ text })) } }
      : {}),
    contents,
  };
}

export class GeminiChatClient implements LlmChatClient {
  readonly #options: GeminiChatClientOptions;
  readonly #fetch: typeof globalThis.fetch;
  readonly #maxRetries: number;
  readonly #baseURL: string;
  #cacheName: string | undefined;
  #cacheUnavailable = false;

  constructor(options: GeminiChatClientOptions) {
    this.#options = options;
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#baseURL = (options.baseURL ?? DEFAULT_BASE_URL).replace(/\/$/, "");
  }

  get cacheName(): string | undefined {
    return this.#cacheName;
  }

  async complete(request: LlmChatRequest): Promise<LlmChatResponse> {
    const { systemInstruction, contents } = toGeminiRequest(request);
    const cacheName =
      systemInstruction && this.#useExplicitCache()
        ? await this.#ensureCache(systemInstruction, request.signal)
        : undefined;
    const body: Record<string, unknown> = {
      contents,
      // Never send both cachedContent and systemInstruction; Gemini rejects requests that include both.
      ...(cacheName
        ? { cachedContent: cacheName }
        : systemInstruction
          ? { systemInstruction }
          : {}),
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
        ...(this.#options.temperature === undefined
          ? {}
          : { temperature: this.#options.temperature }),
        ...thinkingConfig(this.#options, request.reasoningEffort),
      },
    };
    const result = await withTransientRetry(
      this.#maxRetries,
      isTransientHttpError,
      () =>
        this.#post(
          `/models/${this.#options.model}:generateContent`,
          body,
          request.signal,
        ),
    );
    return readGeminiResult(result, body);
  }

  #useExplicitCache(): boolean {
    return (this.#options.explicitCache ?? false) && !this.#cacheUnavailable;
  }

  async #ensureCache(
    systemInstruction: { parts: GeminiPart[] },
    signal: AbortSignal | undefined,
  ): Promise<string | undefined> {
    if (this.#cacheName) return this.#cacheName;
    try {
      const created = await this.#post(
        "/cachedContents",
        {
          model: `models/${this.#options.model}`,
          systemInstruction,
          ttl: `${this.#options.cacheTtlSeconds ?? DEFAULT_CACHE_TTL_SECONDS}s`,
          displayName: "open-optcg-decision-prompt",
        },
        signal,
      );
      const name = (created as { name?: unknown }).name;
      if (typeof name !== "string") throw new Error("MISSING_CACHE_NAME");
      this.#cacheName = name;
      return name;
    } catch (error) {
      this.#cacheUnavailable = true;
      console.warn(
        `GEMINI_EXPLICIT_CACHE_UNAVAILABLE: ${
          error instanceof Error ? error.message : String(error)
        }; sending the system instruction inline for the rest of this run.`,
      );
      return undefined;
    }
  }

  async deleteCache(): Promise<void> {
    if (!this.#cacheName) return;
    const name = this.#cacheName;
    this.#cacheName = undefined;
    const response = await this.#fetch(`${this.#baseURL}/${name}`, {
      method: "DELETE",
      headers: this.#headers(),
    });
    if (!response.ok && response.status !== 404) {
      console.warn(`GEMINI_CACHE_DELETE_${response.status}: ${name}`);
    }
  }

  #headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      ...(this.#options.apiKey
        ? { "x-goog-api-key": this.#options.apiKey }
        : {}),
    };
  }

  async #post(
    path: string,
    body: unknown,
    signal: AbortSignal | undefined,
  ): Promise<unknown> {
    const response = await this.#fetch(`${this.#baseURL}${path}`, {
      method: "POST",
      headers: this.#headers(),
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw Object.assign(
        new Error(`GEMINI_${response.status}: ${detail.slice(0, 400)}`),
        { status: response.status },
      );
    }
    return (await response.json()) as unknown;
  }
}

// Gemini rejects "none" and "minimal" thinking levels on this model, so map none to "low" instead of omitting it.
const THINKING_LEVELS: Record<ReasoningEffort, "low" | "medium" | "high"> = {
  none: "low",
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "high",
  max: "high",
};

// Omit thinkingConfig when empty (differs from absent in Gemini API); explicit thinkingBudget overrides effort.
function thinkingConfig(
  options: GeminiChatClientOptions,
  effort: ReasoningEffort | undefined,
): {
  thinkingConfig?: Record<string, unknown>;
} {
  const config = {
    ...(effort ? { thinkingLevel: THINKING_LEVELS[effort] } : {}),
    ...(options.thinkingBudget === undefined
      ? {}
      : { thinkingBudget: options.thinkingBudget }),
    ...(options.reasoningSummary ? { includeThoughts: true } : {}),
  };
  return Object.keys(config).length > 0 ? { thinkingConfig: config } : {};
}

function readGeminiResult(result: unknown, body: unknown): LlmChatResponse {
  const candidate = (
    result as { candidates?: { content?: { parts?: GeminiPart[] } }[] } | null
  )?.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const content = parts
    .filter((part) => !part.thought)
    .map((part) => part.text)
    .join("");
  const reasoningSummary = parts
    .filter((part) => part.thought)
    .map((part) => part.text.trim())
    .filter(Boolean)
    .join("\n\n");
  if (content.length === 0) {
    throw new Error(
      `GEMINI_EMPTY_RESPONSE: ${JSON.stringify(result).slice(0, 300)}`,
    );
  }
  return {
    content,
    ...(reasoningSummary ? { reasoningSummary } : {}),
    rawExchange: { request: body, response: result },
  };
}
