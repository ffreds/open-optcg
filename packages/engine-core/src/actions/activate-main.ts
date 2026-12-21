import {
  dispatchMechanicInvocations,
  getActivateMainProgram,
  getEventMainProgram,
  getMechanicSignalInvocations,
} from "../card-mechanics.js";
import { addDonFromDeck, returnDonToDeck } from "../don.js";
import { mechanicPendingEffect } from "../effects.js";
import { leaderInstanceId } from "../board.js";
import { handOverPendingEffect } from "../pending.js";
import { type CardInstance } from "../model.js";
import { type MechanicEffect, type MechanicProgram } from "../mechanics.js";
import { eventActivationCost } from "../hand-price.js";
import { type ActionContext } from "./context.js";

export function applyActivateMain({
  state,
  events,
  activePlayer,
  offered,
  db,
}: ActionContext<"activate-main">): void {
  const player = state.players[activePlayer];
  const [kind, first] = offered.optionId.split(":");
  if (kind === "mechanic-main" && first) {
    const source: CardInstance | undefined =
      player.board.find((card) => card.instanceId === first) ??
      (player.stage?.instanceId === first ? player.stage : undefined) ??
      (first === leaderInstanceId(activePlayer)
        ? { instanceId: first, cardNumber: player.leaderCardNumber }
        : undefined);
    if (!source) throw new Error(`MISSING_EFFECT_SOURCE: ${first}`);
    const activation = getActivateMainProgram(source.cardNumber);
    if (!activation) throw new Error(`MISSING_MAIN_PROGRAM: ${first}`);
    if (activation.oncePerTurn) {
      state.oncePerTurn.push(
        `${state.turn}:${activePlayer}:${source.instanceId}:activate-main`,
      );
    }
    const dispatched = dispatchMechanicInvocations(
      state,
      [
        {
          context: { sourcePlayerId: activePlayer, source },
          program: alreadyOptedIn(activation.program),
        },
      ],
      db,
    );
    // Emit ability-activated before its events so readers group them; if pending, the prompt resolution emits it.
    if (!dispatched.pending && dispatched.events.length > 0) {
      events.push({
        type: "ability-activated",
        playerId: activePlayer,
        sourceCardNumber: source.cardNumber,
        sourceInstanceId: source.instanceId,
      });
    }
    events.push(...dispatched.events);
    state.pendingEffect =
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
            false,
            activePlayer,
          )
        : null;
    handOverPendingEffect(state);
  } else if (kind === "enel-leader") {
    const target = first
      ? player.board.find((card) => card.instanceId === first)
      : undefined;
    if (first && !target) throw new Error(`MISSING_EFFECT_TARGET: ${first}`);
    const addedActive = addDonFromDeck(state, activePlayer, 1, "active");
    const addedRested = addDonFromDeck(state, activePlayer, 4, "rested");
    const given = target ? player.restedDon.splice(0, 4) : [];
    if (target) {
      target.attachedDon ??= [];
      target.attachedDon.push(...given);
    }
    state.oncePerTurn.push(`${state.turn}:${activePlayer}:enel-leader`);
    const leader = leaderInstanceId(activePlayer);
    const marker = {
      type: "ability-activated",
      playerId: activePlayer,
      sourceCardNumber: player.leaderCardNumber,
      sourceInstanceId: leader,
    } as const;
    if (addedActive > 0 || addedRested > 0) events.push(marker);
    for (const [count, rested] of [
      [addedActive, false],
      [addedRested, true],
    ] as const) {
      if (count > 0) {
        events.push({
          type: "don-added",
          playerId: activePlayer,
          count,
          rested,
          sourceCardNumber: player.leaderCardNumber,
        });
      }
    }
    if (target && given.length > 0) {
      events.push({
        type: "don-attached",
        playerId: activePlayer,
        targetInstanceId: target.instanceId,
        count: given.length,
        sourceCardNumber: player.leaderCardNumber,
      });
    }
  } else if (kind === "mechanic-event" && first) {
    const eventIndex = player.hand.findIndex(
      (card) => card.instanceId === first,
    );
    const [eventCard] = player.hand.splice(eventIndex, 1);
    if (!eventCard) throw new Error(`MISSING_EFFECT_SOURCE: ${first}`);
    const program = getEventMainProgram(eventCard.cardNumber);
    if (!program) throw new Error(`MISSING_EVENT_PROGRAM: ${first}`);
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
    player.trash.push(eventCard);
    events.push({
      type: "event-activated",
      playerId: activePlayer,
      cardNumber: eventCard.cardNumber,
    });
    if (program.donMinus) {
      returnDonToDeck(state, activePlayer, program.donMinus, eventCard, events);
    }
    if (program.restDon) {
      player.restedDon.push(...player.activeDon.splice(0, program.restDon));
    }
    // returnDonToDeck does not emit watcher signals; raise don-returned here after the Event's program to match return-don order.
    const donReactions = program.donMinus
      ? getMechanicSignalInvocations(state, [
          {
            kind: "don-returned",
            playerId: activePlayer,
            count: program.donMinus,
          },
        ])
      : [];
    const dispatched = dispatchMechanicInvocations(
      state,
      [
        {
          context: { sourcePlayerId: activePlayer, source: eventCard },
          program: program.program,
        },
        ...donReactions,
      ],
      db,
    );
    events.push(...dispatched.events);
    state.pendingEffect = dispatched.pending
      ? mechanicPendingEffect(
          {
            context: { sourcePlayerId: activePlayer, source: eventCard },
            program: program.program,
          },
          dispatched.pending,
          dispatched.continuations,
        )
      : null;
    handOverPendingEffect(state);
  } else {
    throw new Error(`INVALID_ACTIVATION: ${offered.optionId}`);
  }
}

// Clicking Activate answers leading 'you may' (preventing non-OPT activate/decline loops); later optionals after resolved effects stay.
function alreadyOptedIn(program: MechanicProgram): MechanicProgram {
  return { ...program, effect: optedIn(program.effect) };
}

function optedIn(effect: MechanicEffect): MechanicEffect {
  if (effect.kind === "optional") {
    return (effect.chooser ?? "self") === "self" ? effect.effect : effect;
  }
  if (effect.kind === "if") return { ...effect, then: optedIn(effect.then) };
  if (effect.kind === "sequence" && effect.effects.length > 0) {
    const [first, ...rest] = effect.effects;
    return { ...effect, effects: [optedIn(first!), ...rest] };
  }
  return effect;
}
