import {
  dispatchMechanicInvocations,
  getCounterEventProgram,
} from "../card-mechanics.js";
import { fieldDonCount, returnDonToDeck } from "../don.js";
import { drawCards, mechanicPendingEffect } from "../effects.js";
import { counterEventPower, opponentOf } from "../board.js";
import { handOverPendingEffect } from "../pending.js";
import { effectiveCost } from "../queries.js";
import { eventActivationCost } from "../hand-price.js";
import { type ActionContext } from "./context.js";

export function applyActivateCounterEvent({
  state,
  events,
  activePlayer,
  offered,
  db,
}: ActionContext<"activate-counter-event">): void {
  const player = state.players[activePlayer];
  const eventIndex = player.hand.findIndex(
    (card) => card.instanceId === offered.eventInstanceId,
  );
  const [eventCard] = player.hand.splice(eventIndex, 1);
  if (!eventCard || !state.activeAttack) {
    throw new Error("INVALID_COUNTER_EVENT");
  }
  player.trash.push(eventCard);
  events.push({
    type: "event-activated",
    playerId: activePlayer,
    cardNumber: eventCard.cardNumber,
  });
  if (eventCard.cardNumber === "OP12-057") {
    player.restedDon.push(...player.activeDon.splice(0, 1));
    state.activeAttack.counterPower += 4000;
    if (player.hand.length > 0) {
      state.pendingEffect = {
        kind: "navy-discard",
        playerId: activePlayer,
        sourceCardNumber: eventCard.cardNumber,
        sourceInstanceId: eventCard.instanceId,
        eligibleInstanceIds: player.hand.map((card) => card.instanceId),
        remaining: 1,
        optional: false,
        after: { kind: "none" },
        resumePhase: "counter",
        resumePlayerId: activePlayer,
      };
    }
  } else if (eventCard.cardNumber === "OP12-098") {
    player.restedDon.push(...player.activeDon.splice(0, 1));
    const power = counterEventPower(state, activePlayer, eventCard.cardNumber)!;
    state.activeAttack.counterPower += power;
    events.push({
      type: "counter-used",
      playerId: activePlayer,
      cardNumber: eventCard.cardNumber,
      power,
    });
  } else if (
    ["OP15-074", "OP15-075", "OP15-076", "OP15-078"].includes(
      eventCard.cardNumber,
    )
  ) {
    const power = counterEventPower(state, activePlayer, eventCard.cardNumber)!;
    if (power > 0) {
      state.activeAttack.counterPower += power;
      events.push({
        type: "counter-used",
        playerId: activePlayer,
        cardNumber: eventCard.cardNumber,
        power,
      });
    }
    if (
      eventCard.cardNumber === "OP15-078" &&
      fieldDonCount(state, activePlayer) <= 6
    ) {
      events.push(...drawCards(state, activePlayer, 1, eventCard.cardNumber));
    }
  } else if (eventCard.cardNumber === "OP07-056") {
    player.restedDon.push(...player.activeDon.splice(0, 1));
    state.pendingEffect = {
      kind: "slave-arrow-cost",
      playerId: activePlayer,
      sourceCardNumber: eventCard.cardNumber,
      sourceInstanceId: eventCard.instanceId,
      step: "cost",
      eligibleInstanceIds: player.board
        .filter((card) => effectiveCost(state, activePlayer, card) >= 2)
        .map((card) => card.instanceId),
      power: 4000,
      resumePhase: "counter",
      resumePlayerId: activePlayer,
    };
  } else if (eventCard.cardNumber === "OP11-079") {
    player.restedDon.push(...player.activeDon.splice(0, 1));
    state.pendingEffect = {
      kind: "st34-guess-cost",
      playerId: activePlayer,
      targetPlayerId: opponentOf(activePlayer),
      sourceCardNumber: eventCard.cardNumber,
      sourceInstanceId: eventCard.instanceId,
      outcome: "counter-event",
      resumePhase: "counter",
      resumePlayerId: activePlayer,
    };
  } else if (getCounterEventProgram(eventCard.cardNumber)) {
    const program = getCounterEventProgram(eventCard.cardNumber)!;
    player.restedDon.push(
      ...player.activeDon.splice(
        0,
        eventActivationCost(
          state,
          activePlayer,
          eventCard.cardNumber,
          program.cost,
          db,
        ),
      ),
    );
    if (program.donMinus) {
      returnDonToDeck(state, activePlayer, program.donMinus, eventCard, events);
    }
    const power = counterEventPower(state, activePlayer, eventCard.cardNumber)!;
    if (power > 0) {
      state.activeAttack.counterPower += power;
      events.push({
        type: "counter-used",
        playerId: activePlayer,
        cardNumber: eventCard.cardNumber,
        power,
      });
    }
    if (program.program) {
      const dispatched = dispatchMechanicInvocations(state, [
        {
          context: { sourcePlayerId: activePlayer, source: eventCard },
          program: program.program,
        },
      ]);
      events.push(...dispatched.events);
      if (dispatched.pending && dispatched.invocation) {
        state.pendingEffectResume = {
          phase: "counter",
          playerId: activePlayer,
        };
        state.pendingEffect = mechanicPendingEffect(
          dispatched.invocation,
          dispatched.pending,
          dispatched.continuations,
        );
        handOverPendingEffect(state);
      }
    }
  } else {
    state.pendingEffect = {
      kind: "bad-manners-counter",
      playerId: activePlayer,
      sourceCardNumber: eventCard.cardNumber,
      sourceInstanceId: eventCard.instanceId,
      eligibleInstanceIds: player.hand.map((card) => card.instanceId),
    };
  }
}
