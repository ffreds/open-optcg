import type { RulesStamp } from "@one-piece-sim/engine-core";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { MatchConfig } from "./controller.js";

export interface ScorerOption {
  actionId: string;
  p: number;
}

export interface ScorerNote {
  options: readonly ScorerOption[];
  winProbability: number;
  drop: number;
}

export interface ScorerReview {
  checkpoint: string | null;
  seat: PlayerId | null;
  notes: readonly (ScorerNote | null)[];
}

export interface ReviewFlag {
  actionIndex: number;
  player: PlayerId;
  actionId: string;
  preferred: string | null;
  note: string;
}

const FEEDBACK_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function note(value: unknown): ScorerNote | null {
  if (!isRecord(value) || !Array.isArray(value["options"])) return null;
  const options = value["options"].flatMap((option: unknown) =>
    isRecord(option) &&
    typeof option["actionId"] === "string" &&
    typeof option["p"] === "number"
      ? [{ actionId: option["actionId"], p: option["p"] }]
      : [],
  );
  const winProbability = value["winProbability"];
  const drop = value["drop"];
  if (typeof winProbability !== "number" || typeof drop !== "number")
    return null;
  return { options, winProbability, drop };
}

// Must count decision lines identically to parseExportedMatch so entry i aligns with action i.
export function parseScorerReview(text: string): ScorerReview | null {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  let header: unknown;
  try {
    header = JSON.parse(lines[0] ?? "");
  } catch {
    return null;
  }
  if (!isRecord(header) || header["kind"] !== "header") return null;
  const notes: (ScorerNote | null)[] = [];
  let any = false;
  for (const line of lines.slice(1)) {
    const parsed: unknown = JSON.parse(line);
    if (
      !isRecord(parsed) ||
      parsed["kind"] !== "decision" ||
      typeof parsed["actionId"] !== "string"
    )
      continue;
    const entry = note(parsed["scorer"]);
    any ||= entry !== null;
    notes.push(entry);
  }
  if (!any) return null;
  const about = isRecord(header["scorer"]) ? header["scorer"] : {};
  const seat = about["seat"];
  return {
    checkpoint:
      typeof about["checkpoint"] === "string" ? about["checkpoint"] : null,
    seat: seat === "p1" || seat === "p2" ? seat : null,
    notes,
  };
}

export function feedbackJsonl(input: {
  config: MatchConfig;
  rules?: RulesStamp;
  actions: readonly string[];
  checkpoint: string | null;
  flags: readonly ReviewFlag[];
  exportedAt: string;
}): string {
  const header = {
    kind: "feedback-header",
    version: FEEDBACK_VERSION,
    exportedAt: input.exportedAt,
    config: input.config,
    ...(input.rules ? { rules: input.rules } : {}),
    checkpoint: input.checkpoint,
    actions: input.actions,
  };
  const flags = [...input.flags]
    .sort((a, b) => a.actionIndex - b.actionIndex)
    .map((flag) => ({ kind: "flag", ...flag }));
  return `${[header, ...flags].map((line) => JSON.stringify(line)).join("\n")}\n`;
}

export function withFlag(
  flags: readonly ReviewFlag[],
  flag: ReviewFlag,
): ReviewFlag[] {
  return [
    ...flags.filter((existing) => existing.actionIndex !== flag.actionIndex),
    flag,
  ];
}
