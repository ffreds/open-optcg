import { hasCardType } from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import type { GameState } from "./model.js";

const leaderInstanceId = (playerId: PlayerId): string => `${playerId}-leader`;

export const DON_POOL_ACTIVE = "active";
export const DON_POOL_RESTED = "rested";

// Read-only lookup used on the legal-action path; must not mutate state by initializing attachedDon.
function donPool(
  state: GameState,
  playerId: PlayerId,
  pool: string,
): string[] | undefined {
  const player = state.players[playerId];
  if (pool === DON_POOL_ACTIVE) return player.activeDon;
  if (pool === DON_POOL_RESTED) return player.restedDon;
  if (pool === leaderInstanceId(playerId)) return player.leaderAttachedDon;
  return player.board.find((entry) => entry.instanceId === pool)?.attachedDon;
}

function writableDonPool(
  state: GameState,
  playerId: PlayerId,
  pool: string,
): string[] | undefined {
  const card = state.players[playerId].board.find(
    (entry) => entry.instanceId === pool,
  );
  if (card) return (card.attachedDon ??= []);
  return donPool(state, playerId, pool);
}

export function fieldDonCount(state: GameState, playerId: PlayerId): number {
  const player = state.players[playerId];
  return (
    player.activeDon.length +
    player.restedDon.length +
    player.leaderAttachedDon.length +
    player.board.reduce(
      (total, card) => total + (card.attachedDon?.length ?? 0),
      0,
    )
  );
}

export function addDonFromDeck(
  state: GameState,
  playerId: PlayerId,
  count: number,
  posture: "active" | "rested",
): number {
  const player = state.players[playerId];
  const moved = player.donDeck.splice(0, count);
  player[posture === "active" ? "activeDon" : "restedDon"].push(...moved);
  return moved.length;
}

const ON_DON_RETURNED_REACTIONS: readonly {
  cardNumber: string;
  turn: "own" | "opponent";
  when?: (state: GameState, playerId: PlayerId) => boolean;
  apply: (state: GameState, playerId: PlayerId, events: PublicEvent[]) => void;
}[] = [
  {
    cardNumber: "OP17-062",
    turn: "own",
    apply: (state, playerId, events) => {
      const added = addDonFromDeck(state, playerId, 1, "active");
      if (added > 0) {
        events.push({
          type: "don-added",
          playerId,
          count: added,
          rested: false,
          sourceCardNumber: "OP17-062",
        });
      }
      const player = state.players[playerId];
      const activated = player.restedDon.splice(0, 1);
      player.activeDon.push(...activated);
      if (activated.length > 0) {
        events.push({
          type: "don-activated",
          playerId,
          count: activated.length,
          sourceCardNumber: "OP17-062",
        });
      }
    },
  },
  {
    cardNumber: "OP14-068",
    turn: "opponent",
    when: (state, playerId) =>
      hasCardType(
        state.players[playerId].leaderCardNumber,
        "Donquixote Pirates",
      ),
    apply: (state, playerId, events) => {
      const added = addDonFromDeck(state, playerId, 1, "rested");
      if (added > 0) {
        events.push({
          type: "don-added",
          playerId,
          count: added,
          rested: true,
          sourceCardNumber: "OP14-068",
        });
      }
    },
  },
];

export function donReturnedReactionCards(): readonly string[] {
  return ON_DON_RETURNED_REACTIONS.map((reaction) => reaction.cardNumber);
}

export function returnDonToDeck(
  state: GameState,
  playerId: PlayerId,
  count: number,
  source: { cardNumber: string; instanceId: string },
  events: PublicEvent[],
  from?: "active",
): number {
  const player = state.players[playerId];
  const returned: string[] = [];
  const origins: string[] = [];
  const take = (zone: string[], pool: string) => {
    const moved = zone.splice(
      0,
      Math.min(count - returned.length, zone.length),
    );
    returned.push(...moved);
    origins.push(...moved.map(() => pool));
  };
  if (from === "active") {
    take(player.activeDon, DON_POOL_ACTIVE);
  } else {
    take(player.restedDon, DON_POOL_RESTED);
    take(player.activeDon, DON_POOL_ACTIVE);
    take(player.leaderAttachedDon, leaderInstanceId(playerId));
    for (const card of player.board) {
      if (returned.length >= count) break;
      take(card.attachedDon ?? [], card.instanceId);
    }
  }
  player.donDeck.push(...returned);
  if (returned.length > 0) {
    events.push({
      type: "don-returned",
      playerId,
      count: returned.length,
      sourceCardNumber: source.cardNumber,
    });
  }
  if (origins.length > 0 && from === undefined) {
    const existing =
      state.donReturn?.playerId === playerId ? state.donReturn : undefined;
    state.donReturn = {
      playerId,
      sourceCardNumber: source.cardNumber,
      sourceInstanceId: source.instanceId,
      origins: [...(existing?.origins ?? []), ...origins],
      onFieldAtPayment:
        existing?.onFieldAtPayment ?? fieldDonIds(state, playerId),
    };
  }

  const stoodIn = new Map(
    fieldDonIds(state, playerId).map((don) => [
      don,
      donPoolOf(state, playerId, don),
    ]),
  );
  if (returned.length > 0) {
    if (state.turnPlayerId === playerId) {
      // ST34-001 mandatory trigger spends its once-per-turn use even if Leader check fails or DON!! deck is empty (Bandai ST34-001 Q&A 1).
      const bigMomLeader = hasCardType(
        player.leaderCardNumber,
        "Big Mom Pirates",
      );
      for (const katakuri of player.board.filter(
        (card) => card.cardNumber === "ST34-001",
      )) {
        const key = `${state.turn}:${playerId}:${katakuri.instanceId}:don-return`;
        if (state.oncePerTurn.includes(key)) continue;
        state.oncePerTurn.push(key);
        if (!bigMomLeader) continue;
        const given = addDonFromDeck(state, playerId, 2, "rested");
        if (given > 0) {
          events.push({
            type: "don-added",
            playerId,
            count: given,
            rested: true,
            sourceCardNumber: katakuri.cardNumber,
          });
        }
      }
    }
    for (const reaction of ON_DON_RETURNED_REACTIONS) {
      const onOwnTurn = state.turnPlayerId === playerId;
      if (reaction.turn === "own" ? !onOwnTurn : onOwnTurn) continue;
      if (reaction.when && !reaction.when(state, playerId)) continue;
      for (const card of player.board.filter(
        (entry) => entry.cardNumber === reaction.cardNumber,
      )) {
        const key = `${state.turn}:${playerId}:${card.instanceId}:don-returned-reaction`;
        if (state.oncePerTurn.includes(key)) continue;
        state.oncePerTurn.push(key);
        reaction.apply(state, playerId, events);
      }
    }
  }
  // Exclude DON!! moved to a new pile by a return reaction from onFieldAtPayment so it cannot be claimed as the cost origin.
  if (state.donReturn?.playerId === playerId) {
    state.donReturn.onFieldAtPayment = state.donReturn.onFieldAtPayment.filter(
      (don) =>
        !stoodIn.has(don) ||
        stoodIn.get(don) === donPoolOf(state, playerId, don),
    );
  }
  return returned.length;
}

function donPoolOf(
  state: GameState,
  playerId: PlayerId,
  don: string,
): string | undefined {
  const player = state.players[playerId];
  if (player.activeDon.includes(don)) return DON_POOL_ACTIVE;
  if (player.restedDon.includes(don)) return DON_POOL_RESTED;
  if (player.leaderAttachedDon.includes(don)) {
    return leaderInstanceId(playerId);
  }
  return player.board.find((card) => card.attachedDon?.includes(don))
    ?.instanceId;
}

export function donReturnPools(
  state: GameState,
  playerId: PlayerId,
  unplacedOrigins: readonly string[],
  onFieldAtPayment?: readonly string[],
): string[] {
  const player = state.players[playerId];
  const candidates = [
    DON_POOL_RESTED,
    DON_POOL_ACTIVE,
    leaderInstanceId(playerId),
    ...player.board.map((card) => card.instanceId),
  ];
  return candidates.filter(
    (pool) =>
      donPoolSize(state, playerId, pool, onFieldAtPayment) > 0 ||
      unplacedOrigins.includes(pool),
  );
}

export function donReturnHasChoice(
  state: GameState,
  playerId: PlayerId,
  unplacedOrigins: readonly string[],
  onFieldAtPayment?: readonly string[],
): boolean {
  return donReturnPools(
    state,
    playerId,
    unplacedOrigins,
    onFieldAtPayment,
  ).some(
    (pool) =>
      donPoolSize(state, playerId, pool, onFieldAtPayment) > 0 &&
      unplacedOrigins.some((origin) => origin !== pool),
  );
}

export function donPoolSize(
  state: GameState,
  playerId: PlayerId,
  pool: string,
  onFieldAtPayment?: readonly string[],
): number {
  const held = donPool(state, playerId, pool) ?? [];
  if (!onFieldAtPayment) return held.length;
  return held.filter((don) => onFieldAtPayment.includes(don)).length;
}

// Bandai OP-14 Q&A (OP14-020 Q&A 2): "cards" includes active DON!!; selectors use this sentinel so check activeDonOwner first.
export const DON_CARD_NUMBER = "DON!!";

export function activeDonOwner(
  state: GameState,
  instanceId: string,
): PlayerId | undefined {
  return (["p1", "p2"] as const).find((playerId) =>
    state.players[playerId].activeDon.includes(instanceId),
  );
}

export function fieldDonIds(state: GameState, playerId: PlayerId): string[] {
  const player = state.players[playerId];
  return [
    ...player.activeDon,
    ...player.restedDon,
    ...player.leaderAttachedDon,
    ...player.board.flatMap((card) => card.attachedDon ?? []),
  ];
}

export function placeReturnedDon(
  state: GameState,
  playerId: PlayerId,
  origins: readonly string[],
  pool: string,
  onFieldAtPayment?: readonly string[],
): string[] {
  const remaining = [...origins];
  const matching = remaining.indexOf(pool);
  if (matching >= 0) {
    remaining.splice(matching, 1);
    return remaining;
  }
  const origin = remaining.shift();
  if (origin === undefined) throw new Error("NO_DON_RETURN_PENDING");
  const target = donPool(state, playerId, pool) ?? [];
  const index = target.findLastIndex(
    (don) => !onFieldAtPayment || onFieldAtPayment.includes(don),
  );
  const taken = index >= 0 ? target.splice(index, 1)[0] : undefined;
  if (taken === undefined) throw new Error(`EMPTY_DON_POOL: ${pool}`);
  const player = state.players[playerId];
  player.donDeck.push(taken);
  const givenBack = player.donDeck.shift();
  if (givenBack === undefined) throw new Error("EMPTY_DON_DECK");
  // A Character origin may have left the field as part of the same cost (e.g. OP06-060), resting its DON!! into restedDon.
  const source =
    writableDonPool(state, playerId, origin) ??
    state.players[playerId].restedDon;
  source.push(givenBack);
  return remaining;
}
