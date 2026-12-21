import {
  GatewayTimeoutError,
  OtariClient,
  OtariError,
  RateLimitError,
  UpstreamProviderError,
} from "@mozilla-ai/otari";
import { readResponsesResult, responsesRequestBody } from "./openai.js";
import {
  isTransientTransportError,
  withTransientRetry,
  type LlmChatClient,
  type LlmChatRequest,
  type LlmChatResponse,
} from "./types.js";

export interface OtariChatClientOptions {
  model: string;
  platformToken?: string;
  apiBase?: string;
  apiKey?: string;
  temperature?: number;
  maxRetries?: number;
  reasoningSummary?: "auto" | "concise" | "detailed" | null;
  sessionLabel?: string;
  fetch?: typeof globalThis.fetch;
}

function isTransientOtariError(error: unknown): boolean {
  const gateway =
    error instanceof Error && error.cause instanceof OtariError
      ? error.cause
      : error;
  if (
    gateway instanceof GatewayTimeoutError ||
    gateway instanceof UpstreamProviderError ||
    gateway instanceof RateLimitError
  ) {
    return true;
  }
  if (gateway instanceof OtariError) {
    return gateway.statusCode !== undefined && gateway.statusCode >= 500;
  }
  return isTransientTransportError(error);
}

function describeGatewayError(error: unknown): unknown {
  if (!(error instanceof OtariError)) return error;
  const detail =
    error.message && error.message !== OtariError.defaultMessage
      ? error.message
      : undefined;
  const status = error.statusCode === undefined ? "" : ` ${error.statusCode}`;
  return Object.assign(
    new Error(
      `OTARI_GATEWAY_ERROR: ${error.name}${status}${detail ? `: ${detail}` : ""}`,
    ),
    { cause: error },
  );
}

export class OtariChatClient implements LlmChatClient {
  readonly #client: OtariClient;
  readonly #model: string;
  readonly #temperature: number | undefined;
  readonly #maxRetries: number;
  readonly #sessionLabel: string | undefined;
  readonly #reasoningSummary: OtariChatClientOptions["reasoningSummary"];

  constructor(options: OtariChatClientOptions) {
    this.#reasoningSummary = options.reasoningSummary;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#client = new OtariClient({
      ...(options.platformToken
        ? { platformToken: options.platformToken }
        : {}),
      ...(options.apiBase ? { apiBase: options.apiBase } : {}),
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    this.#model = options.model;
    this.#temperature = options.temperature;
    this.#sessionLabel = options.sessionLabel;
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
    const gatewayBody = {
      ...body,
      ...(this.#sessionLabel ? { session_label: this.#sessionLabel } : {}),
    };
    const result = await withTransientRetry(
      this.#maxRetries,
      isTransientOtariError,
      async () => {
        // Gateway SDK takes no per-call AbortSignal; race against the deadline so hung requests cannot outlive turn timeouts.
        const call = this.#client.response(
          gatewayBody as { model: string; input: unknown },
        );
        try {
          return await (request.signal
            ? raceSignal(call, request.signal)
            : call);
        } catch (error) {
          throw describeGatewayError(error);
        }
      },
    );
    return readResponsesResult(result, gatewayBody);
  }
}

function raceSignal<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(abortError(signal));
  return Promise.race([
    operation,
    new Promise<never>((_resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          reject(abortError(signal));
        },
        { once: true },
      );
    }),
  ]);
}

// Flatten signal.reason to a string in cause (never pass an Error) so withTransientRetry cannot treat an abort as transient.
function abortError(signal: AbortSignal): Error {
  const reason: unknown = signal.reason;
  return Object.assign(new Error("LLM_ABORTED"), {
    cause: reason instanceof Error ? reason.message : String(reason),
  });
}
