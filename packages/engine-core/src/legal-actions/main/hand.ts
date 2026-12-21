import { getEventMainProgram } from "../../card-mechanics.js";
import { donAddedByProgram } from "../action-costs.js";
import { fieldDonCount } from "../../don.js";
import { eventActivationCost, playCostFromHand } from "../../hand-price.js";
import { activationSummary } from "../../board.js";
import {
  SOURCE_BINDING,
  bareGateCondition,
  conditionMatches,
  programKeywordGrant,
  programSelectsNothing,
} from "../../mechanics.js";
import type { GameState } from "../../model.js";
import type { CardDatabase } from "@one-piece-sim/cards";
import type {
  ActionCost,
  LegalAction,
  PlayerId,
} from "@one-piece-sim/protocol";

export function handOffers(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): LegalAction[] {
  const player = state.players[playerId];
  const actions: LegalAction[] = [];
  for (const [index, instance] of player.hand.entries()) {
    const definition = db.require(instance.cardNumber);
    const cost =
      definition.cost === null
        ? null
        : playCostFromHand(
            state,
            playerId,
            instance.cardNumber,
            definition.cost,
          );
    if (
      cost !== null &&
      cost <= player.activeDon.length &&
      (definition.category === "character" ||
        definition.category === "stage") &&
      (player.cannotPlayFromHandUntilTurn ?? -1) < state.turn &&
      !(
        definition.category === "character" &&
        (player.cannotPlayCharactersUntilTurn ?? -1) >= state.turn &&
        (definition.cost ?? 0) >= (player.cannotPlayCharactersMinCost ?? 0)
      )
    ) {
      actions.push({
        actionId: `r${state.revision}:play:${index}:${instance.instanceId}`,
        type: "play-card",
        cardInstanceId: instance.instanceId,
        summary: `Play ${definition.name} [${definition.cardNumber}] (cost ${cost} DON!!)`,
      });
    }
    const eventProgram = getEventMainProgram(instance.cardNumber);
    const eventCostInDon = eventProgram
      ? eventActivationCost(
          state,
          playerId,
          instance.cardNumber,
          eventProgram.cost,
          db,
        )
      : 0;
    if (
      eventProgram &&
      // Bandai Q&A (OP13-028#1): "cannot play cards from hand" (cannotPlayFromHandUntilTurn) also bars activating Events from hand.
      (player.cannotPlayFromHandUntilTurn ?? -1) < state.turn &&
      player.activeDon.length >= eventCostInDon + (eventProgram.restDon ?? 0) &&
      fieldDonCount(state, playerId) >= (eventProgram.donMinus ?? 0) &&
      player.hand.length - 1 >= (eventProgram.trashFromHand ?? 0)
    ) {
      // CR 8-4-2: Event is trashed before its effect resolves (matching activate-main.ts), so evaluate bareGateCondition post-trash.
      const eventGate = bareGateCondition(eventProgram.program);
      const eventGateMet =
        !eventGate ||
        conditionMatches(
          {
            ...state,
            players: {
              ...state.players,
              [playerId]: {
                ...player,
                hand: player.hand.filter((card) => card !== instance),
                trash: [...player.trash, instance],
              },
            },
          },
          { sourcePlayerId: playerId, source: instance },
          eventGate,
          { [SOURCE_BINDING]: [instance.instanceId] },
          db,
        );
      if (!eventGateMet) continue;
      const eventGrant = programKeywordGrant(eventProgram.program);
      const eventCost: ActionCost = {
        ...(eventProgram.donMinus ? { returnsDon: eventProgram.donMinus } : {}),
        ...(eventProgram.restDon ? { restsDon: eventProgram.restDon } : {}),
        ...(eventProgram.trashFromHand
          ? { trashesFromHand: eventProgram.trashFromHand }
          : {}),
      };
      const eventRamps = donAddedByProgram(eventProgram.program);
      const optionId = `mechanic-event:${instance.instanceId}`;
      actions.push({
        actionId: `r${state.revision}:activate:${optionId}`,
        type: "activate-main",
        optionId,
        sourceCardNumber: instance.cardNumber,
        sourceInstanceId: instance.instanceId,
        ...(programSelectsNothing(
          state,
          { sourcePlayerId: playerId, source: instance },
          eventProgram.program,
          db,
        )
          ? { selectsNothing: true as const }
          : {}),
        ...(eventGrant ? { grants: eventGrant } : {}),
        ...(Object.keys(eventCost).length > 0 ? { cost: eventCost } : {}),
        ...(eventRamps ? { ramps: eventRamps } : {}),
        summary: activationSummary(
          definition.cardNumber,
          "[Main]",
          "[Activate: Main]",
        ),
      });
    }
  }
  return actions;
}
