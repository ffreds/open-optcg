import {
  cards as defaultCardDatabase,
  hasCardType,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  dispatchMechanicInvocations,
  getMechanicSignalInvocations,
  orderSimultaneous,
  getOnEndOfYourTurnMechanicProgram,
  getOnStartOfYourTurnMechanicProgram,
  getOnKoMechanicProgram,
  getTriggerMechanicProgram,
} from "./card-mechanics.js";

import {
  executeMechanicProgram,
  opponentOf,
  type MechanicInvocation,
  type MechanicProgram,
} from "./mechanics.js";
import {
  type CardInstance,
  type GameState,
  type PendingEffect,
} from "./model.js";

import {
  effectsNegated,
  isRestImmune,
  onPlayEffectsNegated,
} from "./static-abilities.js";
import { fieldDonCount } from "./don.js";
import { effectiveCost } from "./queries.js";

import {
  leaderInstanceId,
  mechanicPendingEffect,
  type OnPlayResult,
} from "./effects.js";

export function fieldStrawHatCount(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): number {
  const player = state.players[playerId];
  return (
    (hasCardType(player.leaderCardNumber, "Straw Hat Crew") ? 1 : 0) +
    player.board.filter((card) =>
      db.require(card.cardNumber).types.includes("Straw Hat Crew"),
    ).length +
    (player.stage &&
    db.require(player.stage.cardNumber).types.includes("Straw Hat Crew")
      ? 1
      : 0)
  );
}

export function searchTopFive(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  excludeName: string | undefined,
  db: CardDatabase,
): PendingEffect {
  const player = state.players[playerId];
  const revealed = player.deck.splice(0, 5);
  return {
    kind: "search-top-five",
    playerId,
    sourceCardNumber: source.cardNumber,
    sourceInstanceId: source.instanceId,
    revealed,
    eligibleInstanceIds: revealed
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.types.includes("Straw Hat Crew") &&
          definition.name !== excludeName
        );
      })
      .map((card) => card.instanceId),
  };
}

export function searchBigMomTopThree(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase,
): PendingEffect {
  const player = state.players[playerId];
  const revealed = player.deck.splice(0, 3);
  return {
    kind: "search-top-five",
    playerId,
    sourceCardNumber: source.cardNumber,
    sourceInstanceId: source.instanceId,
    revealed,
    eligibleInstanceIds: revealed
      .filter((card) =>
        db.require(card.cardNumber).types.includes("Big Mom Pirates"),
      )
      .map((card) => card.instanceId),
  };
}

export function searchImpelDownTopThree(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase,
): PendingEffect {
  const player = state.players[playerId];
  const revealed = player.deck.splice(0, 3);
  return {
    kind: "search-top-five",
    playerId,
    sourceCardNumber: source.cardNumber,
    sourceInstanceId: source.instanceId,
    revealed,
    eligibleInstanceIds: revealed
      .filter((card) =>
        db.require(card.cardNumber).types.includes("Impel Down"),
      )
      .map((card) => card.instanceId),
  };
}

export function createSupernovaSearch(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  charactersOnly: boolean,
  db: CardDatabase = defaultCardDatabase,
): Extract<PendingEffect, { kind: "search-top-five" }> {
  const player = state.players[playerId];
  const revealed = player.deck.splice(0, 5);
  return {
    kind: "search-top-five",
    playerId,
    sourceCardNumber: source.cardNumber,
    sourceInstanceId: source.instanceId,
    revealed,
    eligibleInstanceIds: revealed
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.types.includes("Supernovas") &&
          (!charactersOnly || definition.category === "character") &&
          (source.cardNumber !== "OP10-111" ||
            definition.name !== "Monkey.D.Luffy")
        );
      })
      .map((card) => card.instanceId),
  };
}

export function createPuddingSearch(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase = defaultCardDatabase,
): PendingEffect {
  const revealed = state.players[playerId].deck.splice(0, 4);
  return {
    kind: "search-top-five",
    playerId,
    sourceCardNumber: source.cardNumber,
    sourceInstanceId: source.instanceId,
    revealed,
    eligibleInstanceIds: revealed
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return definition.name === "Sanji" || definition.category === "event";
      })
      .map((card) => card.instanceId),
  };
}

export function createEnelSearch(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
): PendingEffect {
  const revealed = state.players[playerId].deck.splice(0, 5);
  return {
    kind: "search-top-five",
    playerId,
    sourceCardNumber: source.cardNumber,
    sourceInstanceId: source.instanceId,
    revealed,
    eligibleInstanceIds: revealed.map((card) => card.instanceId),
    thenTrash: 1,
  };
}

export function createOnKoEffect(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  resumePlayerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): PendingEffect | null {
  const player = state.players[playerId];
  if (source.cardNumber === "ST34-001") {
    const eligibleInstanceIds = player.hand
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.category === "character" &&
          (definition.power ?? 99_999) <= 8000
        );
      })
      .map((card) => card.instanceId);
    return eligibleInstanceIds.length > 0
      ? {
          kind: "free-play",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds,
          resumePhase: "main",
          resumePlayerId,
        }
      : null;
  }
  if (
    source.cardNumber === "P-090" &&
    fieldDonCount(state, playerId) > 0 &&
    state.turnPlayerId !== playerId
  ) {
    const opponentDon = fieldDonCount(state, opponentOf(playerId));
    const eligibleInstanceIds = player.hand
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.category === "character" &&
          definition.types.includes("Big Mom Pirates") &&
          (definition.cost ?? 99) <= opponentDon
        );
      })
      .map((card) => card.instanceId);
    return eligibleInstanceIds.length > 0
      ? {
          kind: "free-play",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds,
          returnDon: 1,
          resumePhase: "main",
          resumePlayerId,
        }
      : null;
  }
  if (source.cardNumber === "ST33-002") {
    const eligibleInstanceIds = player.hand
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.category === "character" &&
          definition.colors?.includes("Blue") === true &&
          definition.types.includes("Navy") &&
          (definition.cost ?? 99) <= 4
        );
      })
      .map((card) => card.instanceId);
    return eligibleInstanceIds.length > 0
      ? {
          kind: "free-play",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds,
          resumePhase: "main",
          resumePlayerId,
        }
      : null;
  }
  if (
    source.cardNumber === "ST36-001" &&
    player.hand.length > 0 &&
    player.deck.length > 0
  ) {
    return {
      kind: "discard-for-life",
      playerId,
      sourceCardNumber: source.cardNumber,
      sourceInstanceId: source.instanceId,
      eligibleInstanceIds: player.hand.map((card) => card.instanceId),
      resumePhase: "main",
      resumePlayerId,
    };
  }
  if (
    source.cardNumber === "OP10-109" &&
    state.players[opponentOf(playerId)].life.length > 0
  ) {
    return {
      kind: "trash-opponent-life",
      playerId,
      targetPlayerId: opponentOf(playerId),
      sourceCardNumber: source.cardNumber,
      sourceInstanceId: source.instanceId,
      resumePhase: "main",
      resumePlayerId,
    };
  }
  if (
    source.cardNumber === "OP12-113" &&
    hasCardType(player.leaderCardNumber, "Supernovas")
  ) {
    const eligibleInstanceIds = player.hand
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.category === "character" &&
          definition.types.includes("Supernovas") &&
          (definition.cost ?? 99) <= 4
        );
      })
      .map((card) => card.instanceId);
    return eligibleInstanceIds.length > 0
      ? {
          kind: "free-play-rested",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds,
          resumePhase: "main",
          resumePlayerId,
        }
      : null;
  }
  return null;
}

export function createOnKoResult(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  resumePlayerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
  cause: "battle" | "effect" = "effect",
): OnPlayResult {
  const negated = effectsNegated(state, source.instanceId);
  // K.O. paths splice without emitting card-moved, so synthesize it here; includeOnKo stays off to avoid dispatching [On K.O.] twice.
  const removalWatchers = getMechanicSignalInvocations(
    state,
    [
      {
        kind: "card-moved",
        card: source,
        ownerId: playerId,
        from: "board",
        to: "trash",
        ko: true,
      },
    ],
    false,
  );
  const mechanicProgram = negated
    ? undefined
    : getOnKoMechanicProgram(source.cardNumber, cause);
  if (mechanicProgram) {
    const dispatched = dispatchMechanicInvocations(
      state,
      orderSimultaneous(state, [
        {
          context: { sourcePlayerId: playerId, source },
          program: mechanicProgram,
        },
        ...removalWatchers,
      ]),
      db,
    );
    return {
      pending:
        dispatched.pending && dispatched.invocation
          ? mechanicPendingEffect(
              dispatched.invocation,
              dispatched.pending,
              dispatched.continuations,
            )
          : null,
      events: dispatched.events,
    };
  }
  const legacy = negated
    ? null
    : createOnKoEffect(state, playerId, source, resumePlayerId, db);
  if (legacy || removalWatchers.length === 0) {
    return { pending: legacy, events: [] };
  }
  const dispatched = dispatchMechanicInvocations(state, removalWatchers, db);
  return {
    pending:
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
          )
        : null,
    events: dispatched.events,
  };
}

export function createOnEndOfYourTurnResult(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase = defaultCardDatabase,
): OnPlayResult {
  if (effectsNegated(state, source.instanceId)) {
    return { pending: null, events: [] };
  }
  const mechanicProgram = getOnEndOfYourTurnMechanicProgram(source.cardNumber);
  if (!mechanicProgram) return { pending: null, events: [] };
  return runEndOfTurnProgram(state, playerId, source, mechanicProgram, db);
}

export function runEndOfTurnProgram(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  mechanicProgram: MechanicProgram,
  db: CardDatabase = defaultCardDatabase,
  bindings: Record<string, string[]> = {},
): OnPlayResult {
  const invocation = {
    context: { sourcePlayerId: playerId, source },
    program: mechanicProgram,
  };
  const result = executeMechanicProgram(
    state,
    invocation.context,
    mechanicProgram,
    db,
    bindings,
  );
  const continuations = getMechanicSignalInvocations(state, result.signals);
  if (result.pending) {
    return {
      pending: mechanicPendingEffect(
        invocation,
        result.pending,
        continuations,
        true,
      ),
      events: result.events,
    };
  }
  const dispatched = dispatchMechanicInvocations(state, continuations, db);
  return {
    pending:
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
          )
        : null,
    events: [...result.events, ...dispatched.events],
  };
}

export function createOnStartOfYourTurnResult(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase = defaultCardDatabase,
): OnPlayResult {
  const mechanicProgram = getOnStartOfYourTurnMechanicProgram(
    source.cardNumber,
  );
  if (!mechanicProgram) return { pending: null, events: [] };
  const invocation = {
    context: { sourcePlayerId: playerId, source },
    program: mechanicProgram,
  };
  const result = executeMechanicProgram(
    state,
    invocation.context,
    mechanicProgram,
    db,
  );
  const continuations = getMechanicSignalInvocations(state, result.signals);
  if (result.pending) {
    return {
      pending: mechanicPendingEffect(invocation, result.pending, continuations),
      events: result.events,
    };
  }
  const dispatched = dispatchMechanicInvocations(state, continuations, db);
  return {
    pending:
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
          )
        : null,
    events: [...result.events, ...dispatched.events],
  };
}

export function createTriggerResult(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase = defaultCardDatabase,
  reactions: readonly MechanicInvocation[] = [],
  held: readonly MechanicInvocation[] = [],
): OnPlayResult {
  const mechanicProgram = getTriggerMechanicProgram(source.cardNumber);
  if (!mechanicProgram) return { pending: null, events: [] };
  // Ruling (OP09-081 Q&A 1): Triggers running [On Play] are negated by [On Play] negation, but "when a [Trigger] activates" watchers still fire.
  if (mechanicProgram.runsOnPlay && onPlayEffectsNegated(state, playerId, db)) {
    const dispatched = dispatchMechanicInvocations(
      state,
      [...reactions, ...held],
      db,
    );
    return {
      pending:
        dispatched.pending && dispatched.invocation
          ? mechanicPendingEffect(
              dispatched.invocation,
              dispatched.pending,
              dispatched.continuations,
            )
          : null,
      events: dispatched.events,
    };
  }
  const invocation = {
    context: { sourcePlayerId: playerId, source, viaTrigger: true as const },
    program: mechanicProgram,
  };
  const result = executeMechanicProgram(
    state,
    invocation.context,
    mechanicProgram,
    db,
  );
  const continuations = [
    ...reactions,
    ...orderSimultaneous(state, [
      ...held,
      ...getMechanicSignalInvocations(state, result.signals),
    ]),
  ];
  if (result.pending) {
    return {
      pending: mechanicPendingEffect(invocation, result.pending, continuations),
      events: result.events,
    };
  }
  const dispatched = dispatchMechanicInvocations(state, continuations, db);
  return {
    pending:
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
          )
        : null,
    events: [...result.events, ...dispatched.events],
  };
}

function activeRestTargets(
  state: GameState,
  playerId: PlayerId,
  maxCost: number,
  costRead: "current" | "base",
): string[] {
  return state.players[opponentOf(playerId)].board
    .filter(
      (card) =>
        !card.rested &&
        (card.cannotRestUntilTurn ?? -1) < state.turn &&
        !isRestImmune(state, opponentOf(playerId), card) &&
        (costRead === "base"
          ? (defaultCardDatabase.require(card.cardNumber).cost ?? 0)
          : effectiveCost(state, opponentOf(playerId), card)) <= maxCost,
    )
    .map((card) => card.instanceId);
}

export function restEffect(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  maxCost: number,
  remaining = 1,
  afterRest?: "give-three-don-to-leader" | "schedule-active-don",
  costRead: "current" | "base" = "current",
): PendingEffect | null {
  const eligibleInstanceIds = activeRestTargets(
    state,
    playerId,
    maxCost,
    costRead,
  );
  return eligibleInstanceIds.length > 0
    ? {
        kind: "rest-character",
        playerId,
        targetPlayerId: opponentOf(playerId),
        sourceCardNumber: source.cardNumber,
        sourceInstanceId: source.instanceId,
        eligibleInstanceIds,
        remaining,
        ...(afterRest ? { afterRest } : {}),
      }
    : null;
}

export function triggerPerona(
  state: GameState,
  playerId: PlayerId,
): PublicEvent[] {
  const player = state.players[playerId];
  if (state.activePlayer !== playerId || player.restedDon.length === 0) {
    return [];
  }
  const perona = player.board.find(
    (card) =>
      card.cardNumber === "OP10-036" &&
      !state.oncePerTurn.includes(
        `${state.turn}:${playerId}:${card.instanceId}:perona`,
      ),
  );
  if (!perona) return [];
  player.activeDon.push(...player.restedDon.splice(0, 1));
  state.oncePerTurn.push(
    `${state.turn}:${playerId}:${perona.instanceId}:perona`,
  );
  return [];
}

export function applyAfterRest(
  state: GameState,
  playerId: PlayerId,
  afterRest: "give-three-don-to-leader" | "schedule-active-don" | undefined,
): PublicEvent[] {
  const player = state.players[playerId];
  if (afterRest === "give-three-don-to-leader") {
    const moved = player.restedDon.splice(0, 3);
    player.leaderAttachedDon.push(...moved);
    return [
      {
        type: "don-attached",
        playerId,
        targetInstanceId: leaderInstanceId(playerId),
        count: moved.length,
      },
    ];
  }
  if (afterRest === "schedule-active-don") {
    player.activateDonAtEndOfTurn += 1;
  }
  return [];
}
