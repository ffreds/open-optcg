import {
  getTriggerMechanicProgram,
  triggerProgramCanAct,
} from "../card-mechanics.js";
import {
  actionCardLabel,
  couldAttackThisTurn,
  effectiveBoardCost,
  leaderInstanceId,
  opponentOf,
} from "../board.js";
import {
  programBuffsOwnPowerForTheTurn,
  programSelectsNothing,
} from "../mechanics.js";
import { donAddedByOptionalPayoff } from "./action-costs.js";
import { type CardInstance, type GameState } from "../model.js";
import { hasCardType } from "@one-piece-sim/cards";
import { type LegalAction, type PlayerId } from "@one-piece-sim/protocol";

const POWER_FOR_THE_TURN_TRIGGERS = new Set(["OP04-016", "OP13-021"]);

const SELF_POWER_FOR_THE_TURN_TRIGGERS = new Set(["OP12-039"]);

function ownerOf(state: GameState, instanceId: string): PlayerId {
  if (instanceId === leaderInstanceId("p1")) return "p1";
  if (instanceId === leaderInstanceId("p2")) return "p2";
  return state.players.p1.board.some((card) => card.instanceId === instanceId)
    ? "p1"
    : "p2";
}

function triggerTargetSummary(
  state: GameState,
  resolvingPlayerId: PlayerId,
  cardNumber: string,
  target: string,
): string {
  const owner = ownerOf(state, target);
  const side = owner === resolvingPlayerId ? "your" : "the opponent's";
  const label = actionCardLabel(state, owner, target, true);
  const timing = POWER_FOR_THE_TURN_TRIGGERS.has(cardNumber)
    ? couldAttackThisTurn(state, owner, target)
      ? "; it can still attack this turn"
      : "; it cannot attack this turn"
    : "";
  return `Activate Trigger targeting ${side} ${label}${timing}`;
}

// Do not gate legality on selectsNothing: "up to" Triggers are legal with 0 targets and still count as Trigger activations
function triggerSelectsNothing(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
): boolean {
  const program = getTriggerMechanicProgram(card.cardNumber);
  if (!program) return false;
  return programSelectsNothing(
    state,
    { sourcePlayerId: playerId, source: card },
    program,
  );
}

function donAddedByTrigger(
  cardNumber: string,
): { active: number; rested: number } | undefined {
  const program = getTriggerMechanicProgram(cardNumber);
  if (!program) return undefined;
  const effect =
    program.effect.kind === "optional" ? program.effect.effect : program.effect;
  return donAddedByOptionalPayoff(effect);
}

export function triggerActions(state: GameState): LegalAction[] {
  const trigger = state.pendingTrigger;
  if (!trigger) return [];
  const attacker = state.activeAttack?.attackerPlayerId;
  const opposingTargets = attacker
    ? [
        leaderInstanceId(attacker),
        ...state.players[attacker].board.map((card) => card.instanceId),
      ]
    : [];
  const triggerTargets =
    trigger.card.cardNumber === "OP13-021"
      ? opposingTargets.filter((target) => !target.endsWith("-leader"))
      : trigger.card.cardNumber === "OP04-016"
        ? opposingTargets
        : trigger.card.cardNumber === "OP12-039"
          ? [
              leaderInstanceId(trigger.playerId),
              ...state.players[trigger.playerId].board.map(
                (card) => card.instanceId,
              ),
            ]
          : trigger.card.cardNumber === "EB04-028"
            ? [...state.players.p1.board, ...state.players.p2.board]
                .filter((card) => effectiveBoardCost(state, card) <= 5)
                .map((card) => card.instanceId)
            : trigger.card.cardNumber === "OP02-068"
              ? [...state.players.p1.board, ...state.players.p2.board]
                  .filter((card) => effectiveBoardCost(state, card) <= 2)
                  .map((card) => card.instanceId)
              : trigger.card.cardNumber === "OP11-061"
                ? [...state.players.p1.board, ...state.players.p2.board]
                    .filter((card) => effectiveBoardCost(state, card) <= 1)
                    .map((card) => card.instanceId)
                : [];
  const player = state.players[trigger.playerId];
  const attackerLife = attacker ? state.players[attacker].life.length : 99;
  // Uses opponentOf(trigger.playerId) because triggers can fire with no pendingAttack; must match actions/resolve-trigger.ts
  const st36Targets =
    trigger.card.cardNumber === "OP12-113"
      ? state.players[opponentOf(trigger.playerId)].board
          .filter((card) => effectiveBoardCost(state, card) <= 1)
          .map((card) => card.instanceId)
      : [];
  const canActivateWithoutTarget =
    trigger.card.cardNumber === "OP10-109" ||
    trigger.card.cardNumber === "OP13-116" ||
    (trigger.card.cardNumber === "OP12-057" && player.hand.length > 0) ||
    trigger.card.cardNumber === "OP11-079" ||
    trigger.card.cardNumber === "OP11-081" ||
    triggerProgramCanAct(state, trigger.playerId, trigger.card) ||
    (trigger.card.cardNumber === "ST36-002" && attackerLife <= 3) ||
    (trigger.card.cardNumber === "P-088" &&
      hasCardType(player.leaderCardNumber, "Supernovas") &&
      player.life.length + attackerLife <= 5);
  const sourceCardNumber = trigger.card.cardNumber;
  const selectsNothing =
    canActivateWithoutTarget &&
    triggerSelectsNothing(state, trigger.playerId, trigger.card);
  const triggerProgram = getTriggerMechanicProgram(sourceCardNumber);
  const selfPowerForTheTurn =
    SELF_POWER_FOR_THE_TURN_TRIGGERS.has(sourceCardNumber) ||
    (triggerProgram !== undefined &&
      programBuffsOwnPowerForTheTurn(triggerProgram));
  const ramps = donAddedByTrigger(sourceCardNumber);
  return [
    ...[...triggerTargets, ...st36Targets].map((target) => ({
      actionId: `r${state.revision}:trigger:${target}`,
      type: "resolve-trigger" as const,
      optionId: target,
      sourceCardNumber,
      targetInstanceId: target,
      ...(selfPowerForTheTurn ? { selfPowerForTheTurn: true as const } : {}),
      summary: triggerTargetSummary(
        state,
        trigger.playerId,
        sourceCardNumber,
        target,
      ),
    })),
    ...(trigger.card.cardNumber === "OP12-113"
      ? [
          {
            actionId: `r${state.revision}:trigger:activate`,
            type: "resolve-trigger" as const,
            optionId: "activate",
            sourceCardNumber,
            summary: "Activate Trigger without K.O.ing a Character",
          },
        ]
      : []),
    ...(canActivateWithoutTarget
      ? [
          {
            actionId: `r${state.revision}:trigger:activate`,
            type: "resolve-trigger" as const,
            optionId: "activate",
            sourceCardNumber,
            ...(selectsNothing ? { selectsNothing: true as const } : {}),
            ...(selfPowerForTheTurn
              ? { selfPowerForTheTurn: true as const }
              : {}),
            ...(ramps ? { ramps } : {}),
            summary: "Activate Trigger",
          },
        ]
      : []),
    {
      actionId: `r${state.revision}:trigger:skip`,
      type: "resolve-trigger",
      optionId: "skip",
      sourceCardNumber,
      summary: "Add Life card to hand",
    },
  ];
}
