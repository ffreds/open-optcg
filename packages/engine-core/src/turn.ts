import { callTimeIfDue, endOnTimeIfDue } from "./time-limit.js";
import {
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  dispatchMechanicInvocations,
  dispatchMechanicSignals,
  getOnEndOfYourTurnMechanicProgram,
  orderSimultaneous,
  getOnStartOfYourTurnMechanicProgram,
} from "./card-mechanics.js";
import {
  clearExpiredNegations,
  donPhaseGivesLeaderDon,
  effectsNegated,
  leaderEffectsNegated,
  refreshBlocked,
} from "./static-abilities.js";
import {
  addDonFromDeck,
  donReturnHasChoice,
  fieldDonIds,
  fieldDonCount,
  returnDonToDeck,
} from "./don.js";

import {
  createOnEndOfYourTurnResult,
  runEndOfTurnProgram,
  createOnStartOfYourTurnResult,
  mechanicPendingEffect,
} from "./effects.js";
import { withoutBasePowerSetters } from "./base-power.js";
import type { MechanicSignal } from "./mechanics.js";
import type { GameState, PlayerState } from "./model.js";
import {
  opponentOf,
  leaderInstanceId,
  survivesEmptyDeck,
  winsOnEmptyDeck,
} from "./board.js";

function activateRestedDonForRefresh(player: PlayerState): void {
  const held = player.donHeldFromRefresh ?? 0;
  delete player.donHeldFromRefresh;
  player.activeDon.push(
    ...player.restedDon.splice(0, player.restedDon.length - held),
  );
}

export function drawForTurn(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): PublicEvent[] {
  const player = state.players[playerId];
  const staysRested = (card: (typeof player.board)[number]): boolean =>
    (card.cannotRefreshUntilTurn ?? -1) >= state.turn ||
    refreshBlocked(state, playerId, card, db);
  const refreshed = player.board
    .filter((card) => card.rested && !staysRested(card))
    .map((card) => card.instanceId);
  if ((player.leaderCannotRefreshUntilTurn ?? -1) < state.turn) {
    player.leaderRested = false;
  }
  if (player.stage) player.stage.rested = false;
  player.activeDon.push(...player.leaderAttachedDon.splice(0));
  for (const boardCard of player.board) {
    if (!staysRested(boardCard)) boardCard.rested = false;
    player.activeDon.push(...(boardCard.attachedDon ?? []).splice(0));
  }
  const card = player.deck.shift();
  if (!card) {
    if (survivesEmptyDeck(state, playerId)) {
      activateRestedDonForRefresh(player);
      const donForTurn = state.turn === 2 ? 1 : 2;
      const given = placeDonForTurn(state, playerId, donForTurn, db);
      return [
        ...(refreshed.length === 0
          ? []
          : [
              {
                type: "characters-refreshed" as const,
                playerId,
                cardInstanceIds: refreshed,
              },
            ]),
        ...given,
      ];
    }
    const winner = winsOnEmptyDeck(state, playerId)
      ? playerId
      : opponentOf(playerId);
    state.phase = "finished";
    state.winner = winner;
    state.resultReason = "deck-exhaustion";
    return [{ type: "game-ended", winner, reason: "deck-exhaustion" }];
  }
  player.hand.push(card);
  activateRestedDonForRefresh(player);
  const donToDraw = state.turn === 2 ? 1 : 2;
  const given = placeDonForTurn(state, playerId, donToDraw, db);
  // Applied after Refresh and DON!! Phase so "start of Main Phase" rests from the full active pool, not just prior-turn rested DON!!.
  const restedAtMain = Math.min(
    player.donRestedAtNextMain ?? 0,
    player.activeDon.length,
  );
  delete player.donRestedAtNextMain;
  player.restedDon.push(...player.activeDon.splice(0, restedAtMain));
  return [
    ...(refreshed.length === 0
      ? []
      : [
          {
            type: "characters-refreshed" as const,
            playerId,
            cardInstanceIds: refreshed,
          },
        ]),
    ...given,
  ];
}

function placeDonForTurn(
  state: GameState,
  playerId: PlayerId,
  count: number,
  db: CardDatabase,
): PublicEvent[] {
  const player = state.players[playerId];
  // Both seats start createGame with 1 pre-placed active DON!! (p2's first turn-2 DON!!), so turn 2 discounts it from prior field DON!!.
  const preplaced = state.turn === 2 ? 1 : 0;
  const hadDon = fieldDonCount(state, playerId) - preplaced > 0;
  const placed = player.donDeck.splice(0, count);
  const [toLeader, ...rest] = placed;
  if (!toLeader || !hadDon || !donPhaseGivesLeaderDon(state, playerId, db)) {
    player.activeDon.push(...placed);
    return [];
  }
  player.activeDon.push(...rest);
  player.leaderAttachedDon.push(toLeader);
  return [
    {
      type: "don-attached",
      playerId,
      targetInstanceId: leaderInstanceId(playerId),
      count: 1,
      sourceCardNumber: player.leaderCardNumber,
    },
  ];
}

export function completeEndTurn(state: GameState, events: PublicEvent[]): void {
  // Use turnPlayerId, not activePlayerId: an end-of-turn opponent trigger/choice can finish the turn while priority is across the table.
  const activePlayer = state.turnPlayerId;
  const endingPlayer = state.players[activePlayer];
  // Invariant: only Character effects book activateDonAtEndOfTurn, so cannotActivateDonByCharacterUntilTurn blocks the entire pool.
  const barred =
    (endingPlayer.cannotActivateDonByCharacterUntilTurn ?? -1) >= state.turn;
  const activateCount = barred
    ? 0
    : Math.min(
        endingPlayer.activateDonAtEndOfTurn,
        endingPlayer.restedDon.length,
      );
  endingPlayer.activeDon.push(
    ...endingPlayer.restedDon.splice(0, activateCount),
  );
  endingPlayer.activateDonAtEndOfTurn = 0;
  if (endingPlayer.addDonAtEndOfTurn) {
    addDonFromDeck(
      state,
      activePlayer,
      endingPlayer.addDonAtEndOfTurn,
      "active",
    );
    delete endingPlayer.addDonAtEndOfTurn;
  }
  for (const owed of endingPlayer.endOfTurnCardActions ?? []) {
    if (owed.turn !== state.turn) continue;
    const card = endingPlayer.board.find(
      (candidate) => candidate.instanceId === owed.instanceId,
    );
    if (card) card.rested = false;
  }
  delete endingPlayer.endOfTurnCardActions;
  delete endingPlayer.endOfTurnPrograms;
  for (const owed of endingPlayer.endOfTurnLifeFromDeck ?? []) {
    if (owed.turn !== state.turn) continue;
    for (let paid = 0; paid < owed.count; paid += 1) {
      const card = endingPlayer.deck.shift();
      if (!card) break;
      endingPlayer.life.unshift({
        instanceId: card.instanceId,
        cardNumber: card.cardNumber,
      });
      events.push({
        type: "card-moved",
        playerId: activePlayer,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
        from: "deck",
        to: "life",
        position: "top",
      });
    }
  }
  delete endingPlayer.endOfTurnLifeFromDeck;
  delete endingPlayer.endOfTurnDonEqualize;
  // Delete expired playDiscount even though playCostFromHand checks turn, so identical positions hash the same.
  delete endingPlayer.playDiscount;
  clearExpiredNegations(state);
  for (const player of Object.values(state.players)) {
    player.leaderPowerModifiers = player.leaderPowerModifiers.filter(
      (modifier) => modifier.expiresAtTurn > state.turn,
    );
    // Drop lapsed setters only (identical positions hash the same; a longer-lasting lower setter becomes the fallback base per CR 4-9-2-1).
    const leaderBasePowers = withoutBasePowerSetters(
      player.leaderBasePowers,
      (setter) => setter.expiresAtTurn <= state.turn,
    );
    if (leaderBasePowers) player.leaderBasePowers = leaderBasePowers;
    else delete player.leaderBasePowers;
    for (const card of player.board) {
      const basePowerOverrides = withoutBasePowerSetters(
        card.basePowerOverrides,
        (setter) => setter.expiresAtTurn <= state.turn,
      );
      if (basePowerOverrides) card.basePowerOverrides = basePowerOverrides;
      else delete card.basePowerOverrides;
      card.powerModifiers = (card.powerModifiers ?? []).filter(
        (modifier) => modifier.expiresAtTurn > state.turn,
      );
      card.costModifiers = (card.costModifiers ?? []).filter(
        (modifier) => modifier.expiresAtTurn > state.turn,
      );
    }
  }
  const decked = (["p1", "p2"] as const).filter(
    (playerId) =>
      (state.players[playerId].deck.length === 0 ||
        state.players[playerId].deckEmptiedOnTurn === state.turn) &&
      survivesEmptyDeck(state, playerId),
  );
  if (decked.length > 0) {
    // Simultaneous deck-out is a CR draw, but the protocol has no draw, so the turn-ending player loses.
    const loser = decked.includes(activePlayer) ? activePlayer : decked[0]!;
    const winner = opponentOf(loser);
    state.phase = "finished";
    state.winner = winner;
    state.resultReason = "deck-exhaustion";
    events.push({ type: "game-ended", winner, reason: "deck-exhaustion" });
    return;
  }
  // Must run after the deck-out check: a game already decided by empty deck does not go to §8.2 time procedures.
  if (endOnTimeIfDue(state, events)) return;
  const extra = endingPlayer.extraTurns ?? 0;
  const nextPlayerId = extra > 0 ? activePlayer : opponentOf(activePlayer);
  if (extra > 0) {
    if (extra === 1) delete endingPlayer.extraTurns;
    else endingPlayer.extraTurns = extra - 1;
  }
  state.activePlayer = nextPlayerId;
  state.turnPlayerId = nextPlayerId;
  state.turn += 1;
  pruneOncePerTurn(state);
  events.push({ type: "turn-ended", playerId: activePlayer, nextPlayerId });
  callTimeIfDue(state, events);
  if (askStartOfTurn(state, nextPlayerId, events)) return;
  events.push(...drawForTurn(state, nextPlayerId));
}

// Runs before Refresh/Draw/DON!! per CR "start of turn": prior-turn attached DON!! still count and new-turn DON!! is not added yet.
function askStartOfTurn(
  state: GameState,
  playerId: PlayerId,
  events: PublicEvent[],
): boolean {
  const leader = state.players[playerId].leaderCardNumber;
  if (
    !getOnStartOfYourTurnMechanicProgram(leader) ||
    leaderEffectsNegated(state, playerId)
  ) {
    return false;
  }
  const result = createOnStartOfYourTurnResult(state, playerId, {
    instanceId: leaderInstanceId(playerId),
    cardNumber: leader,
  });
  events.push(...result.events);
  state.startOfTurnSuspended = true;
  if (result.pending) {
    state.pendingEffect = result.pending;
    state.activePlayer = result.pending.playerId;
  }
  return true;
}

export function resumeStartOfTurn(
  state: GameState,
  events: PublicEvent[],
): void {
  if (!state.startOfTurnSuspended) return;
  if (state.phase !== "finished") {
    if (state.pendingEffect || state.pendingTrigger || state.donReturn) return;
    state.activePlayer = state.turnPlayerId;
    events.push(...drawForTurn(state, state.turnPlayerId));
  }
  delete state.startOfTurnSuspended;
}

function pruneOncePerTurn(state: GameState): void {
  state.oncePerTurn = state.oncePerTurn.filter((key) => {
    const stamped = /^(\d+):/.exec(key);
    return stamped === null || Number(stamped[1]) >= state.turn;
  });
}

// OP-08 Q&A: returns DON!! even if OP08-074 left; runs in endTurn so reactions can pause; clear booking first against re-entry.
function payDonEqualize(
  state: GameState,
  playerId: PlayerId,
  events: PublicEvent[],
  db: CardDatabase,
): boolean {
  const player = state.players[playerId];
  const owed = (player.endOfTurnDonEqualize ?? []).filter(
    (booking) => booking.turn === state.turn,
  );
  delete player.endOfTurnDonEqualize;
  const signals: MechanicSignal[] = [];
  for (const booking of owed) {
    const excess =
      fieldDonCount(state, playerId) -
      fieldDonCount(state, opponentOf(playerId));
    if (excess <= 0) continue;
    const returned = returnDonToDeck(
      state,
      playerId,
      excess,
      {
        cardNumber: booking.sourceCardNumber,
        instanceId: booking.sourceInstanceId,
      },
      events,
    );
    if (returned > 0) {
      signals.push({ kind: "don-returned", playerId, count: returned });
    }
  }
  if (signals.length === 0) return false;
  const dispatched = dispatchMechanicSignals(state, signals, db);
  events.push(...dispatched.events);
  if (!dispatched.pending || !dispatched.invocation) return false;
  state.pendingEffect = mechanicPendingEffect(
    dispatched.invocation,
    dispatched.pending,
    dispatched.continuations,
    true,
  );
  return true;
}

export function kidLeaderEndOfTurnKey(
  state: GameState,
  playerId: PlayerId,
): string {
  return `${state.turn}:${playerId}:OP10-099:end-of-turn`;
}

export function endTurn(
  state: GameState,
  events: PublicEvent[],
  db: CardDatabase = defaultCardDatabase,
): void {
  // endTurn re-enters after each choice, including opponent prompts like OP17-047, so restore activePlayer to turnPlayerId.
  const playerId = state.turnPlayerId;
  state.activePlayer = playerId;
  const player = state.players[playerId];
  if (payDonEqualize(state, playerId, events, db)) return;
  if (
    player.leaderCardNumber === "OP10-099" &&
    !leaderEffectsNegated(state, playerId) &&
    !state.oncePerTurn.includes(kidLeaderEndOfTurnKey(state, playerId)) &&
    player.life.length > 0 &&
    player.life[0]?.faceUp !== true
  ) {
    const eligibleInstanceIds = player.board
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.types.includes("Supernovas") &&
          definition.cost !== null &&
          definition.cost >= 3 &&
          definition.cost <= 8
        );
      })
      .map((card) => card.instanceId);
    if (eligibleInstanceIds.length > 0) {
      state.pendingEffect = {
        kind: "kid-leader-end-turn",
        playerId,
        sourceCardNumber: "OP10-099",
        sourceInstanceId: leaderInstanceId(playerId),
        eligibleInstanceIds,
      };
      return;
    }
  }
  // Pay OP14-031 DON!! refund before [End of Your Turn] cards so they see active DON!!; drop stale prior-turn bookings.
  if (state.endOfTurnDonActivation) {
    for (const booking of state.endOfTurnDonActivation) {
      if (booking.turn !== state.turn || booking.playerId !== playerId)
        continue;
      const booked = state.players[booking.playerId];
      booked.activeDon.push(...booked.restedDon.splice(0, booking.count));
    }
    delete state.endOfTurnDonActivation;
  }
  const booked = player.endOfTurnPrograms?.find(
    (booking) => booking.turn === state.turn,
  );
  if (booked) {
    player.endOfTurnPrograms = player.endOfTurnPrograms!.filter(
      (booking) => booking !== booked,
    );
    const onField = (instanceId: string) =>
      player.board.some((card) => card.instanceId === instanceId);
    const bindings = Object.fromEntries(
      Object.entries(booked.bindings ?? {}).map(([name, instanceIds]) => [
        name,
        instanceIds.filter(onField),
      ]),
    );
    const result = runEndOfTurnProgram(
      state,
      playerId,
      booked.source,
      { effect: booked.effect },
      db,
      bindings,
    );
    events.push(...result.events);
    if (result.pending) {
      state.pendingEffect = result.pending;
      state.activePlayer = result.pending.playerId;
      return;
    }
    endTurn(state, events, db);
    return;
  }
  const endOfTurnSources = [
    {
      instanceId: leaderInstanceId(playerId),
      cardNumber: player.leaderCardNumber,
    },
    ...player.board,
    ...(player.stage ? [player.stage] : []),
  ];
  const unresolved = endOfTurnSources.filter(
    (card) =>
      getOnEndOfYourTurnMechanicProgram(card.cardNumber) !== undefined &&
      !effectsNegated(state, card.instanceId) &&
      !state.oncePerTurn.includes(
        `${state.turn}:${card.instanceId}:end-of-turn`,
      ),
  );
  if (new Set(unresolved.map((card) => card.cardNumber)).size >= 2) {
    const dispatched = dispatchMechanicInvocations(
      state,
      orderSimultaneous(
        state,
        unresolved.map((card) => {
          const program = getOnEndOfYourTurnMechanicProgram(card.cardNumber)!;
          return {
            context: {
              sourcePlayerId: playerId,
              source: {
                instanceId: card.instanceId,
                cardNumber: card.cardNumber,
              },
            },
            program: {
              ...program,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "spend-once-per-turn",
                    key: `${state.turn}:${card.instanceId}:end-of-turn`,
                  },
                  program.effect,
                ],
              },
            },
          };
        }),
      ),
      db,
    );
    events.push(...dispatched.events);
    if (dispatched.pending && dispatched.invocation) {
      state.pendingEffect = mechanicPendingEffect(
        dispatched.invocation,
        dispatched.pending,
        dispatched.continuations,
        true,
      );
      state.activePlayer = state.pendingEffect.playerId;
      return;
    }
  }
  for (const card of endOfTurnSources) {
    if (
      !getOnEndOfYourTurnMechanicProgram(card.cardNumber) ||
      state.oncePerTurn.includes(`${state.turn}:${card.instanceId}:end-of-turn`)
    ) {
      continue;
    }
    const result = createOnEndOfYourTurnResult(state, playerId, card, db);
    state.oncePerTurn.push(`${state.turn}:${card.instanceId}:end-of-turn`);
    if (result.pending) {
      state.pendingEffect = result.pending;
      state.activePlayer = result.pending.playerId;
      events.push(...result.events);
      return;
    }
    if (result.events.length > 0) events.push(...result.events);
  }
  if (fieldDonCount(state, playerId) >= 2) {
    const borsalinoInstanceIds = player.board
      .filter(
        (card) =>
          card.cardNumber === "OP16-073" &&
          !effectsNegated(state, card.instanceId) &&
          !state.oncePerTurn.includes(
            `${state.turn}:${playerId}:${card.instanceId}:borsalino-end-turn`,
          ),
      )
      .map((card) => card.instanceId);
    if (borsalinoInstanceIds.length > 0) {
      state.pendingEffect = {
        kind: "borsalino-end-turn",
        playerId,
        sourceCardNumber: "OP16-073",
        sourceInstanceId: borsalinoInstanceIds[0]!,
        eligibleInstanceIds: borsalinoInstanceIds,
      };
      return;
    }
  }
  completeEndTurn(state, events);
}

// Call after the paying effect settles so pendingEffect parks in displaced; skip trivial single-pool or empty choices to preserve replays.
export function offerDonReturnChoice(state: GameState): void {
  const record = state.donReturn;
  state.donReturn = null;
  if (!record || state.phase === "finished") return;
  const onField = fieldDonIds(state, record.playerId);
  const onFieldAtPayment = onField.every((don) =>
    record.onFieldAtPayment.includes(don),
  )
    ? undefined
    : record.onFieldAtPayment;
  if (
    !donReturnHasChoice(
      state,
      record.playerId,
      record.origins,
      onFieldAtPayment,
    )
  ) {
    return;
  }
  state.pendingEffect = {
    kind: "return-don",
    playerId: record.playerId,
    sourceCardNumber: record.sourceCardNumber,
    sourceInstanceId: record.sourceInstanceId,
    origins: record.origins,
    ...(onFieldAtPayment ? { onFieldAtPayment } : {}),
    resumePhase: state.phase,
    resumePlayerId: state.activePlayer,
    displaced: state.pendingEffect,
  };
  state.activePlayer = record.playerId;
}
