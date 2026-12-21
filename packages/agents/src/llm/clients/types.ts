export interface LlmChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type ReasoningEffort =
  "none" | "low" | "medium" | "high" | "xhigh" | "max";

export const TURN_PLAN_DESCRIPTION =
  "The steps of your plan for this turn that are still to come, this action's own step first. Empty on the opponent's turn and whenever you are holding to a plan already shown to you unchanged; a non-empty list replaces the plan you were shown.";

export interface LlmChatRequest {
  messages: readonly LlmChatMessage[];
  promptCacheKey?: string;
  signal?: AbortSignal;
  reasoningEffort?: ReasoningEffort;
}

export interface LlmChatResponse {
  content: string;
  reasoningSummary?: string;
  rawExchange?: { request: unknown; response: unknown };
}

export interface LlmChatClient {
  complete(request: LlmChatRequest): Promise<LlmChatResponse>;
}

const TRANSIENT_SOCKET_CODES = new Set([
  "UND_ERR_SOCKET",
  "ECONNRESET",
  "ECONNABORTED",
  "EPIPE",
  "ETIMEDOUT",
  "EAI_AGAIN",
]);

export function isTransientTransportError(error: unknown): boolean {
  for (
    let current: unknown = error, depth = 0;
    current instanceof Error && depth < 5;
    current = current.cause, depth += 1
  ) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && TRANSIENT_SOCKET_CODES.has(code)) {
      return true;
    }
    if (
      current.message === "terminated" ||
      current.message === "fetch failed"
    ) {
      return true;
    }
  }
  return false;
}

export function isTransientHttpError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === "number" && (status === 429 || status >= 500)) {
    return true;
  }
  return isTransientTransportError(error);
}

const sleep = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

export async function withTransientRetry<T>(
  maxRetries: number,
  isTransient: (error: unknown) => boolean,
  operation: () => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxRetries || !isTransient(error)) throw error;
      const delayMs = 500 * 2 ** attempt;
      console.warn(
        `LLM_TRANSIENT_RETRY: ${
          error instanceof Error ? error.message : String(error)
        } (attempt ${attempt + 1}/${maxRetries}); retrying in ${delayMs}ms`,
      );
      await sleep(delayMs);
    }
  }
}
