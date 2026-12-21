import {
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  type BoardCard,
  type CardInstance,
  type GameState,
  forgetOncePerTurnUses,
} from "../model.js";

import {
  effectPlayBarred,
  effectsNegated,
  trashPlayGrantsRush,
} from "../static-abilities.js";
import type {
  CardZone,
  MechanicContext,
  MechanicEffect,
  MechanicExecution,
  MechanicPendingChoice,
  MechanicProgram,
  MechanicResult,
  MechanicSignal,
  PlayerRef,
  ZonePosition,
} from "../mechanic-dsl.js";

export interface ExecStepContext {
  state: GameState;
  execution: MechanicExecution;
  events: PublicEvent[];
  signals: MechanicSignal[];
  db: CardDatabase;
  executeProgram: (
    state: GameState,
    context: MechanicContext,
    program: MechanicProgram,
    db: CardDatabase,
  ) => MechanicResult;
}

export type EffectStepHandler<K extends MechanicEffect["kind"]> = (
  effect: Extract<MechanicEffect, { kind: K }>,
  ctx: ExecStepContext,
) => MechanicPendingChoice | null;

export const SOURCE_BINDING = "source";
export const END_OF_TURN_OWED_BINDING = "end-of-turn-owed";
export const koProtectorsKey = (instanceId: string): string =>
  `knock-out-protectors:${instanceId}`;

export function getEventMainProgram(cardNumber: string) {
  return eventMainRegistry.get(cardNumber);
}

export function getTriggerProgram(cardNumber: string) {
  return triggerProgramRegistry.get(cardNumber);
}

export const opponentOf = (playerId: PlayerId): PlayerId =>
  playerId === "p1" ? "p2" : "p1";

export function resolvePlayer(
  context: MechanicContext,
  ref: PlayerRef,
): PlayerId {
  return ref === "self"
    ? context.sourcePlayerId
    : opponentOf(context.sourcePlayerId);
}

export function zoneCards(
  state: GameState,
  playerId: PlayerId,
  zone: CardZone,
): CardInstance[] {
  if (zone === "stage") {
    const stage = state.players[playerId].stage;
    return stage ? [stage] : [];
  }
  return state.players[playerId][zone];
}

// Uses card indices rather than instance IDs so hidden card IDs never leak to options.
const ORDER_OPTION_PREFIX = "order:";

export function formatOrderOption(order: readonly number[]): string {
  return `${ORDER_OPTION_PREFIX}${order.join(",")}`;
}

// Bandai ST21-015 Q&A 2: 'opponent's next turn' resolved off-turn means that current turn, so off-turn grants expire 1 turn sooner.
export function ownTurnExpiry(
  state: GameState,
  execution: MechanicExecution,
  afterTurns: number,
): number {
  if (afterTurns === 0) return state.turn;
  const offTurn = state.turnPlayerId !== execution.context.sourcePlayerId;
  return state.turn + afterTurns - (offTurn ? 1 : 0);
}

// Bandai OP15-066 Q&A 1: 'top or bottom' placement never splits cards, so atPrimary is only 0 or order.length (in one option id).
export function formatSplitOrderOption(
  order: readonly number[],
  atPrimary: number,
): string {
  return `${formatOrderOption(order)}|${atPrimary}`;
}

export function parseOrderSplit(
  optionId: string,
  count: number,
): number | undefined {
  const separator = optionId.lastIndexOf("|");
  if (separator === -1) return undefined;
  const payload = optionId.slice(separator + 1);
  if (!/^\d+$/.test(payload)) return undefined;
  const atPrimary = Number(payload);
  return atPrimary <= count ? atPrimary : undefined;
}

export function parseOrderOption(
  optionId: string,
  count: number,
): number[] | undefined {
  if (!optionId.startsWith(ORDER_OPTION_PREFIX)) return undefined;
  const separator = optionId.lastIndexOf("|");
  const body = separator === -1 ? optionId : optionId.slice(0, separator);
  const parts = body.slice(ORDER_OPTION_PREFIX.length).split(",");
  if (parts.length !== count) return undefined;
  // Guard against Number('') === 0 and Number(' 1') === 1 coercing malformed option strings into valid permutations.
  if (!parts.every((part) => /^\d+$/.test(part))) return undefined;
  const order = parts.map((part) => Number(part));
  if (order.some((index) => index >= count)) return undefined;
  if (new Set(order).size !== count) return undefined;
  return order;
}

// Uses index rather than instance ID so the hidden card ID does not leak to the picker.
const FACE_DOWN_OPTION_PREFIX = "face-down:";

export function faceDownOption(index: number): string {
  return `${FACE_DOWN_OPTION_PREFIX}${index}`;
}

export function parseFaceDownOption(
  optionId: string,
  count: number,
): number | undefined {
  if (!optionId.startsWith(FACE_DOWN_OPTION_PREFIX)) return undefined;
  const payload = optionId.slice(FACE_DOWN_OPTION_PREFIX.length);
  if (!/^\d+$/.test(payload)) return undefined;
  const index = Number(payload);
  return index < count ? index : undefined;
}

export function findInstanceCardNumber(
  state: GameState,
  instanceId: string,
): string | undefined {
  const zones: readonly CardZone[] = [
    "deck",
    "hand",
    "life",
    "board",
    "trash",
    "stage",
  ];
  for (const playerId of ["p1", "p2"] as const) {
    for (const zone of zones) {
      const found = zoneCards(state, playerId, zone).find(
        (card) => card.instanceId === instanceId,
      );
      if (found) return found.cardNumber;
    }
  }
  return undefined;
}

let eventMainRegistry: ReadonlyMap<
  string,
  {
    cost: number;
    donMinus?: number;
    restDon?: number;
    program: MechanicProgram;
  }
> = new Map();

let triggerProgramRegistry: ReadonlyMap<string, MechanicProgram> = new Map();

export function registerTriggerPrograms(
  registry: ReadonlyMap<string, MechanicProgram>,
): void {
  triggerProgramRegistry = registry;
}

export function registerEventMainPrograms(
  registry: ReadonlyMap<
    string,
    {
      cost: number;
      donMinus?: number;
      restDon?: number;
      program: MechanicProgram;
    }
  >,
): void {
  eventMainRegistry = registry;
}

export const REMOVABLE_ZONES = [
  "deck",
  "hand",
  "life",
  "board",
  "trash",
  "stage",
] as const;

export function findCardZone(
  state: GameState,
  instanceId: string,
): { playerId: PlayerId; zone: CardZone } | undefined {
  for (const playerId of ["p1", "p2"] as const) {
    for (const zone of REMOVABLE_ZONES) {
      if (
        zoneCards(state, playerId, zone).some(
          (card) => card.instanceId === instanceId,
        )
      ) {
        return { playerId, zone };
      }
    }
  }
  return undefined;
}

export function moveSource(
  state: GameState,
  execution: MechanicExecution,
  sourceBinding: string | undefined,
): { cardNumber: string; playerId: PlayerId } {
  const instanceId =
    sourceBinding === undefined
      ? undefined
      : execution.bindings[sourceBinding]?.[0];
  if (instanceId !== undefined) {
    const leaderOf = (["p1", "p2"] as const).find(
      (playerId) => instanceId === `${playerId}-leader`,
    );
    if (leaderOf) {
      return {
        cardNumber: state.players[leaderOf].leaderCardNumber,
        playerId: leaderOf,
      };
    }
    const found = findCardZone(state, instanceId);
    const card =
      found &&
      zoneCards(state, found.playerId, found.zone).find(
        (candidate) => candidate.instanceId === instanceId,
      );
    if (found && card) {
      return { cardNumber: card.cardNumber, playerId: found.playerId };
    }
  }
  return {
    cardNumber: execution.context.source.cardNumber,
    playerId: execution.context.sourcePlayerId,
  };
}

export function playsBinding(effect: MechanicEffect, bind: string): boolean {
  if (effect.kind === "play") return effect.binding === bind;
  if (effect.kind === "sequence") {
    return effect.effects.some((step) => playsBinding(step, bind));
  }
  return false;
}

export function effectPlayableCandidates<T extends CardInstance>(
  state: GameState,
  candidates: T[],
  effect: MechanicEffect,
  bind: string,
  db: CardDatabase,
): T[] {
  if (!playsBinding(effect, bind)) return candidates;
  return candidates.filter(
    (card) => !effectPlayBarredFromHand(state, card.instanceId, db),
  );
}

export function choiceCandidates<T extends { instanceId: string }>(
  state: GameState,
  effect: { already?: "negated" },
  candidates: T[],
): T[] {
  if (effect.already !== "negated") return candidates;
  return candidates.filter((card) => !effectsNegated(state, card.instanceId));
}

export function effectPlayBarredFromHand(
  state: GameState,
  instanceId: string,
  db: CardDatabase,
): boolean {
  const located = findCardZone(state, instanceId);
  if (located?.zone !== "hand") return false;
  const card = state.players[located.playerId].hand.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  return (
    card !== undefined &&
    effectPlayBarred(state, located.playerId, card.cardNumber, db)
  );
}

export function removeCard(
  state: GameState,
  instanceId: string,
): { card: CardInstance; playerId: PlayerId; zone: CardZone } {
  for (const playerId of ["p1", "p2"] as const) {
    for (const zone of REMOVABLE_ZONES) {
      if (zone === "stage") {
        const stage = state.players[playerId].stage;
        if (!stage || stage.instanceId !== instanceId) continue;
        state.players[playerId].stage = null;
        return { card: stage, playerId, zone };
      }
      const cards = zoneCards(state, playerId, zone);
      const index = cards.findIndex((card) => card.instanceId === instanceId);
      if (index < 0) continue;
      const [card] = cards.splice(index, 1);
      if (!card) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      if (zone === "board") {
        state.players[playerId].restedDon.push(
          ...((card as BoardCard).attachedDon ?? []),
        );
      }
      return { card, playerId, zone };
    }
  }
  throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
}

export function insertCard(
  state: GameState,
  playerId: PlayerId,
  zone: CardZone,
  card: CardInstance,
  position: ZonePosition,
): void {
  const cards = zoneCards(state, playerId, zone);
  if (position === "top") cards.unshift(card);
  else cards.push(card);
}

export function orderedZonePositionOf(
  state: GameState,
  instanceId: string,
): "top" | "bottom" | undefined {
  for (const playerId of ["p1", "p2"] as const) {
    for (const zone of ["deck", "life"] as const) {
      const cards = zoneCards(state, playerId, zone);
      const index = cards.findIndex((card) => card.instanceId === instanceId);
      if (index >= 0) return index === 0 ? "top" : "bottom";
    }
  }
  return undefined;
}

export function movePosition(
  from: CardZone,
  to: CardZone,
  toPosition: ZonePosition | undefined,
  originPosition: "top" | "bottom" | undefined,
): { position?: "top" | "bottom" } {
  if (to === "life" || to === "deck") {
    // insertCard treats any position other than "top" (including "edge") as "bottom", so the reported step position matches.
    return { position: toPosition === "top" ? "top" : "bottom" };
  }
  if ((from === "life" || from === "deck") && originPosition) {
    return { position: originPosition };
  }
  return {};
}

export function visibilityOf(
  card: CardInstance,
  from: CardZone,
  zone: CardZone,
  destinationPlayerId: PlayerId,
  faceUp: boolean | undefined,
): {
  cardInstanceId: string | null;
  cardNumber: string | null;
  identityVisibleTo?: PlayerId;
} {
  const { instanceId: cardInstanceId, cardNumber } = card;
  // Only redact cards entering hidden zones if they came from hidden zones; cards moved from public zones stay public knowledge.
  const wasHidden = from === "deck" || from === "hand" || from === "life";
  if (wasHidden && (zone === "deck" || (zone === "life" && faceUp !== true))) {
    return { cardInstanceId: null, cardNumber: null };
  }
  if (zone === "hand") {
    return {
      cardInstanceId,
      cardNumber,
      identityVisibleTo: destinationPlayerId,
    };
  }
  return { cardInstanceId, cardNumber };
}

export function flatten(effect: MechanicEffect, queue: MechanicEffect[]): void {
  if (effect.kind === "sequence") queue.unshift(...effect.effects);
  else queue.unshift(effect);
}

export function playSource(
  context: MechanicContext,
  db: CardDatabase,
): { bySourceCategory?: string } {
  // Bandai OP12-081 ruling 1: a play via [Trigger] is not a play by a Character effect even when printed on a Character.
  if (context.viaTrigger) return {};
  const category = db.get(context.source.cardNumber)?.category;
  return category === undefined ? {} : { bySourceCategory: category };
}

export function playOntoBoard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  rested: boolean,
  context: MechanicContext,
  db: CardDatabase = defaultCardDatabase,
): { events: PublicEvent[]; signals: MechanicSignal[] } {
  const player = state.players[playerId];
  const located = findCardZone(state, instanceId);
  if (!located && instanceId === context.source.instanceId) {
    forgetOncePerTurnUses(state, context.source.instanceId);
    player.board.push({
      instanceId: context.source.instanceId,
      cardNumber: context.source.cardNumber,
      rested,
      playedTurn: state.turn,
      attachedDon: [],
      powerModifiers: [],
    });
    return {
      events: [
        {
          type: "card-played",
          playerId,
          cardInstanceId: context.source.instanceId,
          cardNumber: context.source.cardNumber,
        },
      ],
      signals: [
        {
          kind: "card-played",
          card: context.source,
          playerId,
          ...playSource(context, db),
        },
      ],
    };
  }
  const { card, playerId: ownerId, zone: from } = removeCard(state, instanceId);
  if (ownerId !== playerId)
    throw new Error(`INVALID_PLAY_OWNER: ${instanceId}`);
  forgetOncePerTurnUses(state, card.instanceId);
  player.board.push({
    instanceId: card.instanceId,
    cardNumber: card.cardNumber,
    rested,
    playedTurn: state.turn,
    attachedDon: [],
    powerModifiers: [],
    ...(from === "trash" &&
    trashPlayGrantsRush(state, playerId, card.cardNumber, db)
      ? { rushUntilTurn: state.turn }
      : {}),
  });
  const movedCard = {
    instanceId: card.instanceId,
    cardNumber: card.cardNumber,
  };
  return {
    events: [
      ...(from === "hand"
        ? []
        : [
            {
              type: "card-moved" as const,
              playerId,
              cardInstanceId: card.instanceId,
              cardNumber: card.cardNumber,
              from,
              to: "board" as const,
              sourceCardNumber: context.source.cardNumber,
            },
          ]),
      {
        type: "card-played",
        playerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
      },
    ],
    signals: [
      { kind: "card-moved", card: movedCard, ownerId, from, to: "board" },
      {
        kind: "card-played",
        card: movedCard,
        playerId,
        ...playSource(context, db),
      },
    ],
  };
}
