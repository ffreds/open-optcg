import { other } from "./position.js";
import { cards } from "@one-piece-sim/cards";
import {
  applyOfferedAction,
  assertGameStateInvariants,
  cloneGameData,
  nextInt,
  observe,
  seedRng,
  toGameAction,
  type CardInstance,
  type GameState,
  type RngState,
} from "@one-piece-sim/engine-core";
import type {
  GameObservation,
  LegalAction,
  PlayerId,
} from "@one-piece-sim/protocol";
import {
  compactDecision,
  prunedActions,
  type CompactModel,
} from "@one-piece-sim/agents/scorer";
import { historyFacts } from "../../packages/agents/src/scorer/render.js";

export interface CliffLookaheadOptions {
  determinizations?: number;
  horizon?: number;
  maxCandidates?: number;
  overrideMargin?: number;
}

function collectReferencedStrings(value: unknown, out: Set<string>): void {
  if (!value) return;
  if (typeof value === "string") {
    out.add(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectReferencedStrings(item, out);
    return;
  }
  if (typeof value === "object") {
    for (const val of Object.values(value as Record<string, unknown>)) {
      collectReferencedStrings(val, out);
    }
  }
}

function shuffleInPlace(items: CardInstance[], rng: RngState): RngState {
  let state = rng;
  for (let i = items.length - 1; i > 0; i -= 1) {
    const step = nextInt(state, i + 1);
    state = step.state;
    const j = step.value;
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return state;
}

export function determinizeForViewer(
  state: GameState,
  viewer: PlayerId,
  offered: readonly LegalAction[],
  reseed: string,
): GameState {
  try {
    const { events, ...position } = state;
    const copy: GameState = { ...cloneGameData(position), events: [...events] };
    const oppId = other(viewer);
    const self = copy.players[viewer];
    const opp = copy.players[oppId];

    const pinned = new Set<string>();
    collectReferencedStrings(copy.pendingEffect, pinned);
    collectReferencedStrings(copy.pendingTrigger, pinned);
    collectReferencedStrings(offered, pinned);
    if (self.knownOwnDeckTop) pinned.add(self.knownOwnDeckTop.instanceId);
    if (self.knownOpponentDeckTop)
      pinned.add(self.knownOpponentDeckTop.instanceId);

    let rng = seedRng(reseed);

    const selfDeckIdx: number[] = [];
    const selfLifeIdx: number[] = [];
    const selfPool: CardInstance[] = [];
    for (let i = 0; i < self.deck.length; i += 1) {
      const c = self.deck[i]!;
      if (!pinned.has(c.instanceId)) {
        selfDeckIdx.push(i);
        selfPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
      }
    }
    for (let i = 0; i < self.life.length; i += 1) {
      const c = self.life[i]!;
      if (!c.faceUp && !pinned.has(c.instanceId)) {
        selfLifeIdx.push(i);
        selfPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
      }
    }
    rng = shuffleInPlace(selfPool, rng);
    let sp = 0;
    for (const idx of selfDeckIdx) self.deck[idx] = selfPool[sp++]!;
    for (const idx of selfLifeIdx) self.life[idx] = selfPool[sp++]!;

    const knownOppHand = historyFacts(
      observe(copy, viewer, undefined, [...offered]),
    ).known;
    const pinnedOppHandIdx = new Set<number>();
    for (const cardNum of knownOppHand) {
      const found = opp.hand.findIndex(
        (c, idx) =>
          !pinnedOppHandIdx.has(idx) &&
          !pinned.has(c.instanceId) &&
          c.cardNumber === cardNum,
      );
      if (found >= 0) pinnedOppHandIdx.add(found);
    }

    const oppHandIdx: number[] = [];
    const oppDeckIdx: number[] = [];
    const oppLifeIdx: number[] = [];
    const oppPool: CardInstance[] = [];
    for (let i = 0; i < opp.hand.length; i += 1) {
      const c = opp.hand[i]!;
      if (!pinnedOppHandIdx.has(i) && !pinned.has(c.instanceId)) {
        oppHandIdx.push(i);
        oppPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
      }
    }
    for (let i = 0; i < opp.deck.length; i += 1) {
      const c = opp.deck[i]!;
      if (!pinned.has(c.instanceId)) {
        oppDeckIdx.push(i);
        oppPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
      }
    }
    for (let i = 0; i < opp.life.length; i += 1) {
      const c = opp.life[i]!;
      if (!c.faceUp && !pinned.has(c.instanceId)) {
        oppLifeIdx.push(i);
        oppPool.push({ instanceId: c.instanceId, cardNumber: c.cardNumber });
      }
    }
    rng = shuffleInPlace(oppPool, rng);
    let op = 0;
    for (const idx of oppHandIdx) opp.hand[idx] = oppPool[op++]!;
    for (const idx of oppDeckIdx) opp.deck[idx] = oppPool[op++]!;
    for (const idx of oppLifeIdx) opp.life[idx] = oppPool[op++]!;

    delete opp.knownOwnDeckTop;
    delete opp.knownOpponentDeckTop;
    copy.rngState = rng;
    assertGameStateInvariants(copy);
    return copy;
  } catch {
    return structuredClone(state);
  }
}

export function isCliffDecision(
  observation: GameObservation,
  offered: readonly LegalAction[] = observation.legalActions,
): boolean {
  if (offered.length < 2) return false;
  if (
    observation.self.deckCount <= 5 &&
    offered.some(
      (a) =>
        a.type === "activate-main" ||
        a.type === "resolve-effect" ||
        a.type === "resolve-trigger",
    )
  ) {
    return true;
  }
  if (observation.phase === "block" && observation.self.lifeCount <= 1) {
    return true;
  }
  if (observation.phase === "counter" && observation.self.lifeCount <= 1) {
    return true;
  }
  return false;
}

function pickCandidateIndices(
  offered: readonly LegalAction[],
  probs: readonly number[],
  maxK: number,
): number[] {
  if (offered.length <= maxK) {
    return offered.map((_, i) => i);
  }
  let top1 = 0;
  for (let i = 1; i < probs.length; i += 1) {
    if (probs[i]! > probs[top1]!) top1 = i;
  }
  const cands = [top1];
  for (let i = 0; i < offered.length; i += 1) {
    const a = offered[i]!;
    const isDecline =
      a.type === "pass" ||
      (a.type === "resolve-effect" && a.option.kind === "skip");
    if (isDecline && !cands.includes(i)) {
      cands.push(i);
      if (cands.length >= maxK) return cands;
    }
  }
  const order = probs.map((p, idx) => ({ p, idx })).sort((a, b) => b.p - a.p);
  for (const { idx } of order) {
    if (!cands.includes(idx)) {
      cands.push(idx);
      if (cands.length >= maxK) break;
    }
  }
  return cands;
}

interface RolloutBranch {
  candIdx: number;
  detIdx: number;
  state: GameState;
  obs?: GameObservation | undefined;
  offered?: LegalAction[] | undefined;
  done: boolean;
  q: number;
}

function applyWithRule712Deckout(
  prev: GameState,
  action: LegalAction,
): GameState {
  const prevP1 = prev.players.p1.deck.length;
  const prevP2 = prev.players.p2.deck.length;
  const next = applyOfferedAction(
    prev,
    toGameAction(action, prev.revision),
    action,
  ).state;
  if (next.phase !== "finished") {
    for (const [pid, prevLen] of [
      ["p1", prevP1],
      ["p2", prevP2],
    ] as const) {
      if (prevLen > 0 && next.players[pid].deck.length === 0) {
        const rules = cards.get(next.players[pid].leaderCardNumber)?.rules;
        if (rules?.winsOnEmptyDeck) {
          return {
            ...next,
            phase: "finished",
            winner: pid,
            resultReason: "deck-exhaustion",
          };
        }
        if (!rules?.survivesEmptyDeck) {
          return {
            ...next,
            phase: "finished",
            winner: other(pid),
            resultReason: "deck-exhaustion",
          };
        }
      }
    }
  }
  return next;
}

function advanceForced(
  state: GameState,
  maxForced = 32,
): {
  state: GameState;
  obs?: GameObservation;
  offered?: LegalAction[];
} {
  let cur = state;
  for (let step = 0; step < maxForced && cur.phase !== "finished"; step += 1) {
    const seat = cur.activePlayer;
    const obs = observe(cur, seat);
    const pruned = prunedActions(obs);
    const offered = obs.legalActions.filter((_, i) => !pruned.has(i));
    if (offered.length !== 1) {
      return { state: cur, obs, offered };
    }
    cur = applyWithRule712Deckout(cur, offered[0]!);
  }
  return { state: cur };
}

export async function chooseWithCliffLookahead(
  state: GameState,
  viewer: PlayerId,
  observation: GameObservation,
  pilotModel: CompactModel,
  oppModel: CompactModel,
  ownDeck: Record<string, number>,
  options: CliffLookaheadOptions = {},
): Promise<{ action: LegalAction; value?: number; overridden: boolean }> {
  if (observation.legalActions.length === 1) {
    return { action: observation.legalActions[0]!, overridden: false };
  }
  const pruned = prunedActions(observation);
  const offered = observation.legalActions.filter((_, i) => !pruned.has(i));
  if (offered.length === 0) {
    return { action: observation.legalActions[0]!, overridden: false };
  }
  if (offered.length === 1) {
    return { action: offered[0]!, overridden: false };
  }

  const rootScore = pilotModel.score(
    compactDecision(observation, offered, pilotModel.rows, { ownDeck }),
  );
  let top1 = 0;
  for (let i = 1; i < rootScore.probs.length; i += 1) {
    if (rootScore.probs[i]! > rootScore.probs[top1]!) top1 = i;
  }

  if (!isCliffDecision(observation, offered)) {
    return {
      action: offered[top1]!,
      value: rootScore.value,
      overridden: false,
    };
  }

  const isLowDeckGate =
    observation.self.deckCount <= 5 &&
    offered.some(
      (a) =>
        a.type === "activate-main" ||
        a.type === "resolve-effect" ||
        a.type === "resolve-trigger",
    );
  const M = Math.max(1, options.determinizations ?? 2);
  const H = Math.max(2, options.horizon ?? (isLowDeckGate ? 18 : 10));
  const maxK = Math.max(2, options.maxCandidates ?? 4);
  const margin = options.overrideMargin ?? 0.25;
  const minConsensus = Math.max(1, Math.ceil((2 * M) / 3));

  const cands = pickCandidateIndices(offered, rootScore.probs, maxK);
  const fullLegal = observe(state, state.activePlayer).legalActions;

  const branches: RolloutBranch[] = [];
  for (let m = 0; m < M; m += 1) {
    const reseed = `cliff-t${String(state.turn)}-r${String(state.revision)}-m${String(m)}`;
    const detBase = determinizeForViewer(state, viewer, fullLegal, reseed);
    const detLegal = observe(detBase, detBase.activePlayer).legalActions;
    for (const candIdx of cands) {
      const targetSummary = offered[candIdx]!.summary;
      const targetId = offered[candIdx]!.actionId;
      const match =
        detLegal.find((a) => a.actionId === targetId) ??
        detLegal.find((a) => a.summary === targetSummary);
      if (!match) continue;
      try {
        const branchBase: GameState = {
          ...cloneGameData({ ...detBase, events: [] }),
          events: [...detBase.events],
        };
        const afterFirst = applyWithRule712Deckout(branchBase, match);
        const adv = advanceForced(afterFirst);
        if (adv.state.phase === "finished" || !adv.offered?.length) {
          const w = adv.state.winner;
          const q = !w ? 0 : w === viewer ? 1 : -1;
          branches.push({
            candIdx,
            detIdx: m,
            state: adv.state,
            done: true,
            q,
          });
        } else {
          branches.push({
            candIdx,
            detIdx: m,
            state: adv.state,
            obs: adv.obs,
            offered: adv.offered,
            done: false,
            q: 0,
          });
        }
      } catch {
        // Skip branch if simulation throws on an incomplete imported state.
      }
    }
  }

  for (let ply = 0; ply < H; ply += 1) {
    const active = branches.filter((b) => !b.done && b.obs && b.offered);
    if (active.length === 0) break;

    const pilotBranches = active.filter((b) => b.state.activePlayer === viewer);
    const oppBranches = active.filter((b) => b.state.activePlayer !== viewer);

    const pilotScores = pilotBranches.length
      ? await pilotModel.scoreMany(
          pilotBranches.map((b) =>
            compactDecision(b.obs!, b.offered!, pilotModel.rows, { ownDeck }),
          ),
          (stage) => pilotModel.runOnCpu(stage),
        )
      : [];
    const oppScores = oppBranches.length
      ? await oppModel.scoreMany(
          oppBranches.map((b) =>
            compactDecision(b.obs!, b.offered!, oppModel.rows),
          ),
          (stage) => oppModel.runOnCpu(stage),
        )
      : [];

    const paired: Array<{
      branch: RolloutBranch;
      probs: number[];
      value: number;
    }> = [];
    pilotBranches.forEach((branch, i) =>
      paired.push({
        branch,
        probs: pilotScores[i]!.probs,
        value: pilotScores[i]!.value,
      }),
    );
    oppBranches.forEach((branch, i) =>
      paired.push({
        branch,
        probs: oppScores[i]!.probs,
        value: oppScores[i]!.value,
      }),
    );

    if (ply === H - 1) {
      for (const { branch, value } of paired) {
        branch.q = branch.state.activePlayer === viewer ? value : -value;
        branch.done = true;
      }
      break;
    }

    for (const { branch, probs, value } of paired) {
      // Stop at rootTurn + 2 so fast-passing branches do not reach extra Draw Phases and skew leaf values against slower lines.
      if (branch.state.turn >= state.turn + 2) {
        branch.q = branch.state.activePlayer === viewer ? value : -value;
        branch.done = true;
        branch.obs = undefined;
        branch.offered = undefined;
        continue;
      }
      let pick = 0;
      for (let i = 1; i < probs.length; i += 1) {
        if (probs[i]! > probs[pick]!) pick = i;
      }
      const act = branch.offered![pick]!;
      try {
        const stepped = applyWithRule712Deckout(branch.state, act);
        const adv = advanceForced(stepped);
        branch.state = adv.state;
        if (adv.state.phase === "finished" || !adv.offered?.length) {
          const w = adv.state.winner;
          branch.q = !w ? 0 : w === viewer ? 1 : -1;
          branch.done = true;
          branch.obs = undefined;
          branch.offered = undefined;
        } else {
          branch.obs = adv.obs;
          branch.offered = adv.offered;
        }
      } catch {
        branch.done = true;
      }
    }
  }

  const qByCand = new Map<number, Map<number, number>>();
  for (const b of branches) {
    if (!b.done) continue;
    let map = qByCand.get(b.candIdx);
    if (!map) {
      map = new Map<number, number>();
      qByCand.set(b.candIdx, map);
    }
    map.set(b.detIdx, b.q);
  }

  const topMap = qByCand.get(top1);
  if (!topMap || topMap.size < M) {
    return {
      action: offered[top1]!,
      value: rootScore.value,
      overridden: false,
    };
  }
  const topQs = Array.from({ length: M }, (_, m) => topMap.get(m)!);
  const meanTop = topQs.reduce((a, b) => a + b, 0) / M;

  let bestCand = top1;
  let bestMean = meanTop;
  for (const candIdx of cands) {
    if (candIdx === top1) continue;
    const altMap = qByCand.get(candIdx);
    if (!altMap || altMap.size < M) continue;
    const altQs = Array.from({ length: M }, (_, m) => altMap.get(m)!);
    let winsM = 0;
    for (let m = 0; m < M; m += 1) {
      if (altQs[m]! >= topQs[m]! + 0.05) winsM += 1;
    }
    const meanAlt = altQs.reduce((a, b) => a + b, 0) / M;
    if (
      winsM >= minConsensus &&
      meanAlt - meanTop >= margin &&
      meanAlt > bestMean
    ) {
      bestCand = candIdx;
      bestMean = meanAlt;
    }
  }

  return {
    action: offered[bestCand]!,
    value: bestCand === top1 ? rootScore.value : bestMean,
    overridden: bestCand !== top1,
  };
}
