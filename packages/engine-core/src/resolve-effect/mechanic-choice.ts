import {
  dispatchMechanicInvocations,
  duringEffect,
  getMechanicSignalInvocations,
  orderSimultaneous,
  withoutDuringEffect,
} from "../card-mechanics.js";
import { mechanicPendingEffect } from "../effects.js";
import {
  pickOrderedReaction,
  resolveMechanicChoice,
  type MechanicInvocation,
  type MechanicResult,
} from "../mechanics.js";
import { type EffectContext } from "./context.js";
import { type PublicEvent } from "@one-piece-sim/protocol";

export function resolveMechanicChoiceEffect({
  state,
  effect,
  optionId,
}: EffectContext<"mechanic-choice">): PublicEvent[] {
  let result: MechanicResult;
  let ordered: MechanicInvocation[] = [];
  if (effect.choice.kind === "order-reactions") {
    const { chosen, rest } = pickOrderedReaction(
      effect.choice.reactions,
      optionId,
    );
    const first = { ...chosen };
    delete first.orderGroup;
    ordered = [first, ...rest];
    result = { events: [], signals: [], pending: null };
  } else {
    result = resolveMechanicChoice(state, effect.choice, optionId);
  }
  // Waiting reactions resolve before new ones (OP10-042 Q&A 3); duringEffect triggers batch until this effect finishes (OP06-042 Q&A 2).
  const waiting = (effect.continuations ?? []).filter(
    (invocation) => invocation.duringEffect !== true,
  );
  const held = (effect.continuations ?? []).filter(
    (invocation) => invocation.duringEffect === true,
  );
  const raised = getMechanicSignalInvocations(state, result.signals);
  const continuations = result.pending
    ? [...ordered, ...waiting, ...held, ...raised.map(duringEffect)]
    : [
        ...ordered,
        ...waiting,
        ...orderSimultaneous(state, [
          ...held.map(withoutDuringEffect),
          ...raised,
        ]),
      ];
  if (result.pending) {
    state.pendingEffect = {
      ...effect,
      // Must fall back to source player, not effect.playerId: after an opponent choice, un-scoped "self" steps revert to the card's controller.
      playerId:
        (result.pending.kind === "cards" ||
        result.pending.kind === "choice" ||
        result.pending.kind === "optional" ||
        result.pending.kind === "order-to-bottom"
          ? result.pending.chooserPlayerId
          : undefined) ?? result.pending.execution.context.sourcePlayerId,
      choice: result.pending,
      ...(continuations.length > 0 ? { continuations } : {}),
    };
    return result.events;
  }
  const dispatched = dispatchMechanicInvocations(state, continuations);
  state.pendingEffect =
    dispatched.pending && dispatched.invocation
      ? mechanicPendingEffect(
          dispatched.invocation,
          dispatched.pending,
          dispatched.continuations,
          false,
          effect.activatedBy,
        )
      : null;
  const events = [...result.events, ...dispatched.events];
  if (effect.activatedBy && state.pendingEffect === null && events.length > 0) {
    events.unshift({
      type: "ability-activated",
      playerId: effect.activatedBy,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
    });
  }
  return events;
}
