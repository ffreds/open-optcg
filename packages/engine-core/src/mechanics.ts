import {
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PublicEvent } from "@one-piece-sim/protocol";
import type { GameState } from "./model.js";
import type {
  MechanicContext,
  MechanicEffect,
  MechanicExecution,
  MechanicInvocation,
  MechanicProgram,
  MechanicResult,
  MechanicSignal,
} from "./mechanic-dsl.js";
import {
  SOURCE_BINDING,
  flatten,
  type EffectStepHandler,
} from "./mechanic-exec/helpers.js";
import { controlHandlers } from "./mechanic-exec/control.js";
import { donHandlers } from "./mechanic-exec/don.js";
import { zonesHandlers } from "./mechanic-exec/zones.js";
import { modifiersHandlers } from "./mechanic-exec/modifiers.js";

export {
  getMechanicChoiceOptions,
  resolveMechanicChoice,
} from "./mechanic-choices.js";
export {
  whenRestedCards,
  registerWhenRestedCards,
  effectSelectsNothing,
  programChangesNothing,
  programBuffsOwnPowerForTheTurn,
  programKeywordGrant,
  programRestedDonGift,
  programUsesBattlePower,
  programRedirectSelectors,
  programBattlePower,
} from "./program-analysis.js";
export {
  boardCardAttributes,
  selectCards,
  conditionMatches,
  bareGateCondition,
  programSelectsNothing,
} from "./mechanic-conditions.js";
export {
  registerReplacementPrograms,
  type EligibleReplacement,
  type RemovalCause,
  eligibleReplacements,
  replacementCostEffect,
} from "./replacement-eligibility.js";
export {
  type PlayerRef,
  leaderBattledCharacterKey,
  type MoveDestination,
  describeMoveDestination,
  type CardZone,
  type ZonePosition,
  OWN_CARDS_ZONES,
  restableCards,
  type MechanicContext,
  type CardSelector,
  type BattleTargetFilter,
  type BattleParticipant,
  battleParticipant,
  battleTargetMatches,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
  type MechanicProgramInvocation,
  type OnPlayHandlerInvocation,
  type MechanicInvocation,
  type MechanicPendingChoice,
  type MechanicResult,
  type MechanicSignal,
} from "./mechanic-dsl.js";
export {
  REMOVABLE_ZONES,
  SOURCE_BINDING,
  choiceCandidates,
  effectPlayableCandidates,
  faceDownOption,
  findCardZone,
  findInstanceCardNumber,
  flatten,
  formatOrderOption,
  formatSplitOrderOption,
  opponentOf,
  parseFaceDownOption,
  parseOrderOption,
  parseOrderSplit,
  playOntoBoard,
  registerEventMainPrograms,
  registerTriggerPrograms,
  resolvePlayer,
  zoneCards,
} from "./mechanic-exec/helpers.js";

const EFFECT_HANDLERS: {
  [K in MechanicEffect["kind"]]: EffectStepHandler<K>;
} = {
  ...controlHandlers,
  ...donHandlers,
  ...zonesHandlers,
  ...modifiersHandlers,
};

export function continueExecution(
  state: GameState,
  execution: MechanicExecution,
  db: CardDatabase = defaultCardDatabase,
): MechanicResult {
  const events: PublicEvent[] = [];
  const signals: MechanicSignal[] = [];
  const ctx = {
    state,
    execution,
    events,
    signals,
    db,
    executeProgram: executeMechanicProgram,
  };
  while (execution.queue.length > 0) {
    const effect = execution.queue.shift()!;
    const handler = EFFECT_HANDLERS[effect.kind] as EffectStepHandler<
      MechanicEffect["kind"]
    >;
    const pending = handler(effect, ctx);
    if (pending) return { pending, events, signals };
  }
  return { pending: null, events, signals };
}

export function executeMechanicProgram(
  state: GameState,
  context: MechanicContext,
  program: MechanicProgram,
  db: CardDatabase = defaultCardDatabase,
  initialBindings: Record<string, string[]> = {},
): MechanicResult {
  const queue: MechanicEffect[] = [];
  flatten(program.effect, queue);
  return continueExecution(
    state,
    {
      context,
      bindings: {
        ...initialBindings,
        [SOURCE_BINDING]: [context.source.instanceId],
      },
      queue,
    },
    db,
  );
}

export function orderReactionOptions(
  reactions: readonly MechanicInvocation[],
): string[] {
  const seen = new Set<string>();
  const options: string[] = [];
  for (const reaction of reactions) {
    const { cardNumber, instanceId } = reaction.context.source;
    if (seen.has(cardNumber)) continue;
    seen.add(cardNumber);
    options.push(`reaction:${instanceId}`);
  }
  return options;
}

export function pickOrderedReaction(
  reactions: readonly MechanicInvocation[],
  optionId: string,
): {
  chosen: MechanicInvocation;
  rest: MechanicInvocation[];
} {
  if (!orderReactionOptions(reactions).includes(optionId)) {
    throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
  }
  const instanceId = optionId.slice("reaction:".length);
  const index = reactions.findIndex(
    (reaction) => reaction.context.source.instanceId === instanceId,
  );
  return {
    chosen: reactions[index]!,
    rest: reactions.filter((_, other) => other !== index),
  };
}
