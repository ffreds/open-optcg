import {
  clauseParts,
  clauseTextOf,
  counterClauseParts,
  type ClauseMarker,
} from "@one-piece-sim/cards";
import { formatCompactStat } from "@one-piece-sim/engine-core";

export function defenseStopsAttack(
  attackPower: number,
  defensePower: number,
): boolean {
  return defensePower > attackPower;
}

type BattleCounterEvent = {
  type: string;
  playerId?: string;
  /** Nullable because a redacted `card-moved` step carries no identity. */
  cardNumber?: string | null;
  power?: number;
};

export function opponentCounterCardsForLatestBattle(
  events: readonly BattleCounterEvent[],
  viewer: string,
): { cardNumber: string; power?: number }[] {
  const counters: { cardNumber: string; power?: number }[] = [];
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    if (event.type === "attack-declared") break;
    if (
      (event.type === "counter-used" || event.type === "event-activated") &&
      event.playerId !== viewer &&
      typeof event.cardNumber === "string"
    ) {
      counters.unshift({
        cardNumber: event.cardNumber,
        ...(event.type === "counter-used" && typeof event.power === "number"
          ? { power: event.power }
          : {}),
      });
    }
  }
  return counters;
}

export function costOverlay(
  printedCost: number | undefined,
  currentCost: number | undefined,
): { cost: number; direction: "lowered" | "raised"; title: string } | null {
  if (printedCost === undefined || currentCost === undefined) return null;
  if (currentCost === printedCost) return null;
  const direction = currentCost < printedCost ? "lowered" : "raised";
  return {
    cost: currentCost,
    direction,
    title: `Cost ${direction} from ${printedCost} to ${currentCost} by an effect`,
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function picturedSummary(
  actionSummary: string,
  cardName: string,
  sourceName?: string,
): string {
  const summary = actionSummary.replace(/^Activate [^:]+: /, "");
  const restingTarget = sourceName
    ? new RegExp(
        `^(\\w+) ${escapeRegExp(sourceName)} and (?:the opponent's |your )?${escapeRegExp(cardName)}(?:\\s+\\[[^\\]]+\\])?(?:\\s+\\([^)]*\\))?$`,
      ).exec(summary)
    : null;
  if (restingTarget) return `${restingTarget[1]} ${cardName}`;
  const trimmed = summary
    .replace(
      sourceName ? new RegExp(`^Rest ${escapeRegExp(sourceName)} and `) : /^$/,
      "",
    )
    .replace(
      new RegExp(
        `\\s+(?:to|on|of|from)\\s+${escapeRegExp(cardName)}(?:\\s+\\[[^\\]]+\\])?(?:\\s+\\([^)]*\\))?$`,
      ),
      "",
    )
    .replace(
      new RegExp(
        `${escapeRegExp(cardName)}(?:\\s+\\[[^\\]]+\\])?(?:\\s+\\((?:Leader|Character|Stage)[^)]*\\))?`,
      ),
      cardName,
    );
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

type RevealEvent = {
  type: string;
  cardNumber?: string | null;
  sourceCardNumber?: string;
  visibleTo?: string;
};

export function lookedAtCards(
  events: readonly RevealEvent[],
  viewer: string,
): { sourceCardNumber: string; cardNumbers: string[] } | null {
  const looks: { sourceCardNumber: string; cardNumbers: string[] }[] = [];
  for (const event of events) {
    const { cardNumber, sourceCardNumber } = event;
    if (
      event.type !== "card-revealed" ||
      event.visibleTo !== viewer ||
      typeof cardNumber !== "string" ||
      typeof sourceCardNumber !== "string"
    )
      continue;
    const current = looks.at(-1);
    if (current?.sourceCardNumber === sourceCardNumber)
      current.cardNumbers.push(cardNumber);
    else looks.push({ sourceCardNumber, cardNumbers: [cardNumber] });
  }
  return looks.at(-1) ?? null;
}

const MARKER_TYPES = new Set(["ability-triggered", "ability-activated"]);

export function automaticSteps<Event extends { type: string }>(
  events: readonly Event[],
): readonly Event[] | null {
  const steps: Event[] = [];
  for (const [index, event] of events.entries()) {
    if (!MARKER_TYPES.has(event.type)) continue;
    const source = (event as { sourceCardNumber?: string }).sourceCardNumber;
    const caused: Event[] = [];
    for (const later of events.slice(index + 1)) {
      if ((later as { sourceCardNumber?: string }).sourceCardNumber !== source)
        break;
      caused.push(later);
    }
    if (caused.length === 0 && event.type === "ability-activated") continue;
    steps.push(...(caused.length > 0 ? caused : [event]));
  }
  return steps.length > 0 ? steps : null;
}

export function automaticNoticeTitle(
  events: readonly { type: string }[],
): string {
  return events.some((event) => event.type === "ability-triggered")
    ? "Fired on its own"
    : "Ability resolved";
}

// DON!! -N fires watchers before asking which pools paid; hold automatic notices until count and pool prompts clear.
export function donPaymentUnsettled(
  actions: readonly { type: string; option?: { kind: string } }[],
): boolean {
  return actions.some(
    (action) =>
      action.type === "resolve-effect" &&
      (action.option?.kind === "don-return" ||
        action.option?.kind === "don-return-count"),
  );
}

export function counterCardSummary(power: number, onto?: string): string {
  return `Counter +${formatCompactStat(power)}${onto ? ` onto ${onto}` : ""}`;
}

export function counterEventSummary(
  cardNumber: string,
  power: number | undefined,
): string {
  const parts = counterClauseParts(cardNumber);
  if (!parts) return "";
  const printed = parts.power;
  const counter =
    power === undefined
      ? printed
        ? `Counter up to +${formatCompactStat(printed)}`
        : "Counter"
      : power > 0
        ? `Counter +${formatCompactStat(power)}`
        : "No counter power";
  return [parts.cost, counter, parts.rest].filter(Boolean).join(" · ");
}

export function optionalEffectSummary(
  actionSummary: string,
  sourceCardNumber: string,
): string {
  const marker = `[${sourceCardNumber}]`;
  const at = actionSummary.indexOf(marker);
  if (at < 0) return actionSummary;
  if (actionSummary.startsWith("Don't apply ")) return "Don't apply";
  if (actionSummary.startsWith("Skip this step ")) return "Skip this step";
  if (actionSummary.startsWith("Continue ")) {
    const colon = actionSummary.indexOf(": ", at);
    const step = colon < 0 ? "" : actionSummary.slice(colon + 2).trim();
    return step ? `${step[0]!.toUpperCase()}${step.slice(1)}` : actionSummary;
  }
  if (!actionSummary.startsWith("Activate ")) return actionSummary;
  const parts =
    clauseParts(sourceCardNumber, "[On Your Opponent's Attack]") ??
    // OP17-064 King prints the short spelling of the same marker.
    clauseParts(sourceCardNumber, "[On Opponent's Attack]");
  if (parts) {
    const gain = parts.power
      ? `+${formatCompactStat(parts.power)} power`
      : undefined;
    const label = [parts.cost, gain, parts.rest].filter(Boolean).join(" · ");
    if (label) return label;
  }
  const rest = actionSummary
    .slice(at + marker.length)
    .replace(/^:\s*/, "")
    .trim();
  if (!rest) return actionSummary;
  return rest.startsWith("[") && rest.endsWith("]") ? `Apply ${rest}` : rest;
}

export function moveInOrder(
  order: readonly number[],
  position: number,
  delta: number,
): number[] {
  const target = position + delta;
  if (position < 0 || position >= order.length) return [...order];
  if (target < 0 || target >= order.length) return [...order];
  const moved = [...order];
  [moved[position], moved[target]] = [moved[target]!, moved[position]!];
  return moved;
}

// key is an engine pool name or card instance id; caller must order pools cheapest-first to match engine donReturnPools.
export interface DonReturnPool {
  key: string;
  available: number;
}

export function allocateDonReturn(
  pools: readonly DonReturnPool[],
  count: number,
  manual: Readonly<Record<string, number>>,
): Record<string, number> {
  const taken = clampToPools(pools, manual, count);
  let spoken = totalDonReturned(Object.fromEntries(taken));
  for (const pool of pools) {
    if (spoken >= count) break;
    const already = taken.get(pool.key) ?? 0;
    const room = Math.min(pool.available - already, count - spoken);
    if (room <= 0) continue;
    taken.set(pool.key, already + room);
    spoken += room;
  }
  return Object.fromEntries([...taken].filter(([, held]) => held > 0));
}

export function clampDonReturn(
  pools: readonly DonReturnPool[],
  manual: Readonly<Record<string, number>>,
  ceiling: number,
): Record<string, number> {
  return Object.fromEntries(
    [...clampToPools(pools, manual, ceiling)].filter(([, held]) => held > 0),
  );
}

export function totalDonReturned(
  allocation: Readonly<Record<string, number>>,
): number {
  return Object.values(allocation).reduce((sum, held) => sum + held, 0);
}

function clampToPools(
  pools: readonly DonReturnPool[],
  manual: Readonly<Record<string, number>>,
  ceiling: number,
): Map<string, number> {
  const taken = new Map<string, number>();
  let spoken = 0;
  for (const pool of pools) {
    const asked = manual[pool.key];
    if (asked === undefined) continue;
    const held = Math.max(0, Math.min(asked, pool.available));
    taken.set(pool.key, held);
    spoken += held;
  }
  for (
    let index = pools.length - 1;
    index >= 0 && spoken > ceiling;
    index -= 1
  ) {
    const key = pools[index]!.key;
    const held = taken.get(key);
    if (held === undefined) continue;
    const trimmed = Math.max(0, held - (spoken - ceiling));
    spoken -= held - trimmed;
    taken.set(key, trimmed);
  }
  return taken;
}

// Consumed as a queue: the engine stops prompting per-DON!! once only one pool can supply the rest.
export function donReturnPlan(
  pools: readonly DonReturnPool[],
  allocation: Readonly<Record<string, number>>,
): string[] {
  return pools.flatMap((pool) =>
    Array.from({ length: allocation[pool.key] ?? 0 }, () => pool.key),
  );
}

export function resolvingClauseMarker(
  clauses: readonly string[],
  timing: "attacking" | "defending" | null,
): string | undefined {
  if (clauses.length === 0) return undefined;
  if (clauses.length === 1) return clauses[0];
  // OP17-064 King prints the short spelling "[On Opponent's Attack]".
  const timed =
    timing === "attacking"
      ? ["[When Attacking]"]
      : timing === "defending"
        ? ["[On Your Opponent's Attack]", "[On Opponent's Attack]"]
        : [];
  return timed.find((marker) => clauses.includes(marker));
}

// clauseTextOf stops at the next marker, returning empty for the first half of [A]/[B]; step past siblings first.
export function clauseQuote(
  effect: string,
  marker: string,
): string | undefined {
  const start = effect.indexOf(marker);
  if (start === -1) return undefined;
  let owner = marker;
  let cursor = start + marker.length;
  for (;;) {
    const joined = /^\s*\/\s*(\[[^\]]+\])/.exec(effect.slice(cursor));
    if (!joined) break;
    owner = joined[1]!;
    cursor += joined[0].length;
  }
  return clauseTextOf(effect, owner as ClauseMarker) || undefined;
}

export function destinationVerb(destination: {
  zone: string;
  player: "self" | "opponent" | "owner";
}): string | undefined {
  if (destination.zone === "trash") return "Trash";
  if (destination.zone === "hand")
    return destination.player === "self" ? "Add to hand" : "Return to hand";
  if (destination.zone === "life") return "Add to Life";
  return undefined;
}
