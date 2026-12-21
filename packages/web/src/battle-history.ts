import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  eventText,
  seat,
  type CardInstanceNames,
} from "@one-piece-sim/engine-core";
import {
  callSummary,
  hasNormalizedPayloads,
  type LlmCallSummary,
  type LlmDebugRecord,
} from "./battle-llm-debug.js";
import { escapeHtml } from "./card-text.js";
import { icon } from "./icons.js";

export interface HistoryStep {
  event: PublicEvent;
  actionCount: number;
}

export interface HistoryModel {
  steps: readonly HistoryStep[];
  records: readonly LlmDebugRecord[];
  viewer: PlayerId;
  names?: CardInstanceNames;
  rewindVerb?: string;
}

export type HistoryBand =
  { kind: "setup" } | { kind: "turn"; number: number; player: PlayerId };

export interface HistoryEntry {
  band: HistoryBand;
  actionCount: number;
  ordinal: number;
  lead: PublicEvent;
  rest: readonly PublicEvent[];
  actor: PlayerId | null;
}

// Only events whose playerId is the actor; victim-keyed events (e.g. character-ko, damage-taken) fall back to the turn player.
const ACTOR_STEPS = new Set<PublicEvent["type"]>([
  "mulligan-decided",
  "card-played",
  "stage-played",
  "event-activated",
  "ability-activated",
  "ability-triggered",
  "attack-declared",
  "attack-blocked",
  "counter-used",
  "don-attached",
  "don-activated",
  "don-returned",
  "cards-drawn",
  "turn-ended",
]);

const CAUSE_STEPS = new Set<PublicEvent["type"]>([
  "game-created",
  "game-ended",
  "mulligan-decided",
  "card-played",
  "stage-played",
  "event-activated",
  "ability-activated",
  "ability-triggered",
  "attack-declared",
  "attack-blocked",
  "counter-used",
  "turn-ended",
]);

export function renderHistoryHeader(model: HistoryModel, id?: string): string {
  return `<h2${id ? ` id="${id}"` : ""}>Match history</h2>${
    hasNormalizedPayloads(model.records)
      ? `<p class="trace-payload-warning">This older trace contains normalized payloads. New exports retain the exact provider bodies.</p>`
      : ""
  }`;
}

function groupHistory(steps: readonly HistoryStep[]): readonly HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  let events: PublicEvent[] = [];
  let band: HistoryBand = { kind: "setup" };
  let turn = 1;
  let open: { actionCount: number; band: HistoryBand } | null = null;
  let cut = false;
  let battle = false;

  const flush = () => {
    if (!open || events.length === 0) return;
    const lead =
      events.find((event) => CAUSE_STEPS.has(event.type)) ?? events[0]!;
    entries.push({
      band: open.band,
      actionCount: open.actionCount,
      ordinal: entries.length + 1,
      lead,
      rest: events.filter((event) => event !== lead),
      actor: entryActor(lead, open.band),
    });
    events = [];
  };

  for (const step of steps) {
    const event = step.event;
    if (
      !open ||
      cut ||
      (open.actionCount !== step.actionCount && !battle) ||
      event.type === "game-ended"
    ) {
      flush();
      open = { actionCount: step.actionCount, band };
      cut = false;
      battle = false;
    }
    events.push(event);
    if (event.type === "attack-declared") battle = true;
    if (event.type === "battle-resolved") battle = false;
    if (event.type === "setup-complete") {
      band = { kind: "turn", number: turn, player: event.activePlayer };
      cut = true;
    }
    if (event.type === "turn-ended") {
      turn += 1;
      band = { kind: "turn", number: turn, player: event.nextPlayerId };
      cut = true;
    }
  }
  flush();
  return entries;
}

function entryActor(lead: PublicEvent, band: HistoryBand): PlayerId | null {
  if (ACTOR_STEPS.has(lead.type) && "playerId" in lead) return lead.playerId;
  return band.kind === "turn" ? band.player : null;
}

export function renderHistoryList(model: HistoryModel): string {
  const { steps, viewer, names, rewindVerb = "Reset" } = model;
  const attached = new Map<number, LlmDebugRecord[]>();
  const unattached: LlmDebugRecord[] = [];
  for (const record of model.records) {
    if (record.actionCount === undefined) {
      unattached.push(record);
      continue;
    }
    const bucket = attached.get(record.actionCount);
    if (bucket) bucket.push(record);
    else attached.set(record.actionCount, [record]);
  }

  const calls = new Map<number, string>();
  for (const [actionCount, records] of attached) {
    calls.set(actionCount, renderLlmCallsBlock(records));
  }

  const lastStepAction = steps.reduce(
    (highest, step) => Math.max(highest, step.actionCount),
    0,
  );
  const rows: string[] = [];
  const ordered = groupHistory(steps);
  const entries = [...ordered].reverse();
  const lastOfAction = new Map<number, number>();
  ordered.forEach((entry, index) => lastOfAction.set(entry.actionCount, index));
  for (const actionCount of [...calls.keys()]
    .filter((actionCount) => actionCount > lastStepAction)
    .sort((left, right) => right - left)) {
    rows.push(calls.get(actionCount)!);
  }

  let section: string[] = [];
  let band: HistoryBand | null = null;
  const closeSection = () => {
    if (band === null) return;
    rows.push(
      `<section class="history-band ${seatClass(bandSeat(band), viewer)}">${renderBandHead(band, viewer)}${section.join("")}</section>`,
    );
    section = [];
  };
  entries.forEach((entry, index) => {
    if (band === null || !sameBand(band, entry.band)) {
      closeSection();
      band = entry.band;
    }
    const discards = ordered.length - 1 - lastOfAction.get(entry.actionCount)!;
    const leadsAction = entries[index + 1]?.actionCount !== entry.actionCount;
    section.push(
      renderHistoryEntry(
        entry,
        viewer,
        names,
        leadsAction && discards > 0 ? discards : null,
        rewindVerb,
      ),
    );
    if (entries[index + 1]?.actionCount !== entry.actionCount) {
      const block = calls.get(entry.actionCount);
      if (block) section.push(block);
    }
  });
  closeSection();

  if (unattached.length > 0) {
    rows.push(
      `<p class="history-calls-note">Model calls this trace could not tie to a step.</p>${renderLlmCallsBlock(unattached)}`,
    );
  }
  return `<div class="history-list">${rows.join("") || `<p class="muted">No events yet.</p>`}</div>`;
}

function sameBand(left: HistoryBand, right: HistoryBand): boolean {
  if (left.kind !== right.kind) return false;
  return (
    left.kind === "setup" ||
    (right.kind === "turn" &&
      left.number === right.number &&
      left.player === right.player)
  );
}

function bandSeat(band: HistoryBand): PlayerId | null {
  return band.kind === "turn" ? band.player : null;
}

function seatClass(player: PlayerId | null, viewer: PlayerId): string {
  if (player === null) return "neutral";
  return player === viewer ? "mine" : "theirs";
}

function renderBandHead(band: HistoryBand, viewer: PlayerId): string {
  if (band.kind === "setup")
    return `<h3 class="history-band-head"><b>Setup</b></h3>`;
  return `<h3 class="history-band-head"><b>Turn ${band.number}</b><span>${escapeHtml(seat(band.player, viewer))}</span></h3>`;
}

function renderHistoryEntry(
  entry: HistoryEntry,
  viewer: PlayerId,
  names: CardInstanceNames | undefined,
  discards: number | null,
  verb: string,
): string {
  const text = eventText(entry.lead, viewer, names);
  const detail =
    entry.rest.length === 0
      ? ""
      : `<details class="history-steps"><summary>${entry.rest.length} more step${entry.rest.length === 1 ? "" : "s"}</summary><ol>${entry.rest
          .map(
            (event) =>
              `<li>${escapeHtml(eventText(event, viewer, names))}</li>`,
          )
          .join("")}</ol></details>`;
  const reset =
    discards === null
      ? ""
      : `<button class="history-reset" type="button" data-history-action="${entry.actionCount}" data-history-discards="${discards}" data-history-label="${escapeHtml(text)}" title="${escapeHtml(verb)} the match to just after this" aria-label="${escapeHtml(verb)} the match to just after: ${escapeHtml(text)}">${icon("rotate-ccw", "")}<b>${escapeHtml(verb)}</b></button>`;
  return `<article class="history-group ${seatClass(entry.actor, viewer)}" data-history-group="${entry.actionCount}"><div class="history-entry"><span class="history-ordinal">${entry.ordinal}</span><p>${escapeHtml(text)}</p>${reset}</div>${detail}</article>`;
}

function renderLlmCallsBlock(records: readonly LlmDebugRecord[]): string {
  const failed = records.some((record) => record.error);
  const summaries = [...records]
    .reverse()
    .map((record) => renderCallSummary(callSummary(record)))
    .join("");
  if (!summaries) return "";
  return `<div class="history-calls${failed ? " failed" : ""}">${summaries}</div>`;
}

function renderCallSummary(summary: LlmCallSummary): string {
  const reasons = [
    ...(summary.plan
      ? [
          `<p class="history-call-plan-label"><b>Turn plan</b></p><ol class="history-call-plan">${summary.plan
            .map((step) => `<li>${escapeHtml(step)}</li>`)
            .join("")}</ol>`,
        ]
      : []),
    ...(summary.reasoning
      ? [
          `<p class="history-call-rationale">${escapeHtml(summary.reasoning)}</p>`,
        ]
      : []),
    ...(summary.reasoningSummary
      ? [
          `<p class="history-call-reasoning">${summary.reasoning ? "<b>Provider summary</b> " : ""}${escapeHtml(summary.reasoningSummary)}</p>`,
        ]
      : []),
  ].join("");
  const label = summary.error
    ? `<b class="failed">Model call failed</b> ${escapeHtml(summary.error)}`
    : summary.actionId
      ? `<code>${escapeHtml(summary.actionId)}</code>`
      : "";
  return `<article class="history-call"><header>${label}<span>Turn ${summary.turn} · ${summary.player.toUpperCase()}</span></header>${
    reasons
      ? `<details class="history-call-reasons"><summary>${summary.plan ? "LLM plan and reasoning" : "LLM reasoning"}</summary>${reasons}</details>`
      : ""
  }</article>`;
}
