import {
  applyAction,
  currentPower,
  getLegalActions,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import { cards } from "@one-piece-sim/cards";
import type { LegalAction, PlayerId } from "@one-piece-sim/protocol";
import { engineCardNumber, importPosition } from "./position.js";
import type { SimStep, TableSnapshot } from "./snapshot.js";
import { inverseMap } from "./decide-value.js";

export type EffectStep = Extract<SimStep, { kind: "effect" }>;

export interface Replay {
  state: GameState;
  action: LegalAction;
  simIds: Map<string, string>;
  seat: PlayerId;
  snapshotTurn: number;
  deck: { leader: string; cards: Record<string, number> };
}

export interface InEffect {
  state: GameState;
  simIds: Map<string, string>;
  seat: PlayerId;
  snapshotTurn: number;
  deck: Replay["deck"];
}

export interface LastPaidCost {
  turn: number;
  source: string;
  cards: readonly string[];
}

export function placeRevealedOnDeck(
  state: GameState,
  seat: PlayerId,
  simIds: Map<string, string>,
  revealedList: readonly { id: string; cardNumber: string }[],
): boolean {
  const deck = state.players[seat].deck;
  for (const [index, revealed] of revealedList.entries()) {
    let number: string;
    try {
      number = engineCardNumber(revealed.cardNumber);
    } catch {
      return false;
    }
    const at = deck.findIndex(
      (card, position) => position >= index && card.cardNumber === number,
    );
    if (at < 0) return false;
    [deck[index], deck[at]] = [deck[at]!, deck[index]!];
    simIds.set(deck[index].instanceId, revealed.id);
  }
  return true;
}

export function reconstructOpponentAttackReaction(
  snapshot: TableSnapshot,
  step: EffectStep,
  lastPaidCost: LastPaidCost | undefined,
): InEffect | undefined {
  const battle = step.battle;
  if (!battle || !step.source) return undefined;
  try {
    const { state, simIds, ownDeck } = importPosition({
      ...snapshot,
      step: { kind: "main" },
    });
    const engineOf = inverseMap(simIds);
    const attackerPlayer = snapshot.turnPlayer;
    const defenderPlayer = snapshot.seat;
    const attackerId = engineOf.get(battle.attacker);
    const targetId = engineOf.get(battle.target);
    const sourceId = engineOf.get(step.source);
    if (!attackerId || !targetId || !sourceId) return undefined;

    if (attackerId === `${attackerPlayer}-leader`) {
      state.players[attackerPlayer].leaderRested = false;
    } else {
      const attackerCard = state.players[attackerPlayer].board.find(
        (c) => c.instanceId === attackerId,
      );
      if (attackerCard) {
        attackerCard.rested = false;
        attackerCard.playedTurn = state.turn - 1;
        delete attackerCard.cannotAttackUntilTurn;
      }
    }
    if (targetId !== `${defenderPlayer}-leader`) {
      const targetCard = state.players[defenderPlayer].board.find(
        (c) => c.instanceId === targetId,
      );
      if (targetCard && !targetCard.rested) {
        if (attackerId === `${attackerPlayer}-leader`) {
          state.players[attackerPlayer].leaderAttacksActiveUntilTurn =
            state.turn;
        } else {
          const attackerCard = state.players[attackerPlayer].board.find(
            (c) => c.instanceId === attackerId,
          );
          if (attackerCard) attackerCard.attacksActiveUntilTurn = state.turn;
        }
      }
    }

    // Clear sourceId from oncePerTurn and mark other defender sources spent so replay opens sourceId directly without order-reactions collision.
    state.oncePerTurn = state.oncePerTurn.filter(
      (key) =>
        key !==
          `${state.turn}:${defenderPlayer}:${sourceId}:on-opponent-attack` &&
        key !== `${state.turn}:${defenderPlayer}:${sourceId}:leader-watcher`,
    );
    const defenderStage = state.players[defenderPlayer].stage;
    for (const candidate of [
      `${defenderPlayer}-leader`,
      ...state.players[defenderPlayer].board.map((c) => c.instanceId),
      ...(defenderStage ? [defenderStage.instanceId] : []),
    ]) {
      if (candidate !== sourceId) {
        state.oncePerTurn.push(
          `${state.turn}:${defenderPlayer}:${candidate}:on-opponent-attack`,
          `${state.turn}:${defenderPlayer}:${candidate}:leader-watcher`,
        );
      }
    }

    const bonus =
      battle.attackPower - currentPower(state, attackerPlayer, attackerId);
    if (bonus !== 0) {
      const mod = {
        amount: bonus,
        expiresAtTurn: state.turn,
        battleScoped: true as const,
      };
      if (attackerId === `${attackerPlayer}-leader`) {
        state.players[attackerPlayer].leaderPowerModifiers.push(mod);
      } else {
        const attackerCard = state.players[attackerPlayer].board.find(
          (c) => c.instanceId === attackerId,
        );
        if (attackerCard) {
          attackerCard.powerModifiers = [
            ...(attackerCard.powerModifiers ?? []),
            mod,
          ];
        }
      }
    }

    // Re-apply step.battle.counterPower to the defender: tableSnapshot strips it from field power, so importPosition otherwise sees base power.
    const counterPower = battle.counterPower ?? 0;
    if (counterPower > 0) {
      const counterMod = {
        amount: counterPower,
        expiresAtTurn: state.turn,
        battleScoped: true as const,
      };
      if (targetId === `${defenderPlayer}-leader`) {
        state.players[defenderPlayer].leaderPowerModifiers.push(counterMod);
      } else {
        const targetCard = state.players[defenderPlayer].board.find(
          (c) => c.instanceId === targetId,
        );
        if (targetCard) {
          targetCard.powerModifiers = [
            ...(targetCard.powerModifiers ?? []),
            counterMod,
          ];
        }
      }
    }

    const paidCostIds: string[] = [];
    if (
      step.prompt === "target" &&
      lastPaidCost &&
      lastPaidCost.turn === snapshot.turn &&
      lastPaidCost.source === step.source
    ) {
      const defender = state.players[defenderPlayer];
      for (const simCardId of lastPaidCost.cards) {
        const eid = engineOf.get(simCardId);
        if (!eid) continue;
        const trashIdx = defender.trash.findIndex((c) => c.instanceId === eid);
        if (trashIdx >= 0) {
          const [restored] = defender.trash.splice(trashIdx, 1);
          if (restored) {
            defender.hand.push(restored);
            paidCostIds.push(eid);
          }
        }
      }
    }

    const attackAction = getLegalActions(state, attackerPlayer).find(
      (a) =>
        a.type === "attack" &&
        a.attackerInstanceId === attackerId &&
        a.targetInstanceId === targetId,
    );
    if (!attackAction) return undefined;
    let current = applyAction(state, {
      ...attackAction,
      revision: state.revision,
    }).state;

    for (
      let guard = 0;
      guard < 6 && current.activePlayer !== defenderPlayer;
      guard++
    ) {
      const attackerActions = getLegalActions(current, current.activePlayer);
      const skipOrPass =
        attackerActions.find(
          (a) =>
            a.type === "resolve-effect" &&
            (a.option.kind === "skip" ||
              (a.option.kind === "confirm" && a.option.choice === "done")),
        ) ?? attackerActions[0];
      if (!skipOrPass) break;
      current = applyAction(current, {
        ...skipOrPass,
        revision: current.revision,
      }).state;
    }

    if (paidCostIds.length > 0 && current.activePlayer === defenderPlayer) {
      const remainingCost = [...paidCostIds];
      for (let guard = 0; guard < 6; guard++) {
        const acts = observe(current, defenderPlayer).legalActions;
        const applyOpt = acts.find(
          (a) =>
            a.type === "resolve-effect" &&
            a.option.kind === "confirm" &&
            a.option.choice !== "done",
        );
        if (applyOpt) {
          current = applyAction(current, {
            ...applyOpt,
            revision: current.revision,
          }).state;
          continue;
        }
        if (remainingCost.length === 0) break;
        const nextCostId = remainingCost[0]!;
        const costAct = acts.find(
          (a) =>
            a.type === "resolve-effect" &&
            a.option.kind === "card" &&
            a.option.card.instanceId === nextCostId,
        );
        if (!costAct) break;
        remainingCost.shift();
        current = applyAction(current, {
          ...costAct,
          revision: current.revision,
        }).state;
      }
    }

    const defenderOffers = observe(current, defenderPlayer).legalActions;
    if (
      !defenderOffers.some(
        (a) => a.type === "resolve-effect" || a.type === "resolve-trigger",
      )
    ) {
      return undefined;
    }
    const leader = snapshot.players[defenderPlayer].leader.cardNumber;
    return {
      state: current,
      simIds,
      seat: defenderPlayer,
      snapshotTurn: snapshot.turn,
      deck: { leader, cards: ownDeck },
    };
  } catch {
    return undefined;
  }
}

export function reconstructCardEffect(
  snapshot: TableSnapshot,
  step: EffectStep,
): InEffect | undefined {
  if (!step.source || !step.sourceCard) return undefined;
  try {
    const { state, simIds, ownDeck } = importPosition({
      ...snapshot,
      step: { kind: "main" },
    });
    const casterPlayer = snapshot.turnPlayer;
    const mySeat = snapshot.seat;
    const engineOf = inverseMap(simIds);
    const sourceId = engineOf.get(step.source);
    if (!sourceId) return undefined;

    const caster = state.players[casterPlayer];
    const boardIdx = caster.board.findIndex((c) => c.instanceId === sourceId);
    if (boardIdx < 0) return undefined;
    if (
      casterPlayer === mySeat &&
      caster.board[boardIdx]!.playedTurn !== state.turn
    ) {
      return undefined;
    }
    const [onBoard] = caster.board.splice(boardIdx, 1);
    if (!onBoard) return undefined;
    caster.hand.push({
      instanceId: onBoard.instanceId,
      cardNumber: onBoard.cardNumber,
    });

    const printedCost = cards.get(onBoard.cardNumber)?.cost ?? 0;
    let borrowedFromDonDeck = 0;
    while (
      caster.activeDon.length < printedCost &&
      caster.restedDon.length > 0
    ) {
      caster.activeDon.push(caster.restedDon.pop()!);
    }
    while (caster.activeDon.length < printedCost && caster.donDeck.length > 0) {
      caster.activeDon.push(caster.donDeck.pop()!);
      borrowedFromDonDeck += 1;
    }

    const playAction = getLegalActions(state, casterPlayer).find(
      (a) => a.type === "play-card" && a.cardInstanceId === sourceId,
    );
    if (!playAction) return undefined;
    let current = applyAction(state, {
      ...playAction,
      revision: state.revision,
    }).state;
    while (
      borrowedFromDonDeck > 0 &&
      current.players[casterPlayer].restedDon.length > 0
    ) {
      current.players[casterPlayer].donDeck.push(
        current.players[casterPlayer].restedDon.pop()!,
      );
      borrowedFromDonDeck -= 1;
    }

    for (let guard = 0; guard < 4 && current.activePlayer !== mySeat; guard++) {
      const oppActs = getLegalActions(current, current.activePlayer);
      const nextAct =
        oppActs.find(
          (a) =>
            a.type === "resolve-effect" &&
            (a.option.kind === "confirm" || a.option.kind === "skip"),
        ) ?? oppActs[0];
      if (!nextAct) break;
      current = applyAction(current, {
        ...nextAct,
        revision: current.revision,
      }).state;
    }

    const myOffers = observe(current, mySeat).legalActions;
    if (
      !myOffers.some(
        (a) => a.type === "resolve-effect" || a.type === "resolve-trigger",
      )
    ) {
      return undefined;
    }
    const leader = snapshot.players[mySeat].leader.cardNumber;
    return {
      state: current,
      simIds,
      seat: mySeat,
      snapshotTurn: snapshot.turn,
      deck: { leader, cards: ownDeck },
    };
  } catch {
    return undefined;
  }
}
