import {
  asStepList,
  asString,
  isRecord,
  joinLegacyReasoning,
  parseExchange,
  type RawLlmRecord,
} from "./diagnostics.js";

export type LlmDebugRecord = RawLlmRecord;

export interface LlmCallSummary {
  turn: number;
  player: string;
  actionId?: string;
  error?: string;
  reasoning?: string;
  plan?: readonly string[];
  reasoningSummary?: string;
}

export function callSummary(record: LlmDebugRecord): LlmCallSummary {
  const parsed = record.rawExchange
    ? parseExchange(record.rawExchange)
    : undefined;
  // Legacy trace format fallback: older exported traces store rationale and turnPlan at rawExchange.response top level.
  const response = isRecord(record.rawExchange?.response)
    ? record.rawExchange.response
    : undefined;
  const written =
    parsed?.reasoning ??
    asString(response?.["reasoning"]) ??
    joinLegacyReasoning(
      asString(response?.["turnPlan"]),
      asString(response?.["rationale"]),
    );
  const summary = record.reasoning === written ? undefined : record.reasoning;
  const plan = parsed?.plan ?? asStepList(response?.["turnPlan"]);
  return {
    turn: record.turn,
    player: record.player,
    ...(record.actionId ? { actionId: record.actionId } : {}),
    ...(record.error ? { error: record.error } : {}),
    ...(plan ? { plan } : {}),
    ...(written ? { reasoning: written } : {}),
    ...(summary ? { reasoningSummary: summary } : {}),
  };
}

export function hasNormalizedPayloads(
  records: readonly LlmDebugRecord[],
): boolean {
  return records.some((record) => record.payloadSource === "normalized");
}
