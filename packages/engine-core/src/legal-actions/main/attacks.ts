import {
  eligibleWhenAttackingProgram,
  pendingDefenseBoost,
} from "../../battle.js";
import {
  actionCardLabel,
  battleForecast,
  battleStake,
  canAttack,
  canBlock,
  counterShortfall,
  hasRush,
  hasRushCharacter,
  leaderInstanceId,
  opponentOf,
} from "../../board.js";
import { conditionMatches, SOURCE_BINDING } from "../../mechanics.js";
import type { BoardCard, GameState } from "../../model.js";
import { currentPower } from "../../queries.js";
import {
  attacksActiveCharacters,
  effectsNegated,
} from "../../static-abilities.js";
import { hasCardType, type CardDatabase } from "@one-piece-sim/cards";
import type { LegalAction, PlayerId } from "@one-piece-sim/protocol";

function donNeededToReach(
  state: GameState,
  playerId: PlayerId,
  attackerInstanceId: string,
  targetInstanceId: string,
  attackPower: number,
  targets: { readonly board: number; readonly effective: number },
  db: CardDatabase,
): { board: number | undefined; effective: number | undefined } {
  const divided = (target: number, from: number, spent: number): number =>
    spent + Math.ceil((target - from) / 1000);
  const answer = (
    target: number,
    reached: number | undefined,
    at: number,
    spent: number,
  ) =>
    attackPower >= target ? undefined : (reached ?? divided(target, at, spent));
  const player = state.players[playerId];
  const isLeader = attackerInstanceId === leaderInstanceId(playerId);
  const card = isLeader
    ? undefined
    : player.board.find(
        (candidate) => candidate.instanceId === attackerInstanceId,
      );
  if (!isLeader && !card) {
    return {
      board: answer(targets.board, undefined, attackPower, 0),
      effective: answer(targets.effective, undefined, attackPower, 0),
    };
  }
  if (attackPower >= targets.effective && attackPower >= targets.board) {
    return { board: undefined, effective: undefined };
  }

  const activeBefore = [...player.activeDon];
  const attachedBefore = isLeader
    ? [...player.leaderAttachedDon]
    : card?.attachedDon
      ? [...card.attachedDon]
      : undefined;
  const attackBefore = state.activeAttack;
  state.activeAttack = {
    attackerPlayerId: playerId,
    defenderPlayerId: opponentOf(playerId),
    attackerInstanceId,
    targetInstanceId,
    battleAttackBonus: 0,
    counterPower: 0,
  };
  let reachedBoard: number | undefined;
  let reachedEffective: number | undefined;
  let power = attackPower;
  let spent = 0;
  try {
    for (let given = 1; given <= activeBefore.length; given += 1) {
      const moved = player.activeDon.pop();
      if (moved === undefined) break;
      if (isLeader) player.leaderAttachedDon.push(moved);
      else card!.attachedDon = [...(card!.attachedDon ?? []), moved];
      power = currentPower(state, playerId, attackerInstanceId, true, db);
      spent = given;
      if (reachedBoard === undefined && power >= targets.board) {
        reachedBoard = given;
      }
      if (reachedEffective === undefined && power >= targets.effective) {
        reachedEffective = given;
      }
      if (reachedBoard !== undefined && reachedEffective !== undefined) break;
    }
  } finally {
    state.activeAttack = attackBefore;
    player.activeDon.length = 0;
    player.activeDon.push(...activeBefore);
    if (isLeader) {
      player.leaderAttachedDon.length = 0;
      player.leaderAttachedDon.push(...attachedBefore!);
    } else if (attachedBefore === undefined) delete card!.attachedDon;
    else card!.attachedDon = attachedBefore;
  }
  return {
    board: answer(targets.board, reachedBoard, power, spent),
    effective: answer(targets.effective, reachedEffective, power, spent),
  };
}

function unspentDonNote(
  activeDon: number,
  attackPower: number,
  targetPower: number,
): string {
  if (activeDon === 0) return "";
  return `; declaring now leaves ${activeDon} active DON!! unspent, and each one given to this attacker first raises the requirement by 1000, to ${counterShortfall(attackPower + activeDon * 1000, targetPower)} if all ${activeDon} go here -- DON!! spread over other attackers raises theirs instead`;
}

// Caller must hold simulated activeAttack and rested attacker on state; only flags single-if clauses with no else.
function whenAttackingInert(
  state: GameState,
  playerId: PlayerId,
  attacker: BoardCard,
  db: CardDatabase,
): boolean {
  if (effectsNegated(state, attacker.instanceId)) return false;
  if ((attacker.attackTaxUntilTurn ?? -1) >= state.turn) return false;
  const eligible = eligibleWhenAttackingProgram(state, playerId, attacker);
  const effect = eligible?.program.program.effect;
  if (effect?.kind !== "if" || effect.else !== undefined) return false;
  const restedBefore = attacker.rested;
  attacker.rested = true;
  try {
    return !conditionMatches(
      state,
      { sourcePlayerId: playerId, source: attacker },
      effect.condition,
      { [SOURCE_BINDING]: [attacker.instanceId] },
      db,
    );
  } finally {
    attacker.rested = restedBefore;
  }
}

export function attackOffers(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): LegalAction[] {
  const player = state.players[playerId];
  const opponent = state.players[opponentOf(playerId)];
  const actions: LegalAction[] = [];
  if (state.turn > 2) {
    const attackers = [
      ...(canAttack(state, playerId, leaderInstanceId(playerId), db)
        ? [leaderInstanceId(playerId)]
        : []),
      ...player.board
        .filter((card) => canAttack(state, playerId, card.instanceId, db))
        .map((card) => card.instanceId),
    ];
    const restedTargets = [
      leaderInstanceId(opponentOf(playerId)),
      ...opponent.board
        .filter((card) => card.rested)
        .map((card) => card.instanceId),
    ];
    const activeTargets = opponent.board
      .filter((card) => !card.rested)
      .map((card) => card.instanceId);
    for (const attackerInstanceId of attackers) {
      const attacker = player.board.find(
        (card) => card.instanceId === attackerInstanceId,
      );
      const attacksActive =
        attackerInstanceId === leaderInstanceId(playerId)
          ? (player.leaderAttacksActiveUntilTurn ?? -1) >= state.turn
          : (attacker?.attacksActiveUntilTurn ?? -1) >= state.turn ||
            (attacker !== undefined &&
              attacksActiveCharacters(state, playerId, attacker, db));
      const targets = attacksActive
        ? [...restedTargets, ...activeTargets]
        : restedTargets;
      const characterRushOnly =
        attacker?.playedTurn === state.turn &&
        !hasRush(state, playerId, attacker, db) &&
        hasRushCharacter(state, playerId, attacker, db);
      const leaderAttackCeiling =
        attackerInstanceId === leaderInstanceId(playerId) &&
        (player.leaderCannotAttackCharactersUntilTurn ?? -1) >= state.turn
          ? (player.leaderCannotAttackCharactersMaxBaseCost ?? 0)
          : undefined;
      // Bandai OP-17 Q&A: OP17-044 bars attacking Leaders too, and with multiple rested copies the attacker may choose any of them.
      const captainJohns = new Set(
        opponent.board
          .filter((card) => card.cardNumber === "OP17-044" && card.rested)
          .map((card) => card.instanceId),
      );
      const captainJohnTaunt =
        captainJohns.size > 0 &&
        hasCardType(opponent.leaderCardNumber, "Rocks Pirates");
      const leadersBarred =
        (player.cannotAttackLeadersUntilTurn ?? -1) >= state.turn;
      for (const targetInstanceId of targets.filter((target) => {
        if (
          leadersBarred &&
          target === leaderInstanceId(opponentOf(playerId))
        ) {
          return false;
        }
        if (captainJohnTaunt) return captainJohns.has(target);
        if (
          characterRushOnly &&
          target === leaderInstanceId(opponentOf(playerId))
        ) {
          return false;
        }
        if (
          leaderAttackCeiling === undefined ||
          target === leaderInstanceId(opponentOf(playerId))
        ) {
          return true;
        }
        const targetCard = opponent.board.find(
          (card) => card.instanceId === target,
        );
        return Boolean(
          targetCard &&
          (db.require(targetCard.cardNumber).cost ?? 0) > leaderAttackCeiling,
        );
      })) {
        const defenderPlayerId = opponentOf(playerId);
        // Temporarily sets state.activeAttack (must restore) so "while attacking" static abilities price the declaration accurately.
        state.activeAttack = {
          attackerPlayerId: playerId,
          defenderPlayerId,
          attackerInstanceId,
          targetInstanceId,
          battleAttackBonus: 0,
          counterPower: 0,
        };
        const attackPower = currentPower(
          state,
          playerId,
          attackerInstanceId,
          true,
          db,
        );
        const attackerCard = player.board.find(
          (card) => card.instanceId === attackerInstanceId,
        );
        const inertWhenAttacking =
          attackerCard !== undefined &&
          whenAttackingInert(state, playerId, attackerCard, db);
        state.activeAttack = null;
        const targetPower = currentPower(
          state,
          defenderPlayerId,
          targetInstanceId,
          false,
          db,
        );
        const attackerIsBlocker = Boolean(
          attackerCard && canBlock(state, playerId, attackerCard, db),
        );
        const attackerIsLeader =
          attackerInstanceId === leaderInstanceId(playerId);
        const pendingDefense = pendingDefenseBoost(
          state,
          defenderPlayerId,
          targetInstanceId,
          attackerInstanceId,
        );
        const pendingTotal = pendingDefense.battle + pendingDefense.turn;
        const effectiveTargetPower = targetPower + pendingTotal;
        const laterTargetPower = targetPower + pendingDefense.turn;
        const donNeeded = donNeededToReach(
          state,
          playerId,
          attackerInstanceId,
          targetInstanceId,
          attackPower,
          { board: targetPower, effective: effectiveTargetPower },
          db,
        );
        const donToReach = donNeeded.effective;
        const donToWinBattle = donNeeded.board;
        actions.push({
          actionId: `r${state.revision}:attack:${attackerInstanceId}:${targetInstanceId}`,
          type: "attack",
          attackerInstanceId,
          targetInstanceId,
          attackPower,
          targetPower,
          effectiveTargetPower,
          counterShortfall: counterShortfall(attackPower, targetPower),
          ...(donToReach === undefined ? {} : { donToReach }),
          ...(donToWinBattle === undefined ? {} : { donToWinBattle }),
          unspentActiveDon: player.activeDon.length,
          attackerIsBlocker,
          attackerIsLeader,
          ...(inertWhenAttacking ? { whenAttackingInert: true as const } : {}),
          summary: `Attack ${actionCardLabel(state, defenderPlayerId, targetInstanceId, false, db)} with ${actionCardLabel(state, playerId, attackerInstanceId, true, db)} (${battleForecast(attackPower, targetPower, battleStake(state, defenderPlayerId, targetInstanceId, { playerId, instanceId: attackerInstanceId }, db))}${pendingTotal > 0 ? `; the defender still holds an unused once-per-turn ability that raises this target to ${effectiveTargetPower}, so ${counterShortfall(attackPower, effectiveTargetPower) === 0 ? "this attack fails outright once it is paid, and paying it costs the defender only 1 card" : `the real requirement is ${counterShortfall(attackPower, effectiveTargetPower)} Counter power${pendingDefense.turn > 0 ? ` and every later attack this turn meets ${laterTargetPower} too` : ", though that ability only lasts for this battle"}`}` : ""}${attackerIsBlocker ? "; declaring rests this Blocker, so it cannot block on the opponent's next turn" : ""}${attackerIsLeader ? "; the Leader can never block and is a legal target whether rested or active, so declaring here costs nothing beyond the attack itself" : ""}${donToReach === undefined ? unspentDonNote(player.activeDon.length, attackPower, targetPower) : donToReach <= player.activeDon.length ? `; giving this attacker ${donToReach} of your ${player.activeDon.length} active DON!! first would raise it into range` : `; no amount of your ${player.activeDon.length} active DON!! reaches this target, which needs ${donToReach}`})`,
        });
      }
    }
  }
  return actions;
}
