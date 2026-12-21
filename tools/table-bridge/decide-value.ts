import {
  currentPower,
  type BoardCard,
  type CardInstance,
  type GameState,
} from "@one-piece-sim/engine-core";
import type { PlayerId } from "@one-piece-sim/protocol";
import { engineCardNumber, importPosition, other } from "./position.js";
import type { TableSnapshot } from "./snapshot.js";
import type { Decision } from "./decide-core.js";
import type { EffectStep, Replay } from "./decide-reconstruct.js";

export type ScoreStatesFn = (
  states: readonly GameState[],
  seat: PlayerId,
  deck: Replay["deck"],
  sourceCardNumber: string,
) => Promise<number[]>;

export function inverseMap(
  simIds: ReadonlyMap<string, string>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const [engineId, simId] of simIds) out.set(simId, engineId);
  return out;
}

export async function decideByValue(
  snapshot: TableSnapshot,
  step: EffectStep,
  scoreStates: ScoreStatesFn,
): Promise<Decision | undefined> {
  let imported: ReturnType<typeof importPosition>;
  try {
    imported = importPosition({ ...snapshot, step: { kind: "main" } });
  } catch {
    return undefined;
  }
  const { state, simIds, ownDeck } = imported;
  const seat = snapshot.seat;
  const leader = snapshot.players[seat].leader.cardNumber;
  const deck = { leader, cards: ownDeck };
  const engineOf = inverseMap(simIds);

  if (step.prompt === "mode" && step.modes && step.modes.length > 0) {
    const available = step.modes
      .map((mode, idx) => ({ ...mode, idx }))
      .filter((mode) => mode.available);
    if (available.length === 0) return undefined;
    if (available.length === 1) {
      return {
        move: { kind: "choose", cards: [], modeIndex: available[0]!.idx },
        summary: `evaluated mode ${available[0]!.idx}`,
        offered: available.map((m) => m.text),
      };
    }
    const states: GameState[] = [];
    for (const mode of available) {
      const next = structuredClone(state);
      await applyApproximateMode(
        next,
        simIds,
        seat,
        deck,
        mode.text,
        scoreStates,
      );
      states.push(next);
    }
    const values = await scoreStates(
      states,
      seat,
      deck,
      step.sourceCard ?? leader,
    );
    let best = 0;
    for (let i = 1; i < values.length; i++) {
      if (values[i]! > values[best]!) best = i;
    }
    const bestVal = values[best];
    return {
      move: { kind: "choose", cards: [], modeIndex: available[best]!.idx },
      summary: `evaluated mode: ${available[best]!.text}`,
      ...(bestVal === undefined ? {} : { value: bestVal }),
      offered: available.map((m) => m.text),
    };
  }

  if (step.prompt === "replacement" && step.replacement) {
    const rep = step.replacement;
    const targetEngineId = engineOf.get(rep.target);
    if (!targetEngineId) return undefined;

    const declined = structuredClone(state);
    removeBoardCard(declined, seat, targetEngineId, rep.removal ?? "trash");

    if (rep.costKind === "trashFromHand") {
      if (step.candidates.length < rep.count) {
        return {
          move: { kind: "choose", cards: [], decline: true },
          summary: "evaluated replacement: insufficient cards to pay",
          offered: ["decline"],
        };
      }
      const costCards = await pickCardsToSpendByValue(
        scoreStates,
        state,
        simIds,
        seat,
        deck,
        step.candidates,
        rep.count,
      );
      const saved = structuredClone(state);
      for (const simId of costCards) {
        const eid = engineOf.get(simId);
        if (eid) moveHandCardToTrash(saved, seat, eid);
      }
      const [vDecline, vSave] = await scoreStates(
        [declined, saved],
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      if ((vSave ?? -2) > (vDecline ?? -2)) {
        return {
          move: { kind: "choose", cards: costCards },
          summary: `evaluated replacement: save ${rep.target}`,
          ...(vSave === undefined ? {} : { value: vSave }),
          offered: ["save", "decline"],
        };
      }
      return {
        move: { kind: "choose", cards: [], decline: true },
        summary: `evaluated replacement: let ${rep.target} leave`,
        ...(vDecline === undefined ? {} : { value: vDecline }),
        offered: ["save", "decline"],
      };
    }

    if (rep.costKind === "trashToDeck") {
      if (step.candidates.length < rep.count) {
        return {
          move: { kind: "choose", cards: [], decline: true },
          summary: "evaluated replacement: insufficient trash cards",
          offered: ["decline"],
        };
      }
      const chosen = step.candidates.slice(0, rep.count);
      const saved = structuredClone(state);
      for (const simId of chosen) {
        const eid = engineOf.get(simId);
        const idx = saved.players[seat].trash.findIndex(
          (c) => c.instanceId === eid,
        );
        if (idx >= 0) {
          const [moved] = saved.players[seat].trash.splice(idx, 1);
          if (moved) saved.players[seat].deck.push(moved);
        }
      }
      const [vDecline, vSave] = await scoreStates(
        [declined, saved],
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      return (vSave ?? -2) >= (vDecline ?? -2)
        ? {
            move: { kind: "choose", cards: chosen },
            summary: `evaluated replacement: save ${rep.target}`,
            ...(vSave === undefined ? {} : { value: vSave }),
            offered: ["save", "decline"],
          }
        : {
            move: { kind: "choose", cards: [], decline: true },
            summary: `evaluated replacement: let ${rep.target} leave`,
            ...(vDecline === undefined ? {} : { value: vDecline }),
            offered: ["save", "decline"],
          };
    }
  }

  if (
    (step.prompt === "discard" || step.prompt === "cost") &&
    step.candidates.length > 0
  ) {
    const count = Math.max(step.min ?? 1, 1);
    if (step.candidates.length < count) {
      return step.optional
        ? {
            move: { kind: "choose", cards: [], decline: true },
            summary: "evaluated cost: cannot pay required count",
            offered: ["decline"],
          }
        : undefined;
    }
    const chosen = await pickCardsToSpendByValue(
      scoreStates,
      state,
      simIds,
      seat,
      deck,
      step.candidates,
      count,
    );
    return {
      move: { kind: "choose", cards: chosen },
      summary: `evaluated ${step.prompt}: ${chosen.join(", ")}`,
      offered: step.candidates,
    };
  }

  if (step.prompt === "search" && step.candidates.length === 0) {
    return {
      move: { kind: "choose", cards: [], decline: step.optional !== false },
      summary: "evaluated search: none",
      offered: ["none"],
    };
  }

  if (step.prompt === "search" && step.candidates.length > 0) {
    const count = Math.min(Math.max(1, step.remaining), step.candidates.length);
    const revealedById = new Map(
      step.revealed.map((card) => [card.id, card.cardNumber]),
    );
    for (const side of [snapshot.players.p1, snapshot.players.p2]) {
      for (const card of side.trash) revealedById.set(card.id, card.cardNumber);
    }
    const chosen: string[] = [];
    let current = structuredClone(state);
    for (let pickIdx = 0; pickIdx < count; pickIdx++) {
      const pool = step.candidates.filter(
        (id) => !chosen.includes(id) && revealedById.has(id),
      );
      if (pool.length === 0) break;
      const states: GameState[] = [];
      for (const id of pool) {
        const next = structuredClone(current);
        const cardNumber = engineCardNumber(revealedById.get(id)!);
        next.players[seat].hand.push({
          instanceId: `${seat}-eval-${pickIdx}-${id}`,
          cardNumber,
        });
        states.push(next);
      }
      const includeNone =
        step.optional !== false && chosen.length >= (step.min ?? 0);
      if (includeNone) states.push(structuredClone(current));
      const values = await scoreStates(
        states,
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      let best = 0;
      for (let i = 1; i < values.length; i++) {
        if (values[i]! > values[best]!) best = i;
      }
      if (includeNone && best === pool.length) break;
      chosen.push(pool[best]!);
      current = states[best]!;
    }
    return {
      move:
        chosen.length > 0
          ? { kind: "choose", cards: chosen }
          : { kind: "choose", cards: [], decline: step.optional !== false },
      summary: `evaluated search: ${chosen.join(", ") || "none"}`,
      offered: step.candidates,
    };
  }

  if (step.prompt === "play" && step.candidates.length > 0) {
    const cardNumberOf = new Map<string, string>();
    const ownSide = snapshot.players[seat];
    if (Array.isArray(ownSide.hand)) {
      for (const c of ownSide.hand) cardNumberOf.set(c.id, c.cardNumber);
    }
    for (const c of ownSide.trash) cardNumberOf.set(c.id, c.cardNumber);
    for (const c of step.revealed) cardNumberOf.set(c.id, c.cardNumber);

    const pool = step.candidates.filter((id) => cardNumberOf.has(id));
    if (pool.length > 0) {
      const states: GameState[] = [];
      for (const id of pool) {
        const next = structuredClone(state);
        const eid = engineOf.get(id);
        if (eid) {
          next.players[seat].hand = next.players[seat].hand.filter(
            (c) => c.instanceId !== eid,
          );
          next.players[seat].trash = next.players[seat].trash.filter(
            (c) => c.instanceId !== eid,
          );
        }
        if (next.players[seat].board.length >= 5) {
          next.players[seat].board.sort(
            (a, b) =>
              currentPower(next, seat, a.instanceId) -
              currentPower(next, seat, b.instanceId),
          );
          const removed = next.players[seat].board.shift();
          if (removed) {
            next.players[seat].trash.push({
              instanceId: removed.instanceId,
              cardNumber: removed.cardNumber,
            });
          }
        }
        next.players[seat].board.push({
          instanceId: eid ?? `${seat}-eval-play-${id}`,
          cardNumber: engineCardNumber(cardNumberOf.get(id)!),
          rested: false,
          playedTurn: next.turn,
          attachedDon: [],
        });
        states.push(next);
      }
      const includeNone = step.optional !== false && (step.min ?? 0) === 0;
      if (includeNone) states.push(structuredClone(state));
      const values = await scoreStates(
        states,
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      let best = 0;
      for (let i = 1; i < values.length; i++) {
        if (values[i]! > values[best]!) best = i;
      }
      const bestVal = values[best];
      if (includeNone && best === pool.length) {
        return {
          move: { kind: "choose", cards: [], decline: true },
          summary: "evaluated play: decline",
          ...(bestVal === undefined ? {} : { value: bestVal }),
          offered: pool,
        };
      }
      return {
        move: { kind: "choose", cards: [pool[best]!] },
        summary: `evaluated play: ${pool[best]!}`,
        ...(bestVal === undefined ? {} : { value: bestVal }),
        offered: pool,
      };
    }
  }

  if (step.prompt === "play-room" && step.candidates.length > 0) {
    if (step.candidates.length === 1) {
      return {
        move: { kind: "choose", cards: [step.candidates[0]!] },
        summary: `evaluated play-room: ${step.candidates[0]!}`,
        offered: step.candidates,
      };
    }
    const states: GameState[] = [];
    for (const id of step.candidates) {
      const next = structuredClone(state);
      const eid = engineOf.get(id);
      if (eid) removeBoardCard(next, seat, eid, "trash");
      if (step.playRoomCard) {
        const incomingEid = engineOf.get(step.playRoomCard.id);
        if (incomingEid) {
          next.players[seat].hand = next.players[seat].hand.filter(
            (c) => c.instanceId !== incomingEid,
          );
          next.players[seat].trash = next.players[seat].trash.filter(
            (c) => c.instanceId !== incomingEid,
          );
        }
        next.players[seat].board.push({
          instanceId:
            incomingEid ?? `${seat}-eval-playroom-${step.playRoomCard.id}`,
          cardNumber: engineCardNumber(step.playRoomCard.cardNumber),
          rested: step.playRoomRested === true,
          playedTurn: next.turn,
          attachedDon: [],
        });
      }
      states.push(next);
    }
    const values = await scoreStates(
      states,
      seat,
      deck,
      step.sourceCard ?? leader,
    );
    let best = 0;
    for (let i = 1; i < values.length; i++) {
      if (values[i]! > values[best]!) best = i;
    }
    const bestVal = values[best];
    return {
      move: { kind: "choose", cards: [step.candidates[best]!] },
      summary: `evaluated play-room: ${step.candidates[best]!}`,
      ...(bestVal === undefined ? {} : { value: bestVal }),
      offered: step.candidates,
    };
  }

  if (
    step.verbs?.some((v) => v.kind === "damageReplacement") &&
    step.candidates.length > 0
  ) {
    const states: GameState[] = [];
    const labels: string[] = [];
    for (const id of step.candidates) {
      const next = structuredClone(state);
      const eid = engineOf.get(id);
      if (eid) removeBoardCard(next, seat, eid, "trash");
      states.push(next);
      labels.push(id);
    }
    const canTakeDamage = state.players[seat].life.length > 0;
    if (canTakeDamage) {
      const takeDamage = structuredClone(state);
      const topLife = takeDamage.players[seat].life.shift();
      if (topLife) {
        takeDamage.players[seat].hand.push({
          instanceId: topLife.instanceId,
          cardNumber: topLife.cardNumber,
        });
      }
      states.push(takeDamage);
      labels.push("decline");
    }
    const values = await scoreStates(
      states,
      seat,
      deck,
      step.sourceCard ?? leader,
    );
    let best = 0;
    for (let i = 1; i < values.length; i++) {
      if (values[i]! > values[best]!) best = i;
    }
    const bestVal = values[best];
    if (canTakeDamage && best === step.candidates.length) {
      return {
        move: { kind: "choose", cards: [], decline: true },
        summary: "evaluated damage replacement: take Life damage",
        ...(bestVal === undefined ? {} : { value: bestVal }),
        offered: labels,
      };
    }
    return {
      move: { kind: "choose", cards: [step.candidates[best]!] },
      summary: `evaluated damage replacement: ${step.candidates[best]!}`,
      ...(bestVal === undefined ? {} : { value: bestVal }),
      offered: labels,
    };
  }

  if (step.prompt === "don-count") {
    const minCount = Math.max(0, step.min ?? 0);
    const maxCount = Math.max(minCount, step.remaining);
    const isDeckToLife = step.verbs?.some((v) => v.kind === "deckToLife");
    const isGiveDon = step.verbs?.some((v) => v.kind === "giveDon");
    if (isDeckToLife || isGiveDon) {
      const targetEngineId =
        (step.candidates[0] ? engineOf.get(step.candidates[0]) : undefined) ??
        `${seat}-leader`;
      const states: GameState[] = [];
      const counts: number[] = [];
      for (let count = minCount; count <= maxCount; count++) {
        const next = structuredClone(state);
        if (isDeckToLife) {
          const taken = next.players[seat].deck.splice(0, count);
          for (const card of taken) {
            next.players[seat].life.unshift({
              instanceId: card.instanceId,
              cardNumber: card.cardNumber,
              faceUp: false,
            });
          }
        } else if (count > 0) {
          applyVerbsToTarget(next, seat, targetEngineId, [
            { kind: "giveDon", amount: count },
          ]);
        }
        states.push(next);
        counts.push(count);
      }
      const values = await scoreStates(
        states,
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      let best = 0;
      for (let i = 1; i < values.length; i++) {
        if (values[i]! > values[best]!) best = i;
      }
      const chosenCount = counts[best]!;
      const bestVal = values[best];
      return {
        move: {
          kind: "choose",
          cards: [],
          count: chosenCount,
          ...(chosenCount === 0 && minCount === 0 ? { decline: true } : {}),
        },
        summary: `evaluated count: ${chosenCount}`,
        ...(bestVal === undefined ? {} : { value: bestVal }),
        offered: counts.map(String),
      };
    }
  }

  if (step.prompt === "don-return") {
    const options: {
      pool: "rested" | "active" | "attached";
      hostSimId?: string;
      label: string;
      state: GameState;
    }[] = [];
    if (state.players[seat].restedDon.length > 0) {
      const next = structuredClone(state);
      const removed = next.players[seat].restedDon.pop();
      if (removed) next.players[seat].donDeck.push(removed);
      options.push({ pool: "rested", label: "rested", state: next });
    }
    if (state.players[seat].activeDon.length > 0) {
      const next = structuredClone(state);
      const removed = next.players[seat].activeDon.pop();
      if (removed) next.players[seat].donDeck.push(removed);
      options.push({ pool: "active", label: "active", state: next });
    }
    for (const simId of step.candidates) {
      const eid = engineOf.get(simId);
      if (!eid) continue;
      if (
        eid === `${seat}-leader` &&
        state.players[seat].leaderAttachedDon.length > 0
      ) {
        const next = structuredClone(state);
        const removed = next.players[seat].leaderAttachedDon.pop();
        if (removed) next.players[seat].donDeck.push(removed);
        options.push({
          pool: "attached",
          hostSimId: simId,
          label: `attached:${simId}`,
          state: next,
        });
      } else {
        const card = state.players[seat].board.find(
          (c) => c.instanceId === eid && (c.attachedDon?.length ?? 0) > 0,
        );
        if (card) {
          const next = structuredClone(state);
          const nextCard = next.players[seat].board.find(
            (c) => c.instanceId === eid,
          );
          const removed = nextCard?.attachedDon?.pop();
          if (removed) next.players[seat].donDeck.push(removed);
          options.push({
            pool: "attached",
            hostSimId: simId,
            label: `attached:${simId}`,
            state: next,
          });
        }
      }
    }
    if (options.length > 0) {
      const values = await scoreStates(
        options.map((o) => o.state),
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      let best = 0;
      for (let i = 1; i < values.length; i++) {
        if (values[i]! > values[best]!) best = i;
      }
      const pick = options[best]!;
      const bestVal = values[best];
      return {
        move: {
          kind: "choose",
          cards: pick.hostSimId ? [pick.hostSimId] : [],
          donPool: pick.pool,
        },
        summary: `evaluated don-return: ${pick.label}`,
        ...(bestVal === undefined ? {} : { value: bestVal }),
        offered: options.map((o) => o.label),
      };
    }
  }

  if (
    (step.prompt === "target" || step.prompt === undefined) &&
    step.candidates.length > 0 &&
    step.verbs &&
    step.verbs.length > 0
  ) {
    if (
      step.battle &&
      snapshot.turnPlayer !== snapshot.seat &&
      step.verbs.every((v) => v.kind === "power" && (v.amount ?? 0) > 0) &&
      step.candidates.includes(step.battle.target)
    ) {
      return {
        move: { kind: "choose", cards: [step.battle.target] },
        summary: `evaluated target: ${step.battle.target}`,
        offered: step.candidates,
      };
    }
    const targetMax = Math.min(
      Math.max(1, step.remaining),
      step.candidates.length,
    );
    const minNeeded = step.min ?? 0;
    const isHostile = step.verbs.every(
      (v) =>
        v.kind === "ko" ||
        v.kind === "trash" ||
        v.kind === "toHand" ||
        v.kind === "toDeckBottom" ||
        v.kind === "rest" ||
        (v.kind === "power" && (v.amount ?? 0) < 0) ||
        (v.kind === "cost" && (v.amount ?? 0) < 0),
    );
    const isRestOnly = step.verbs.every((v) => v.kind === "rest");
    const isMidBattlePowerDebuff =
      Boolean(step.battle) &&
      snapshot.turnPlayer !== snapshot.seat &&
      step.verbs.every((v) => v.kind === "power" && (v.amount ?? 0) < 0);
    const isRestedDonGift = step.verbs.every((v) => v.kind === "giveDon");
    const oppSide = snapshot.players[seat === "p1" ? "p2" : "p1"];
    const oppIds = new Set<string>([
      oppSide.leader.id,
      ...oppSide.characters.map((c) => c.id),
      ...(oppSide.stage ? [oppSide.stage.id] : []),
    ]);
    const isAlreadyRested = (id: string): boolean =>
      (oppSide.leader.id === id && oppSide.leader.rested) ||
      oppSide.characters.some((c) => c.id === id && c.rested);
    const isLiveBattleThreat = (id: string): boolean =>
      id === step.battle?.attacker || !isAlreadyRested(id);
    const chosen: string[] = [];
    let current = structuredClone(state);
    for (let pickIdx = 0; pickIdx < targetMax; pickIdx++) {
      const rawPool = step.candidates.filter((id) => !chosen.includes(id));
      if (rawPool.length === 0) break;
      const rawOppPool = isHostile
        ? rawPool.filter((id) => oppIds.has(id))
        : [];
      const oppPool =
        isRestOnly && rawOppPool.some((id) => !isAlreadyRested(id))
          ? rawOppPool.filter((id) => !isAlreadyRested(id))
          : isMidBattlePowerDebuff &&
              rawOppPool.some((id) => isLiveBattleThreat(id))
            ? rawOppPool.filter((id) => isLiveBattleThreat(id))
            : rawOppPool;
      const ownPool = isRestedDonGift
        ? rawPool.filter((id) => !oppIds.has(id))
        : [];
      const pool =
        oppPool.length > 0 ? oppPool : ownPool.length > 0 ? ownPool : rawPool;
      const states: GameState[] = [];
      const currentEngineOf = inverseMap(simIds);
      for (const id of pool) {
        const next = structuredClone(current);
        const eid = currentEngineOf.get(id);
        if (eid) applyVerbsToTarget(next, seat, eid, step.verbs);
        states.push(next);
      }
      const mustHitEnemy =
        isHostile && oppPool.length > 0 && chosen.length === 0;
      const mustAttachRestedDon =
        isRestedDonGift &&
        ownPool.length > 0 &&
        current.players[seat].restedDon.length > 0;
      const canStop =
        !mustHitEnemy &&
        !mustAttachRestedDon &&
        (step.optional !== false || minNeeded === 0) &&
        chosen.length >= minNeeded;
      if (canStop) states.push(structuredClone(current));
      const values = await scoreStates(
        states,
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      let best = 0;
      for (let i = 1; i < values.length; i++) {
        if (values[i]! > values[best]!) best = i;
      }
      if (canStop && best === pool.length) break;
      chosen.push(pool[best]!);
      current = states[best]!;
    }
    return {
      move:
        chosen.length > 0
          ? { kind: "choose", cards: chosen }
          : { kind: "choose", cards: [], decline: minNeeded === 0 },
      summary: `evaluated target: ${chosen.join(", ") || "none"}`,
      offered: step.candidates,
    };
  }

  if (step.prompt === "order" && step.candidates.length > 0) {
    if (step.revealed.length > 0) {
      const withTop = structuredClone(state);
      for (const rev of step.revealed) {
        withTop.players[seat].hand.push({
          instanceId: `${seat}-eval-scry-${rev.id}`,
          cardNumber: engineCardNumber(rev.cardNumber),
        });
      }
      const withUnknown = structuredClone(state);
      const fillers = withUnknown.players[seat].deck.slice(
        0,
        step.revealed.length,
      );
      withUnknown.players[seat].hand.push(...fillers);
      const [vKeepTop, vBottom] = await scoreStates(
        [withTop, withUnknown],
        seat,
        deck,
        step.sourceCard ?? leader,
      );
      const position = (vKeepTop ?? 0) >= (vBottom ?? 0) ? "top" : "bottom";
      return {
        move: { kind: "choose", cards: [...step.candidates], position },
        summary: `evaluated order: ${position}`,
        offered: ["top", "bottom"],
      };
    }
    return {
      move: { kind: "choose", cards: [...step.candidates] },
      summary: "evaluated order",
      offered: step.candidates,
    };
  }

  if (step.prompt === "position") {
    const cardId = step.candidates[0];
    const ownSide = snapshot.players[seat];
    const knownCardNumber =
      (cardId && Array.isArray(ownSide.hand)
        ? ownSide.hand.find((c) => c.id === cardId)?.cardNumber
        : undefined) ??
      (cardId
        ? ownSide.trash.find((c) => c.id === cardId)?.cardNumber
        : undefined) ??
      (cardId
        ? step.revealed.find((c) => c.id === cardId)?.cardNumber
        : undefined);
    const topState = structuredClone(state);
    const bottomState = structuredClone(state);
    if (knownCardNumber) {
      const number = engineCardNumber(knownCardNumber);
      topState.players[seat].life.unshift({
        instanceId: `${seat}-eval-pos-top`,
        cardNumber: number,
        faceUp: true,
      });
      bottomState.players[seat].life.push({
        instanceId: `${seat}-eval-pos-bottom`,
        cardNumber: number,
        faceUp: true,
      });
    }
    const [vTop, vBottom] = await scoreStates(
      [topState, bottomState],
      seat,
      deck,
      step.sourceCard ?? leader,
    );
    const position = (vTop ?? 0) >= (vBottom ?? 0) ? "top" : "bottom";
    const bestVal = position === "top" ? vTop : vBottom;
    return {
      move: {
        kind: "choose",
        cards: cardId ? [cardId] : [],
        position,
      },
      summary: `evaluated position: ${position}`,
      ...(bestVal === undefined ? {} : { value: bestVal }),
      offered: ["top", "bottom"],
    };
  }

  return undefined;
}

export async function pickCardsToSpendByValue(
  scoreStates: ScoreStatesFn,
  baseState: GameState,
  simIds: ReadonlyMap<string, string>,
  seat: PlayerId,
  deck: Replay["deck"],
  candidates: readonly string[],
  count: number,
): Promise<string[]> {
  const engineOf = inverseMap(simIds);
  const chosen: string[] = [];
  let current = structuredClone(baseState);
  const sourceCard = deck.leader;
  for (let stepIdx = 0; stepIdx < count; stepIdx++) {
    const remaining = candidates.filter((id) => !chosen.includes(id));
    if (remaining.length === 0) break;
    if (remaining.length === 1) {
      chosen.push(remaining[0]!);
      break;
    }
    const states = remaining.map((simId) => {
      const next = structuredClone(current);
      const eid = engineOf.get(simId);
      if (eid) moveHandCardToTrash(next, seat, eid);
      return next;
    });
    const values = await scoreStates(states, seat, deck, sourceCard);
    let best = 0;
    for (let i = 1; i < values.length; i++) {
      if (values[i]! > values[best]!) best = i;
    }
    chosen.push(remaining[best]!);
    current = states[best]!;
  }
  return chosen;
}

function moveHandCardToTrash(
  state: GameState,
  player: PlayerId,
  engineId: string,
): void {
  const hand = state.players[player].hand;
  const idx = hand.findIndex((c) => c.instanceId === engineId);
  if (idx >= 0) {
    const [removed] = hand.splice(idx, 1);
    if (removed) state.players[player].trash.push(removed);
  }
}

function removeBoardCard(
  state: GameState,
  owner: PlayerId,
  engineId: string,
  destination: "trash" | "deck" | "hand",
): void {
  const board = state.players[owner].board;
  const idx = board.findIndex((c) => c.instanceId === engineId);
  if (idx < 0) return;
  const [removed] = board.splice(idx, 1);
  if (!removed) return;
  state.players[owner].restedDon.push(...(removed.attachedDon ?? []));
  const plain: CardInstance = {
    instanceId: removed.instanceId,
    cardNumber: removed.cardNumber,
  };
  if (destination === "hand") state.players[owner].hand.push(plain);
  else if (destination === "deck") state.players[owner].deck.push(plain);
  else state.players[owner].trash.push(plain);
}

function applyVerbsToTarget(
  state: GameState,
  viewer: PlayerId,
  engineId: string,
  verbs: readonly { kind: string; amount?: number }[],
): void {
  const owner: PlayerId =
    engineId === "p1-leader" ||
    state.players.p1.board.some((c) => c.instanceId === engineId)
      ? "p1"
      : "p2";
  const isLeader = engineId === `${owner}-leader`;
  const findBoard = (): BoardCard | undefined =>
    state.players[owner].board.find((c) => c.instanceId === engineId);

  for (const verb of verbs) {
    switch (verb.kind) {
      case "ko":
      case "trash":
        if (!isLeader) removeBoardCard(state, owner, engineId, "trash");
        break;
      case "toHand":
        if (!isLeader) removeBoardCard(state, owner, engineId, "hand");
        break;
      case "toDeckBottom":
        if (!isLeader) removeBoardCard(state, owner, engineId, "deck");
        break;
      case "rest":
        if (isLeader) state.players[owner].leaderRested = true;
        else {
          const card = findBoard();
          if (card) card.rested = true;
        }
        break;
      case "setActive":
        if (isLeader) state.players[owner].leaderRested = false;
        else {
          const card = findBoard();
          if (card) card.rested = false;
        }
        break;
      case "power": {
        const amount = verb.amount ?? 1000;
        const mod = { amount, expiresAtTurn: state.turn };
        if (isLeader) state.players[owner].leaderPowerModifiers.push(mod);
        else {
          const card = findBoard();
          if (card) {
            card.powerModifiers = [...(card.powerModifiers ?? []), mod];
          }
        }
        break;
      }
      case "cost": {
        const amount = verb.amount ?? -1;
        const card = findBoard();
        if (card) {
          card.costModifiers = [
            ...(card.costModifiers ?? []),
            { amount, expiresAtTurn: state.turn },
          ];
        }
        break;
      }
      case "giveDon": {
        const donPool = state.players[viewer].restedDon;
        const count = Math.min(verb.amount ?? 1, donPool.length);
        const taken = donPool.splice(0, count);
        if (isLeader) {
          state.players[owner].leaderAttachedDon.push(...taken);
        } else {
          const card = findBoard();
          if (card) {
            card.attachedDon = [...(card.attachedDon ?? []), ...taken];
          }
        }
        break;
      }
      default:
        break;
    }
  }
}

async function applyApproximateMode(
  state: GameState,
  simIds: ReadonlyMap<string, string>,
  seat: PlayerId,
  deck: Replay["deck"],
  text: string,
  scoreStates: ScoreStatesFn,
): Promise<void> {
  const lower = text.toLowerCase();
  const numMatch = /(\d+)/.exec(lower);
  const n = numMatch ? Number(numMatch[1]) : 1;
  const opp = other(seat);
  if (
    (lower.includes("opponent") || lower.includes("rival")) &&
    (lower.includes("draw") || lower.includes("roba"))
  ) {
    const drawn = state.players[opp].deck.splice(0, n);
    state.players[opp].hand.push(...drawn);
    return;
  }
  if (
    (lower.includes("you discard") ||
      lower.includes("trash") ||
      lower.includes("descartas")) &&
    !(lower.includes("opponent") || lower.includes("rival"))
  ) {
    const handSimIds = state.players[seat].hand
      .map((c) => simIds.get(c.instanceId))
      .filter((id): id is string => Boolean(id));
    const count = Math.min(n, handSimIds.length);
    if (count > 0) {
      const picked = await pickCardsToSpendByValue(
        scoreStates,
        state,
        simIds,
        seat,
        deck,
        handSimIds,
        count,
      );
      const engineOf = inverseMap(simIds);
      for (const id of picked) {
        const eid = engineOf.get(id);
        if (eid) moveHandCardToTrash(state, seat, eid);
      }
    }
    return;
  }
  if (
    (lower.includes("draw") || lower.includes("robas")) &&
    !(lower.includes("opponent") || lower.includes("rival"))
  ) {
    const drawn = state.players[seat].deck.splice(0, n);
    state.players[seat].hand.push(...drawn);
    return;
  }
  if (
    (lower.includes("opponent") || lower.includes("rival")) &&
    (lower.includes("discard") ||
      lower.includes("trash") ||
      lower.includes("descarta"))
  ) {
    const removed = state.players[opp].hand.splice(0, n);
    state.players[opp].trash.push(...removed);
  }
}
