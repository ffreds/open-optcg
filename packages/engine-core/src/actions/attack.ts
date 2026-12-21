import {
  dispatchMechanicInvocations,
  whenRestedInvocation,
} from "../card-mechanics.js";
import { fieldDonCount } from "../don.js";
import { mechanicPendingEffect } from "../effects.js";
import {
  eligibleWhenAttackingProgram,
  offerAttackReactions,
} from "../battle.js";
import { effectiveBoardCost, leaderInstanceId, opponentOf } from "../board.js";
import { type CardInstance } from "../model.js";
import { handOverPendingEffect } from "../pending.js";
import { battleAttackPower } from "../queries.js";
import { effectsNegated } from "../static-abilities.js";
import { conditionMatches, SOURCE_BINDING } from "../mechanics.js";
import { type MechanicEffect } from "../mechanic-dsl.js";
import { type ActionContext } from "./context.js";

export function applyAttack({
  state,
  events,
  activePlayer,
  offered,
  db,
}: ActionContext<"attack">): void {
  const defenderPlayerId = opponentOf(activePlayer);
  const attackingCharacter = state.players[activePlayer].board.find(
    (card) => card.instanceId === offered.attackerInstanceId,
  );
  if (offered.attackerInstanceId === leaderInstanceId(activePlayer)) {
    state.players[activePlayer].leaderRested = true;
  } else if (attackingCharacter) {
    attackingCharacter.rested = true;
  }
  const attackerCard: CardInstance | undefined = effectsNegated(
    state,
    offered.attackerInstanceId,
  )
    ? undefined
    : offered.attackerInstanceId === leaderInstanceId(activePlayer)
      ? {
          instanceId: offered.attackerInstanceId,
          cardNumber: state.players[activePlayer].leaderCardNumber,
        }
      : attackingCharacter;
  // Assign state.activeAttack before reading declared power so 'while attacking' statics see the live attack.
  state.activeAttack = {
    attackerPlayerId: activePlayer,
    defenderPlayerId,
    attackerInstanceId: offered.attackerInstanceId,
    targetInstanceId: offered.targetInstanceId,
    battleAttackBonus: 0,
    counterPower: 0,
    defenderLeaderDonAtDeclaration:
      state.players[defenderPlayerId].leaderAttachedDon.length,
  };
  events.push({
    type: "attack-declared",
    playerId: activePlayer,
    attackerInstanceId: offered.attackerInstanceId,
    targetInstanceId: offered.targetInstanceId,
    power: battleAttackPower(state, db),
  });
  const reduction =
    attackerCard?.cardNumber === "OP11-009" &&
    (attackingCharacter?.attachedDon?.length ?? 0) >= 2
      ? { amount: -2000, expiresAtTurn: state.turn + 1 }
      : attackerCard?.cardNumber === "OP14-015"
        ? { amount: -1000, expiresAtTurn: state.turn }
        : null;
  const taxedAttacker =
    attackingCharacter &&
    (attackingCharacter.attackTaxUntilTurn ?? -1) >= state.turn
      ? attackingCharacter
      : undefined;
  if (taxedAttacker) {
    const cost = taxedAttacker.attackTaxHandCards ?? 1;
    const whenAttacking = attackerCard
      ? eligibleWhenAttackingProgram(state, activePlayer, attackerCard)
      : undefined;
    const dispatched = dispatchMechanicInvocations(
      state,
      [
        {
          context: {
            sourcePlayerId: activePlayer,
            source: {
              instanceId: taxedAttacker.instanceId,
              cardNumber: taxedAttacker.cardNumber,
            },
          },
          program: {
            effect: {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "attack-tax",
              min: cost,
              max: cost,
              effect: {
                kind: "move",
                binding: "attack-tax",
                to: { player: "self", zone: "trash" },
              },
            },
          },
        },
        ...(whenAttacking && attackerCard
          ? [
              {
                context: {
                  sourcePlayerId: activePlayer,
                  source: attackerCard,
                },
                program: whenAttacking.program.program,
              },
            ]
          : []),
      ],
      db,
    );
    events.push(...dispatched.events);
    if (dispatched.pending && dispatched.invocation) {
      state.pendingEffect = mechanicPendingEffect(
        dispatched.invocation,
        dispatched.pending,
        dispatched.continuations,
      );
      state.pendingEffectResume = {
        phase: "block",
        playerId: defenderPlayerId,
      };
      state.phase = "main";
      state.activePlayer = activePlayer;
    }
    if (whenAttacking?.program.oncePerTurn) {
      state.oncePerTurn.push(whenAttacking.oncePerTurnKey);
    }
  } else if (attackerCard?.cardNumber === "ST33-002") {
    const attackingPlayer = state.players[activePlayer];
    if (attackingPlayer.hand.length > 0) {
      state.pendingEffect = {
        kind: "navy-discard",
        playerId: activePlayer,
        sourceCardNumber: attackerCard.cardNumber,
        sourceInstanceId: attackerCard.instanceId,
        eligibleInstanceIds: attackingPlayer.hand.map(
          (card) => card.instanceId,
        ),
        remaining: 1,
        optional: true,
        after: {
          kind: "opponent-discard",
          targetPlayerId: defenderPlayerId,
        },
        resumePhase: "block",
        resumePlayerId: defenderPlayerId,
      };
      state.phase = "block";
      state.activePlayer = activePlayer;
    }
  } else if (
    (attackerCard?.cardNumber === "ST35-003" ||
      attackerCard?.cardNumber === "OP12-090") &&
    state.players[activePlayer].deck.length >= 2
  ) {
    state.pendingEffect = {
      kind: "st35-attack-cost",
      playerId: activePlayer,
      targetPlayerId: defenderPlayerId,
      sourceCardNumber: attackerCard.cardNumber,
      sourceInstanceId: attackerCard.instanceId,
      eligibleInstanceIds: state.players[defenderPlayerId].board.map(
        (card) => card.instanceId,
      ),
      resumePlayerId: defenderPlayerId,
    };
    state.phase = "block";
    state.activePlayer = activePlayer;
  } else if (
    attackerCard &&
    eligibleWhenAttackingProgram(state, activePlayer, attackerCard)
  ) {
    const { program, oncePerTurnKey } = eligibleWhenAttackingProgram(
      state,
      activePlayer,
      attackerCard,
    )!;
    // Check outer gate failure before dispatch (firing mutates state); a failed gate must not spend [Once Per Turn].
    const effect = program.program.effect;
    const gateFailed =
      effect.kind === "if" &&
      effect.else === undefined &&
      !conditionMatches(
        state,
        { sourcePlayerId: activePlayer, source: attackerCard },
        effect.condition,
        { [SOURCE_BINDING]: [attackerCard.instanceId] },
        db,
      );
    const dispatched = dispatchMechanicInvocations(
      state,
      [
        {
          context: { sourcePlayerId: activePlayer, source: attackerCard },
          program: program.program,
        },
      ],
      db,
    );
    events.push(...dispatched.events);
    if (dispatched.pending && dispatched.invocation) {
      state.pendingEffect = mechanicPendingEffect(
        dispatched.invocation,
        dispatched.pending,
        dispatched.continuations,
      );
      state.pendingEffectResume = {
        phase: "block",
        playerId: defenderPlayerId,
      };
      state.phase = "main";
      state.activePlayer = activePlayer;
      handOverPendingEffect(state);
      if (program.oncePerTurn && !declinedBySkip(program.program.effect)) {
        // Only leading 'you may' defers OPT; 'skip' on a mandatory effect answers an inner 'up to' while the rest still resolves.
        state.oncePerTurn.push(oncePerTurnKey);
      } else if (program.oncePerTurn) {
        // Reuses onOpponentAttackPending so resolve-effect marks the shared [Once Per Turn] key only if the player accepts, not on decline.
        state.activeAttack.onOpponentAttackPending = {
          sourceInstanceId: attackerCard.instanceId,
          oncePerTurnKey,
        };
      }
    } else if (program.oncePerTurn && !gateFailed) {
      state.oncePerTurn.push(oncePerTurnKey);
    }
  } else if (
    attackingCharacter &&
    attackerCard &&
    whenRestedInvocation(state, activePlayer, attackingCharacter)
  ) {
    const dispatched = dispatchMechanicInvocations(
      state,
      [whenRestedInvocation(state, activePlayer, attackingCharacter)!],
      db,
    );
    events.push(...dispatched.events);
    if (dispatched.pending && dispatched.invocation) {
      state.pendingEffect = mechanicPendingEffect(
        dispatched.invocation,
        dispatched.pending,
        dispatched.continuations,
      );
      state.pendingEffectResume = {
        phase: "block",
        playerId: defenderPlayerId,
      };
      state.phase = "main";
      state.activePlayer = activePlayer;
      handOverPendingEffect(state);
    }
  } else if (
    attackerCard?.cardNumber === "ST34-005" &&
    fieldDonCount(state, activePlayer) > 0
  ) {
    const eligibleInstanceIds = state.players[defenderPlayerId].board
      .filter((card) => (db.require(card.cardNumber).power ?? 99_999) <= 2000)
      .map((card) => card.instanceId);
    // Open even with 0 KO targets: 'up to 1' allows paying the DON!!-1 cost for no Character so DON!!-returned watchers still fire.
    state.pendingEffect = {
      kind: "st34-don-minus-ko",
      playerId: activePlayer,
      targetPlayerId: defenderPlayerId,
      sourceCardNumber: attackerCard.cardNumber,
      sourceInstanceId: attackerCard.instanceId,
      eligibleInstanceIds,
      resumePhase: "block",
      resumePlayerId: defenderPlayerId,
    };
    state.phase = "block";
    state.activePlayer = activePlayer;
  } else if (
    attackerCard?.cardNumber === "ST32-003" ||
    attackerCard?.cardNumber === "EB04-026"
  ) {
    const drawn = state.players[activePlayer].deck.shift();
    if (drawn) {
      state.players[activePlayer].hand.push(drawn);
      events.push({ type: "cards-drawn", playerId: activePlayer, count: 1 });
      state.pendingEffect = {
        kind: "draw-trash",
        playerId: activePlayer,
        sourceCardNumber: attackerCard.cardNumber,
        sourceInstanceId: attackerCard.instanceId,
        trashCount: 1,
        resumePhase: "block",
        resumePlayerId: defenderPlayerId,
      };
      state.phase = "block";
      state.activePlayer = activePlayer;
    }
  } else if (attackerCard?.cardNumber === "OP15-036") {
    const eligibleInstanceIds = state.players[defenderPlayerId].board
      .filter((card) => card.rested && effectiveBoardCost(state, card, db) <= 4)
      .map((card) => card.instanceId);
    if (eligibleInstanceIds.length > 0) {
      state.pendingEffect = {
        kind: "ko-character",
        playerId: activePlayer,
        targetPlayerId: defenderPlayerId,
        sourceCardNumber: attackerCard.cardNumber,
        sourceInstanceId: attackerCard.instanceId,
        eligibleInstanceIds,
        resumePhase: "block",
        resumePlayerId: defenderPlayerId,
      };
      state.phase = "block";
      state.activePlayer = activePlayer;
    }
  } else if (reduction && state.players[defenderPlayerId].board.length > 0) {
    state.pendingEffect = {
      kind: "reduce-power",
      playerId: activePlayer,
      targetPlayerId: defenderPlayerId,
      sourceCardNumber: attackerCard!.cardNumber,
      sourceInstanceId: attackerCard!.instanceId,
      amount: reduction.amount,
      expiresAtTurn: reduction.expiresAtTurn,
      remaining: 1,
      resumePhase: "block",
      resumePlayerId: defenderPlayerId,
    };
    state.phase = "block";
    state.activePlayer = activePlayer;
  }
  if (!state.pendingEffect) {
    if (!offerAttackReactions(state, events)) {
      state.phase = "block";
      state.activePlayer = defenderPlayerId;
    }
  }
}

function declinedBySkip(effect: MechanicEffect): boolean {
  if (effect.kind === "optional") return true;
  if (effect.kind === "if")
    return (
      declinedBySkip(effect.then) &&
      (effect.else === undefined || declinedBySkip(effect.else))
    );
  return false;
}
