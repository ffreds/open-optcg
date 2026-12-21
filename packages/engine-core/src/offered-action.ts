import type { KnownCardRef, LegalAction } from "@one-piece-sim/protocol";

export interface OrderDestinations {
  primary: string;
  alternate?: string;
  atPrimary?: number;
}

export function orderSummary(
  names: readonly string[],
  destinations?: OrderDestinations,
): string {
  const listed = names.join(", ");
  const inOrder = names.length > 1 ? ", in that order" : "";
  if (!destinations) {
    return `Place ${listed} at the bottom of your deck${inOrder}`;
  }
  const { primary, alternate } = destinations;
  const atPrimary = destinations.atPrimary ?? names.length;
  if (alternate === undefined || atPrimary >= names.length) {
    return `Place ${listed} at ${primary}${inOrder}`;
  }
  return `Place ${listed} at ${alternate}${inOrder}`;
}

function splitOrderId(
  actionId: string,
): { head: string; indices: string[]; split?: string } | undefined {
  const cut = actionId.lastIndexOf(":");
  if (cut < 0) return undefined;
  const tail = actionId.slice(cut + 1);
  const bar = tail.indexOf("|");
  return {
    head: actionId.slice(0, cut),
    indices: (bar < 0 ? tail : tail.slice(0, bar)).split(","),
    ...(bar < 0 ? {} : { split: tail.slice(bar + 1) }),
  };
}

// Bandai OP15-066 Q&A: 'top or bottom' never splits cards across both ends, so only 0 (all alternate) or count (all primary) is legal.
function acceptedSplit(
  offered: string | undefined,
  requested: string | undefined,
  count: number,
): { ok: boolean; atPrimary?: number } {
  if (offered === undefined) return { ok: requested === undefined };
  if (requested === undefined || !/^\d+$/.test(requested)) return { ok: false };
  const atPrimary = Number(requested);
  return atPrimary === 0 || atPrimary === count
    ? { ok: true, atPrimary }
    : { ok: false };
}

function samePermutation(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((index, position) => index === sortedB[position]);
}

function restamp(
  offer: LegalAction & { type: "resolve-effect" },
  cards: readonly KnownCardRef[],
  indices: readonly string[],
  destination: string | undefined,
  split?: { alternate: string; atPrimary: number },
): LegalAction {
  const payload = `${indices.join(",")}${split ? `|${split.atPrimary}` : ""}`;
  const idHead = (id: string) => id.slice(0, id.lastIndexOf(":") + 1);
  return {
    ...offer,
    actionId: `${idHead(offer.actionId)}${payload}`,
    optionId: `${idHead(offer.optionId)}${payload}`,
    option: {
      kind: "order",
      cards: [...cards],
      ...(destination === undefined ? {} : { destination }),
      ...(split ? { alternate: split.alternate } : {}),
    },
    summary: orderSummary(
      cards.map((card) => card.name),
      split && destination !== undefined
        ? { primary: destination, ...split }
        : destination === undefined
          ? undefined
          : { primary: destination },
    ),
  };
}

function orderDestination(action: LegalAction): string | undefined {
  if (action.type !== "resolve-effect") return undefined;
  return action.option.kind === "order" ? action.option.destination : undefined;
}

function orderAlternate(action: LegalAction): string | undefined {
  if (action.type !== "resolve-effect") return undefined;
  return action.option.kind === "order" ? action.option.alternate : undefined;
}

function orderedCards(
  action: LegalAction,
): readonly KnownCardRef[] | undefined {
  if (action.type !== "resolve-effect") return undefined;
  return action.option.kind === "order" ? action.option.cards : undefined;
}

export function reorderAction(
  action: LegalAction,
  order: readonly number[],
  atPrimary?: number,
): LegalAction {
  const cards = orderedCards(action);
  if (!cards) throw new Error(`NOT_AN_ORDERING_ACTION: ${action.actionId}`);
  const indices = order.map((index) => String(index));
  const offered = cards.map((_, index) => String(index));
  if (!samePermutation(offered, indices)) {
    throw new Error(`INVALID_ORDER: ${indices.join(",")}`);
  }
  const alternate = orderAlternate(action);
  const offeredSplit = splitOrderId(action.actionId)?.split;
  if (alternate === undefined || offeredSplit === undefined) {
    if (atPrimary !== undefined) {
      throw new Error(`NOT_A_SPLIT_ORDER: ${action.actionId}`);
    }
    return restamp(
      action as LegalAction & { type: "resolve-effect" },
      order.map((index) => cards[index]!),
      indices,
      orderDestination(action),
    );
  }
  const split = atPrimary ?? Number(offeredSplit);
  if (split !== 0 && split !== cards.length) {
    throw new Error(`INVALID_SPLIT: ${split}`);
  }
  return restamp(
    action as LegalAction & { type: "resolve-effect" },
    order.map((index) => cards[index]!),
    indices,
    orderDestination(action),
    { alternate, atPrimary: split },
  );
}

export function findOfferedAction(
  legalActions: readonly LegalAction[],
  actionId: string,
): LegalAction | undefined {
  const exact = legalActions.find((action) => action.actionId === actionId);
  if (exact) return exact;
  const requested = splitOrderId(actionId);
  if (!requested) return undefined;
  for (const candidate of legalActions) {
    const cards = orderedCards(candidate);
    if (!cards) continue;
    const offered = splitOrderId(candidate.actionId);
    if (!offered || offered.head !== requested.head) continue;
    if (!samePermutation(offered.indices, requested.indices)) continue;
    // Split offers accept any split point just like permutations; the engine only enumerates the two all-to-one-end splits.
    const split = acceptedSplit(offered.split, requested.split, cards.length);
    if (!split.ok) continue;
    const alternate = orderAlternate(candidate);
    return restamp(
      candidate as LegalAction & { type: "resolve-effect" },
      requested.indices.map((index) => cards[Number(index)]!),
      requested.indices,
      orderDestination(candidate),
      split.atPrimary !== undefined && alternate !== undefined
        ? { alternate, atPrimary: split.atPrimary }
        : undefined,
    );
  }
  return undefined;
}
