import {
  ChatCompletionsChatClient,
  STRUCTURED_OUTPUT_MODES,
  type StructuredOutputMode,
} from "./chat-completions.js";
import { ClaudeChatClient } from "./claude.js";
import { GeminiChatClient } from "./gemini.js";
import { OpenAiChatClient } from "./openai.js";
import { OtariChatClient } from "./otari.js";
import type { LlmChatClient } from "./types.js";

export interface ChatClientEnv {
  LLM_MODEL?: string | undefined;
  LLM_PROVIDER?: string | undefined;
  LLM_BASE_URL?: string | undefined;
  LLM_API?: string | undefined;
  LLM_STRUCTURED_OUTPUTS?: string | undefined;
  LLM_EXPLICIT_CACHE?: string | undefined;
  GEMINI_THINKING_BUDGET?: string | undefined;
  OPENAI_API_KEY?: string | undefined;
  GEMINI_API_KEY?: string | undefined;
  ANTHROPIC_API_KEY?: string | undefined;
  OTARI_AI_TOKEN?: string | undefined;
  GATEWAY_API_BASE?: string | undefined;
  GATEWAY_API_KEY?: string | undefined;
}

export interface ChatClientOptions {
  model: string;
  sessionLabel?: string;
  credential?: string;
  reasoningSummary?: "auto" | "concise" | "detailed" | null;
  env?: ChatClientEnv;
}

export function environmentApiKey(env: ChatClientEnv): string | undefined {
  if (env.LLM_API?.toLowerCase() === "gemini") {
    return env.GEMINI_API_KEY ?? env.OPENAI_API_KEY;
  }
  return env.OPENAI_API_KEY;
}

function structuredOutputMode(value: string | undefined): {
  structuredOutputs?: StructuredOutputMode;
} {
  const normalised = value?.toLowerCase();
  if (normalised === undefined) return {};
  if (normalised === "false" || normalised === "off") {
    return { structuredOutputs: "off" };
  }
  return STRUCTURED_OUTPUT_MODES.includes(normalised as StructuredOutputMode)
    ? { structuredOutputs: normalised as StructuredOutputMode }
    : {};
}

export function createChatClient(options: ChatClientOptions): LlmChatClient {
  const env = options.env ?? process.env;
  const provider = env.LLM_PROVIDER?.toLowerCase();
  if (
    provider === "anthropic" ||
    (provider === undefined &&
      options.model.startsWith("claude-") &&
      Boolean(options.credential ?? env.ANTHROPIC_API_KEY))
  ) {
    // Without a key, the Anthropic SDK falls back to ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
    const apiKey = options.credential ?? env.ANTHROPIC_API_KEY;
    return new ClaudeChatClient({
      model: options.model,
      ...(apiKey ? { apiKey } : {}),
    });
  }
  const platformToken = options.credential?.startsWith("tk_")
    ? options.credential
    : env.OTARI_AI_TOKEN;
  const gatewayCredentials = Boolean(
    platformToken ?? env.GATEWAY_API_BASE ?? env.GATEWAY_API_KEY,
  );
  const providerKey = options.credential?.startsWith("tk_")
    ? undefined
    : (options.credential ?? environmentApiKey(env));
  const useGateway =
    provider === "otari" ||
    (provider === undefined && !providerKey && gatewayCredentials);
  if (useGateway) {
    return new OtariChatClient({
      model: options.model,
      ...(platformToken ? { platformToken } : {}),
      ...(env.GATEWAY_API_BASE ? { apiBase: env.GATEWAY_API_BASE } : {}),
      ...(env.GATEWAY_API_KEY ? { apiKey: env.GATEWAY_API_KEY } : {}),
      ...(options.sessionLabel ? { sessionLabel: options.sessionLabel } : {}),
      ...(options.reasoningSummary === undefined
        ? {}
        : { reasoningSummary: options.reasoningSummary }),
    });
  }
  if (env.LLM_API?.toLowerCase() === "gemini") {
    return new GeminiChatClient({
      model: options.model,
      ...(providerKey ? { apiKey: providerKey } : {}),
      ...(env.LLM_BASE_URL ? { baseURL: env.LLM_BASE_URL } : {}),
      ...(env.LLM_EXPLICIT_CACHE?.toLowerCase() === "true"
        ? { explicitCache: true }
        : {}),
      ...(env.GEMINI_THINKING_BUDGET
        ? { thinkingBudget: Number(env.GEMINI_THINKING_BUDGET) }
        : {}),
      ...(options.reasoningSummary === undefined
        ? {}
        : { reasoningSummary: options.reasoningSummary }),
    });
  }
  if (env.LLM_API?.toLowerCase() === "chat") {
    if (!env.LLM_BASE_URL)
      throw new Error("LLM_BASE_URL is required for LLM_API=chat");
    return new ChatCompletionsChatClient({
      model: options.model,
      baseURL: env.LLM_BASE_URL,
      ...(providerKey ? { apiKey: providerKey } : {}),
      ...structuredOutputMode(env.LLM_STRUCTURED_OUTPUTS),
    });
  }
  return new OpenAiChatClient({
    model: options.model,
    ...(providerKey ? { apiKey: providerKey } : {}),
    ...(env.LLM_BASE_URL ? { baseURL: env.LLM_BASE_URL } : {}),
    ...(options.reasoningSummary === undefined
      ? {}
      : { reasoningSummary: options.reasoningSummary }),
  });
}
