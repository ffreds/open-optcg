import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, join, resolve } from "node:path";
import { crc32 } from "node:zlib";
import { cardFacts, cardRegistry } from "@one-piece-sim/cards";
import { deckManifests } from "@one-piece-sim/decks";
import {
  assertGameStateInvariants,
  nextInt,
  observe,
  seedRng,
} from "@one-piece-sim/engine-core";
import type { LegalAction } from "@one-piece-sim/protocol";
import {
  compactDecision,
  type CompactDecision,
} from "../../packages/agents/src/scorer/compact.js";
import { prunedActions } from "../../packages/agents/src/scorer/dominance.js";
import { LEADER_PRIORS } from "../../packages/agents/src/scorer/leader-priors.js";
import {
  openDecision,
  type OplaySeat,
  type OplayState,
  type OplayView,
} from "../../tools/oplaytcg/protocol.js";
import {
  playerId,
  tableSnapshot,
  type OplayMatch,
} from "../../tools/oplaytcg/table.js";
import {
  countCards,
  engineCardNumber,
  importPosition,
} from "../../tools/table-bridge/position.js";
import {
  TRAINING_DECK_IDS,
  TRAINING_DECK_VARIANTS,
  trainingManifest,
} from "./decks.js";

const REPO_ROOT = resolve(import.meta.dirname, "../..");
const DEFAULT_IN = join(REPO_ROOT, "analysis/matches");
const DEFAULT_OUT = join(REPO_ROOT, "ml/data/match-harvest");
const CARDS_JSON = join(REPO_ROOT, "ml/data/cards.json");
const PYTHON_BIN = join(REPO_ROOT, "ml/.venv/bin/python");

interface WireEvent {
  type?: string;
  player?: number;
  instanceId?: string;
  instanceIds?: string[];
  code?: string;
  codes?: string[];
  cost?: number;
  attacker?: string;
  target?: string;
  attackerPower?: number;
  defenderPower?: number;
  targetInstanceId?: string;
  activated?: boolean;
  turnNumber?: number;
  winner?: number;
  remaining?: number;
  amount?: number;
  trigger?: string;
  decision?: string;
}

interface WireStateFrame {
  seq: number;
  view: OplayView;
  events: WireEvent[];
  offers?: OplayState["offers"];
}

interface ReplayPayload {
  decks?: Partial<Record<"0" | "1", string[] | Record<string, number>>>;
  instances?: Record<string, { code?: string; owner?: number }>;
  players?: Partial<Record<"0" | "1", { deck?: string[] }>>;
}

interface TrainingCompactRow {
  game: number;
  seed: string;
  seq: number;
  seat: "p1" | "p2";
  turn: number;
  version: number;
  deck: string;
  leader: string;
  opponentLeader: string | null;
  compact: CompactDecision;
  chosen: number;
  probs: number[];
  value?: number;
  outcome: number;
}

export interface OppTurnSummary {
  turn: number;
  player: OplaySeat;
  threat: number[];
  playedRows: number[];
  attacksByUnit: Record<string, number>;
}

export interface HarvestedDecklist {
  leader: string;
  cards: Record<string, number>;
  knownCards: number;
  coverage: number;
  wins: number;
  losses: number;
  games: number;
  source: "replay" | "wire";
  curatedCandidate: boolean;
  padded50: string[];
}

function loadCardRows(): Map<string, number> {
  if (existsSync(CARDS_JSON)) {
    const numbers = Object.keys(
      JSON.parse(readFileSync(CARDS_JSON, "utf8")) as Record<string, unknown>,
    ).sort();
    return new Map(numbers.map((num, idx) => [num, idx]));
  }
  const numbers = [...cardRegistry.keys()].sort();
  return new Map(numbers.map((num, idx) => [num, idx]));
}

function normalizeCode(raw: string | undefined): string | undefined {
  if (!raw || raw === "hidden" || raw === "DON") return undefined;
  try {
    const eng = engineCardNumber(raw);
    return cardRegistry.has(eng) ? eng : undefined;
  } catch {
    return undefined;
  }
}

function buildLeaderCatalog(): Map<string, Record<string, number>[]> {
  const byLeader = new Map<string, Record<string, number>[]>();
  const seen = new Set<string>();
  const add = (leader: string, cards: Readonly<Record<string, number>>) => {
    const clean: Record<string, number> = {};
    let total = 0;
    for (const [k, v] of Object.entries(cards)) {
      if (v > 0 && cardRegistry.has(k)) {
        clean[k] = v;
        total += v;
      }
    }
    if (total !== 50) return;
    const key = `${leader}|${JSON.stringify(Object.entries(clean).sort())}`;
    if (seen.has(key)) return;
    seen.add(key);
    const list = byLeader.get(leader) ?? [];
    list.push(clean);
    byLeader.set(leader, list);
  };
  for (const m of Object.values(deckManifests)) add(m.leader, m.cards);
  for (const id of [
    ...TRAINING_DECK_IDS,
    ...Object.values(TRAINING_DECK_VARIANTS).flat(),
  ]) {
    const m = trainingManifest(id);
    if (m) add(m.leader, m.cards);
  }
  return byLeader;
}

export function padDeckTo50(
  leader: string,
  seenCounts: Readonly<Record<string, number>>,
  catalogByLeader: ReadonlyMap<string, Record<string, number>[]>,
): string[] {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const [raw, n] of Object.entries(seenCounts)) {
    const code = normalizeCode(raw);
    if (!code || code === leader) continue;
    const clamped = Math.min(4, Math.max(0, Math.floor(n)));
    if (clamped <= 0) continue;
    const add = Math.min(clamped, 50 - total);
    if (add <= 0) break;
    counts[code] = (counts[code] ?? 0) + add;
    total += add;
  }

  const builds = catalogByLeader.get(leader) ?? [];
  let bestBuild: Record<string, number> | undefined;
  let bestOverlap = -1;
  for (const b of builds) {
    let overlap = 0;
    for (const [code, n] of Object.entries(counts)) {
      overlap += Math.min(n, b[code] ?? 0);
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestBuild = b;
    }
  }

  if (bestBuild && total < 50) {
    const entries = Object.entries(bestBuild).sort((a, b) => b[1] - a[1]);
    for (const [code, target] of entries) {
      if (total >= 50) break;
      const cur = counts[code] ?? 0;
      const need = Math.min(target - cur, 4 - cur, 50 - total);
      if (need > 0) {
        counts[code] = cur + need;
        total += need;
      }
    }
  }

  if (total < 50) {
    const prior = LEADER_PRIORS[leader];
    if (prior) {
      const entries = prior[1]
        .split(" ")
        .filter(Boolean)
        .map((pair): [string, number] => {
          const [card, val] = pair.split(":");
          return [card ?? "", Number(val ?? 0)];
        })
        .sort((a, b) => b[1] - a[1]);
      for (const [raw, expected] of entries) {
        if (total >= 50) break;
        const code = normalizeCode(raw);
        if (!code || code === leader) continue;
        const cur = counts[code] ?? 0;
        const target = Math.min(4, Math.max(1, Math.round(expected)));
        const need = Math.min(target - cur, 4 - cur, 50 - total);
        if (need > 0) {
          counts[code] = cur + need;
          total += need;
        }
      }
    }
  }

  if (total < 50 && cardRegistry.has(leader)) {
    const leaderColors = new Set(cardFacts(leader).colors);
    for (const code of cardRegistry.keys()) {
      if (total >= 50) break;
      if (code === leader) continue;
      const facts = cardFacts(code);
      if (facts.category === "leader") continue;
      if (!facts.colors.every((c) => leaderColors.has(c))) continue;
      const cur = counts[code] ?? 0;
      const need = Math.min(4 - cur, 50 - total);
      if (need > 0) {
        counts[code] = cur + need;
        total += need;
      }
    }
  }

  const out: string[] = [];
  for (const [code, n] of Object.entries(counts).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    for (let i = 0; i < n; i++) out.push(code);
  }
  return out.slice(0, 50);
}

export function extractKnownCodes(
  frames: readonly WireStateFrame[],
  replay?: ReplayPayload | null,
): Map<string, string> {
  const known = new Map<string, string>();
  if (replay?.instances) {
    for (const [id, inst] of Object.entries(replay.instances)) {
      const code = normalizeCode(inst.code);
      if (code) known.set(id, code);
    }
  }
  for (let i = frames.length - 1; i >= 0; i--) {
    const frame = frames[i]!;
    for (const [id, inst] of Object.entries(frame.view.instances)) {
      if (known.has(id)) continue;
      const code = normalizeCode(inst.code);
      if (code) known.set(id, code);
    }
    for (const ev of frame.events) {
      if (ev.instanceId && ev.code && !known.has(ev.instanceId)) {
        const code = normalizeCode(ev.code);
        if (code) known.set(ev.instanceId, code);
      }
      if (
        Array.isArray(ev.instanceIds) &&
        Array.isArray(ev.codes) &&
        ev.instanceIds.length === ev.codes.length
      ) {
        for (let j = 0; j < ev.instanceIds.length; j++) {
          const id = ev.instanceIds[j]!;
          if (!known.has(id)) {
            const code = normalizeCode(ev.codes[j]);
            if (code) known.set(id, code);
          }
        }
      }
    }
  }
  return known;
}

export function backfillHandOnlyView(
  view: OplayView,
  targetSeat: OplaySeat,
  knownCodes: ReadonlyMap<string, string>,
  paddedDeck: readonly string[],
  fillUnknownRemainder: boolean,
): { view: OplayView; knownHandRatio: number } {
  const key = String(targetSeat) as "0" | "1";
  const player = view.players[key];
  const handIds = player.hand;
  if (handIds.length === 0) return { view, knownHandRatio: 1.0 };

  let knownCount = 0;
  const nextInstances: OplayView["instances"] = { ...view.instances };
  const unknownHandIds: string[] = [];

  for (const id of handIds) {
    const inst = view.instances[id];
    if (!inst) continue;
    if (inst.code && inst.code !== "hidden" && inst.code !== "DON") {
      knownCount += 1;
      continue;
    }
    const revealed = knownCodes.get(id);
    if (revealed) {
      knownCount += 1;
      nextInstances[id] = { ...inst, code: revealed };
    } else {
      unknownHandIds.push(id);
    }
  }

  const knownHandRatio = knownCount / handIds.length;

  if (fillUnknownRemainder && unknownHandIds.length > 0) {
    const usedCounts = new Map<string, number>();
    const bump = (code: string | undefined) => {
      if (!code || code === "hidden" || code === "DON") return;
      usedCounts.set(code, (usedCounts.get(code) ?? 0) + 1);
    };
    for (const id of [
      ...player.hand,
      ...player.characters,
      ...(player.stage ? [player.stage] : []),
      ...player.trash,
    ]) {
      bump(nextInstances[id]?.code);
    }
    const pool = [...paddedDeck];
    const remaining: string[] = [];
    for (const code of pool) {
      const used = usedCounts.get(code) ?? 0;
      if (used > 0) {
        usedCounts.set(code, used - 1);
      } else {
        remaining.push(code);
      }
    }
    let rng = seedRng(
      `hand-fill-${view.turnNumber}-${targetSeat}-${handIds.join(",")}`,
    );
    for (let i = remaining.length - 1; i > 0; i -= 1) {
      const step = nextInt(rng, i + 1);
      rng = step.state;
      const tmp = remaining[i]!;
      remaining[i] = remaining[step.value]!;
      remaining[step.value] = tmp;
    }
    for (let i = 0; i < unknownHandIds.length; i++) {
      const id = unknownHandIds[i]!;
      const inst = view.instances[id];
      const fallback = remaining[i] ?? pool[i % Math.max(1, pool.length)];
      if (inst && fallback) {
        nextInstances[id] = { ...inst, code: fallback };
      }
    }
  }

  return {
    view: { ...view, instances: nextInstances },
    knownHandRatio,
  };
}

export function summarizeOppTurns(
  frames: readonly WireStateFrame[],
  selfSeat: OplaySeat,
  winner: OplaySeat,
  knownCodes: ReadonlyMap<string, string>,
  cardRows: ReadonlyMap<string, number>,
): Map<number, OppTurnSummary> {
  const oppSeat: OplaySeat = selfSeat === 0 ? 1 : 0;
  const selfKey = String(selfSeat) as "0" | "1";
  const oppKey = String(oppSeat) as "0" | "1";

  interface TurnAcc {
    turn: number;
    cardsPlayed: number;
    donSpent: number;
    playedIds: Set<string>;
    playedRows: Set<number>;
    playedRushAttacker: boolean;
    playedBlocker: boolean;
    removedOurChar: boolean;
    ourBoardAtStart: Set<string>;
    attackCount: number;
    maxAttackPower: number;
    sumAttackPower: number;
    attacksAtLeader: number;
    selfLifeLost: number;
    selfLostGame: boolean;
    attacksByUnit: Record<string, number>;
    pendingAttackPower: Map<string, number>;
  }

  const accs = new Map<number, TurnAcc>();
  let currentTurn = -1;
  let currentPlayer: OplaySeat | -1 = -1;
  let selfLeaderId = `p${selfSeat}-leader`;

  const ensureAcc = (turn: number, view: OplayView): TurnAcc => {
    let acc = accs.get(turn);
    if (!acc) {
      acc = {
        turn,
        cardsPlayed: 0,
        donSpent: 0,
        playedIds: new Set(),
        playedRows: new Set(),
        playedRushAttacker: false,
        playedBlocker: false,
        removedOurChar: false,
        ourBoardAtStart: new Set(view.players[selfKey].characters),
        attackCount: 0,
        maxAttackPower: 0,
        sumAttackPower: 0,
        attacksAtLeader: 0,
        selfLifeLost: 0,
        selfLostGame: false,
        attacksByUnit: {},
        pendingAttackPower: new Map(),
      };
      accs.set(turn, acc);
    }
    return acc;
  };

  for (const frame of frames) {
    const view = frame.view;
    if (view.players[selfKey].leaderInstanceId) {
      selfLeaderId = view.players[selfKey].leaderInstanceId;
    }

    for (const ev of frame.events) {
      if (ev.type === "TURN_STARTED" && typeof ev.turnNumber === "number") {
        currentTurn = ev.turnNumber;
        currentPlayer = ev.player === 0 ? 0 : 1;
        if (currentPlayer === oppSeat) {
          ensureAcc(currentTurn, view);
        }
        continue;
      }
      if (currentPlayer !== oppSeat || currentTurn <= 0) continue;
      const acc = ensureAcc(currentTurn, view);

      if (ev.type === "CARD_PLAYED" && ev.player === oppSeat) {
        acc.cardsPlayed += 1;
        const code = normalizeCode(
          ev.code ??
            (ev.instanceId ? knownCodes.get(ev.instanceId) : undefined),
        );
        const printedCost =
          typeof ev.cost === "number"
            ? ev.cost
            : code
              ? cardFacts(code).cost
              : 0;
        acc.donSpent += Math.max(0, printedCost);
        if (ev.instanceId) acc.playedIds.add(ev.instanceId);
        if (code) {
          const row = cardRows.get(code);
          if (row !== undefined) acc.playedRows.add(row);
          if (cardFacts(code).keywords.includes("Blocker")) {
            acc.playedBlocker = true;
          }
        }
      } else if (ev.type === "ATTACK_DECLARED" && ev.attacker) {
        const attackerInst = view.instances[ev.attacker];
        const attackerOwner =
          attackerInst?.owner ??
          (ev.attacker.startsWith(`p${oppSeat}-`) ? oppSeat : selfSeat);
        if (attackerOwner === oppSeat) {
          acc.attackCount += 1;
          if (ev.target === selfLeaderId) acc.attacksAtLeader += 1;
          if (acc.playedIds.has(ev.attacker)) acc.playedRushAttacker = true;
          const code = normalizeCode(
            attackerInst?.code ?? knownCodes.get(ev.attacker),
          );
          const estPower =
            frame.offers?.facts?.[ev.attacker]?.p ??
            (code
              ? cardFacts(code).power +
                (attackerInst?.attachedDon.length ?? 0) * 1000
              : 5000);
          acc.pendingAttackPower.set(ev.attacker, estPower);
          if (
            acc.attacksByUnit[ev.attacker] === undefined ||
            estPower > acc.attacksByUnit[ev.attacker]!
          ) {
            acc.attacksByUnit[ev.attacker] = estPower;
          }
        }
      } else if (ev.type === "BATTLE_RESOLVED" && ev.attacker) {
        const attackerOwner = ev.attacker.startsWith(`p${oppSeat}-`)
          ? oppSeat
          : selfSeat;
        if (attackerOwner === oppSeat) {
          const power =
            typeof ev.attackerPower === "number"
              ? ev.attackerPower
              : (acc.pendingAttackPower.get(ev.attacker) ?? 5000);
          if (power > acc.maxAttackPower) acc.maxAttackPower = power;
          acc.sumAttackPower += power;
          if (
            acc.attacksByUnit[ev.attacker] === undefined ||
            power > acc.attacksByUnit[ev.attacker]!
          ) {
            acc.attacksByUnit[ev.attacker] = power;
          }
        }
      } else if (ev.type === "LIFE_LOST" && ev.player === selfSeat) {
        acc.selfLifeLost += 1;
      } else if (ev.type === "CARD_KO" && ev.instanceId) {
        if (
          ev.instanceId.startsWith(`p${selfSeat}-`) ||
          acc.ourBoardAtStart.has(ev.instanceId)
        ) {
          acc.removedOurChar = true;
        }
      } else if (ev.type === "GAME_OVER") {
        if (winner === oppSeat) acc.selfLostGame = true;
      }
    }

    if (view.turnPlayer === oppSeat && view.turnNumber > 0) {
      const acc = ensureAcc(view.turnNumber, view);
      const curOurChars = new Set(view.players[selfKey].characters);
      for (const id of acc.ourBoardAtStart) {
        if (!curOurChars.has(id)) acc.removedOurChar = true;
      }
      for (const id of view.players[oppKey].characters) {
        const inst = view.instances[id];
        if (
          acc.playedIds.has(id) &&
          inst?.grantedKeywords?.includes("Blocker")
        ) {
          acc.playedBlocker = true;
        }
      }
      if (view.result.kind === "win" && view.result.winner === oppSeat) {
        acc.selfLostGame = true;
      }
    }
  }

  const out = new Map<number, OppTurnSummary>();
  for (const [turn, acc] of accs) {
    // If an attack ended the game before BATTLE_RESOLVED fired, include its pending power.
    if (acc.attackCount > 0 && acc.maxAttackPower === 0) {
      for (const p of acc.pendingAttackPower.values()) {
        if (p > acc.maxAttackPower) acc.maxAttackPower = p;
        acc.sumAttackPower += p;
      }
    }
    const threat = [
      Math.min(1, acc.cardsPlayed / 4.0),
      Math.min(1, acc.donSpent / 10.0),
      acc.playedRushAttacker ? 1.0 : 0.0,
      acc.playedBlocker ? 1.0 : 0.0,
      acc.removedOurChar ? 1.0 : 0.0,
      Math.min(1, acc.attackCount / 6.0),
      Math.min(1, acc.maxAttackPower / 15000.0),
      Math.min(1, acc.sumAttackPower / 40000.0),
      Math.min(1, acc.attacksAtLeader / 6.0),
      Math.min(1, acc.selfLifeLost / 5.0),
      acc.selfLostGame ? 1.0 : 0.0,
      1.0,
    ];
    out.set(turn, {
      turn,
      player: oppSeat,
      threat,
      playedRows: [...acc.playedRows].sort((a, b) => a - b),
      attacksByUnit: acc.attacksByUnit,
    });
  }
  return out;
}

export function matchEventToAction(
  prevView: OplayView,
  nextView: OplayView,
  nextEvents: readonly WireEvent[],
  actingSeat: OplaySeat,
  offered: readonly LegalAction[],
  simIds: ReadonlyMap<string, string>,
): number {
  const toSim = (engineId: string | undefined): string | undefined =>
    engineId ? (simIds.get(engineId) ?? engineId) : undefined;

  for (const ev of nextEvents) {
    if (ev.type === "CARD_PLAYED" && ev.player === actingSeat) {
      const code = normalizeCode(ev.code);
      const idxById = offered.findIndex(
        (a) =>
          (a.type === "play-card" &&
            toSim(a.cardInstanceId) === ev.instanceId) ||
          (a.type === "activate-main" &&
            toSim(a.sourceInstanceId) === ev.instanceId),
      );
      if (idxById >= 0) return idxById;
      if (code) {
        const idxByCode = offered.findIndex(
          (a) =>
            (a.type === "activate-main" && a.sourceCardNumber === code) ||
            (a.type === "play-card" &&
              prevView.instances[toSim(a.cardInstanceId) ?? ""]?.code === code),
        );
        if (idxByCode >= 0) return idxByCode;
      }
      return -1;
    }

    if (ev.type === "ATTACK_DECLARED" && ev.attacker && ev.target) {
      return offered.findIndex(
        (a) =>
          a.type === "attack" &&
          toSim(a.attackerInstanceId) === ev.attacker &&
          toSim(a.targetInstanceId) === ev.target,
      );
    }

    if (
      ev.type === "DON_ATTACHED" &&
      ev.player === actingSeat &&
      ev.targetInstanceId
    ) {
      return offered.findIndex(
        (a) =>
          a.type === "attach-don" &&
          toSim(a.targetInstanceId) === ev.targetInstanceId,
      );
    }

    if (
      ev.type === "EFFECT_ACTIVATED" &&
      ev.trigger === "ActivateMain" &&
      ev.instanceId
    ) {
      return offered.findIndex(
        (a) =>
          a.type === "activate-main" &&
          toSim(a.sourceInstanceId) === ev.instanceId,
      );
    }

    if (ev.type === "BLOCKER_DECLARED" && ev.instanceId) {
      return offered.findIndex(
        (a) =>
          a.type === "block" && toSim(a.blockerInstanceId) === ev.instanceId,
      );
    }

    if (
      ev.type === "COUNTER_PLAYED" &&
      ev.player === actingSeat &&
      ev.instanceId
    ) {
      return offered.findIndex(
        (a) =>
          (a.type === "counter" && toSim(a.cardInstanceId) === ev.instanceId) ||
          (a.type === "activate-counter-event" &&
            toSim(a.eventInstanceId) === ev.instanceId),
      );
    }

    if (ev.type === "LIFE_TRIGGER_RESOLVED" && ev.player === actingSeat) {
      return offered.findIndex(
        (a) =>
          a.type === "resolve-trigger" &&
          (ev.activated ? a.optionId !== "skip" : a.optionId === "skip"),
      );
    }

    if (ev.type === "TURN_ENDED" && ev.player === actingSeat) {
      return offered.findIndex((a) => a.type === "pass");
    }
  }

  if (prevView.battle?.step === "block" && nextView.battle?.step !== "block") {
    return offered.findIndex((a) => a.type === "pass");
  }
  if (
    prevView.battle?.step === "counter" &&
    nextView.battle?.step !== "counter"
  ) {
    return offered.findIndex((a) => a.type === "pass");
  }

  return -1;
}

function isReplayLogFile(name: string): boolean {
  if (!name.endsWith(".jsonl")) return false;
  if (name.endsWith("-pending.jsonl")) return false;
  if (name === "results.jsonl" || name.startsWith("training-")) return false;
  return true;
}

function findReplayDirs(inPath: string, sincePrefix?: string): string[] {
  const abs = resolve(inPath);
  if (!existsSync(abs)) return [];
  const entries = readdirSync(abs);
  if (entries.some((f) => isReplayLogFile(f))) {
    if (sincePrefix && basename(abs) < sincePrefix) return [];
    return [abs];
  }
  return entries
    .filter((name) => !sincePrefix || name >= sincePrefix)
    .map((name) => join(abs, name))
    .filter(
      (p) =>
        statSync(p).isDirectory() &&
        readdirSync(p).some((f) => isReplayLogFile(f)),
    )
    .sort();
}

export function parseWireLog(filePath: string): {
  matchId: string;
  observerSeat: OplaySeat | null;
  winner: OplaySeat;
  frames: WireStateFrame[];
  decisionValuesByTurn: Map<number, number[]>;
} | null {
  const raw = readFileSync(filePath, "utf8");
  let matchId = "";
  let observerSeat: OplaySeat | null = null;
  let winner: OplaySeat | null = null;
  const frames: WireStateFrame[] = [];
  const decisionValuesByTurn = new Map<number, number[]>();
  let lastTurn = 0;

  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    let row: Record<string, unknown>;
    try {
      row = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const msg = row.message as Record<string, unknown> | undefined;
    if (row.dir === "in" && msg) {
      if (msg.t === "welcome") {
        if (typeof msg.matchId === "string") matchId = msg.matchId;
        if (msg.seat === 0 || msg.seat === 1) observerSeat = msg.seat;
      } else if (msg.t === "state" && msg.view && typeof msg.seq === "number") {
        const view = msg.view as OplayView;
        lastTurn = view.turnNumber;
        if (view.result.kind === "win") {
          winner = view.result.winner;
        }
        frames.push({
          seq: msg.seq,
          view,
          events: Array.isArray(msg.events) ? (msg.events as WireEvent[]) : [],
          offers: msg.offers as OplayState["offers"],
        });
      }
    } else if (typeof row.value === "number" && lastTurn > 0) {
      const arr = decisionValuesByTurn.get(lastTurn) ?? [];
      arr.push(row.value);
      decisionValuesByTurn.set(lastTurn, arr);
    } else if (row.result && typeof row.result === "object") {
      const res = row.result as Record<string, unknown>;
      if (res.winner === 0 || res.winner === 1) winner = res.winner;
      if (!matchId && typeof res.matchId === "string") matchId = res.matchId;
      if (observerSeat === null && (res.seat === 0 || res.seat === 1)) {
        observerSeat = res.seat;
      }
    }
  }

  if (winner === null || frames.length < 4) return null;
  return { matchId, observerSeat, winner, frames, decisionValuesByTurn };
}

function loadTrainingCompactMap(
  runDir: string,
): Map<string, TrainingCompactRow> {
  const map = new Map<string, TrainingCompactRow>();
  const p = join(runDir, "training-compact.jsonl");
  if (!existsSync(p)) return map;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line) as TrainingCompactRow;
      const uuidMatch =
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(
          row.seed,
        );
      const matchId = uuidMatch ? uuidMatch[0] : row.seed;
      map.set(`${matchId}#${row.seq}`, row);
    } catch {
      // Ignore malformed line.
    }
  }
  return map;
}

function resolveKnownDeckList(
  leader: string,
  deckName: string | undefined,
  seenCounts: Readonly<Record<string, number>>,
  catalogByLeader: ReadonlyMap<string, Record<string, number>[]>,
): string[] {
  if (deckName) {
    const m = trainingManifest(deckName) ?? deckManifests[deckName];
    if (m) {
      const out: string[] = [];
      for (const [code, n] of Object.entries(m.cards)) {
        for (let i = 0; i < n; i++) out.push(code);
      }
      if (out.length === 50) return out;
    }
  }
  return padDeckTo50(leader, seenCounts, catalogByLeader);
}

function parseReplayDeck(
  replay: ReplayPayload | null,
  seat: OplaySeat,
): Record<string, number> | null {
  if (!replay) return null;
  const key = String(seat) as "0" | "1";
  const raw = replay.decks?.[key] ?? replay.players?.[key]?.deck;
  if (!raw) return null;
  const counts: Record<string, number> = {};
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const code = normalizeCode(item);
      if (code) counts[code] = (counts[code] ?? 0) + 1;
    }
  } else if (typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      const code = normalizeCode(k);
      if (code && typeof v === "number" && v > 0) counts[code] = v;
    }
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return total >= 40 ? counts : null;
}

type SeatsMode = "auto" | "both" | "opponent";

function runHarvester(
  inDir: string,
  rawOutDir: string,
  skipPack: boolean,
  seatsMode: SeatsMode = "auto",
  sincePrefix?: string,
  midgameTurns: { min: number; max: number } = { min: 5, max: 15 },
): void {
  const outDir = resolve(rawOutDir);
  mkdirSync(outDir, { recursive: true });
  const cardRows = loadCardRows();
  const catalogByLeader = buildLeaderCatalog();
  const replayDirs = findReplayDirs(inDir, sincePrefix);

  const decklistMap = new Map<string, HarvestedDecklist>();
  const midgameLines: string[] = [];
  const teacherLines: string[] = [];
  const nextTurnLines: string[] = [];

  let totalMatches = 0;
  let skippedInvalidSnapshots = 0;
  let midgameUnique = 0;
  let midgameOversampled = 0;
  let teacherAttempted = 0;
  let teacherMatched = 0;

  for (const runDir of replayDirs) {
    const compactMap = loadTrainingCompactMap(runDir);
    const files = readdirSync(runDir)
      .filter((f) => isReplayLogFile(f))
      .sort();

    for (const file of files) {
      const filePath = join(runDir, file);
      const parsed = parseWireLog(filePath);
      if (!parsed) continue;
      totalMatches += 1;

      const { matchId, observerSeat, winner, frames, decisionValuesByTurn } =
        parsed;

      const replayPath = filePath.replace(/\.jsonl$/, ".replay.json");
      let replayPayload: ReplayPayload | null = null;
      if (existsSync(replayPath)) {
        try {
          replayPayload = JSON.parse(
            readFileSync(replayPath, "utf8"),
          ) as ReplayPayload;
        } catch {
          replayPayload = null;
        }
      }

      const knownCodes = extractKnownCodes(frames, replayPayload);
      const firstView = frames[0]!.view;
      const leaderIds: Record<OplaySeat, string> = {
        0: firstView.players["0"].leaderInstanceId,
        1: firstView.players["1"].leaderInstanceId,
      };
      const leaders: Record<OplaySeat, string> = {
        0: normalizeCode(firstView.instances[leaderIds[0]]?.code) ?? "",
        1: normalizeCode(firstView.instances[leaderIds[1]]?.code) ?? "",
      };
      if (!leaders[0] || !leaders[1]) continue;

      const replayCounts: Record<OplaySeat, Record<string, number> | null> = {
        0: parseReplayDeck(replayPayload, 0),
        1: parseReplayDeck(replayPayload, 1),
      };
      const seenCounts: Record<OplaySeat, Record<string, number>> = {
        0: {},
        1: {},
      };
      for (const [id, code] of knownCodes) {
        if (id === leaderIds[0] || id === leaderIds[1]) continue;
        if (id.startsWith("p0-")) {
          seenCounts[0][code] = (seenCounts[0][code] ?? 0) + 1;
        } else if (id.startsWith("p1-")) {
          seenCounts[1][code] = (seenCounts[1][code] ?? 0) + 1;
        }
      }

      let observerDeckName: string | undefined;
      if (observerSeat !== null) {
        for (const f of frames) {
          const tc = compactMap.get(`${matchId}#${f.seq}`);
          if (tc?.deck) {
            observerDeckName = tc.deck;
            break;
          }
        }
      }

      const finalCounts: Record<OplaySeat, Record<string, number>> = {
        0: replayCounts[0] ?? seenCounts[0],
        1: replayCounts[1] ?? seenCounts[1],
      };
      const padded50: Record<OplaySeat, string[]> = {
        0:
          observerSeat === 0 && observerDeckName
            ? resolveKnownDeckList(
                leaders[0],
                observerDeckName,
                finalCounts[0],
                catalogByLeader,
              )
            : padDeckTo50(leaders[0], finalCounts[0], catalogByLeader),
        1:
          observerSeat === 1 && observerDeckName
            ? resolveKnownDeckList(
                leaders[1],
                observerDeckName,
                finalCounts[1],
                catalogByLeader,
              )
            : padDeckTo50(leaders[1], finalCounts[1], catalogByLeader),
      };

      const harvestSeats: OplaySeat[] =
        seatsMode === "both" || observerSeat === null
          ? [0, 1]
          : [observerSeat === 0 ? 1 : 0];

      for (const s of harvestSeats) {
        const sortedCounts = Object.fromEntries(
          Object.entries(finalCounts[s]).sort(([a], [b]) => a.localeCompare(b)),
        );
        const knownTotal = Object.values(sortedCounts).reduce(
          (a, b) => a + b,
          0,
        );
        const seatWon = winner === s;
        const deckKey = `${leaders[s]}|${JSON.stringify(sortedCounts)}`;
        const existing = decklistMap.get(deckKey);
        if (existing) {
          existing.games += 1;
          if (seatWon) existing.wins += 1;
          else existing.losses += 1;
        } else {
          const source: "replay" | "wire" = replayCounts[s] ? "replay" : "wire";
          decklistMap.set(deckKey, {
            leader: leaders[s],
            cards: sortedCounts,
            knownCards: knownTotal,
            coverage: Number((knownTotal / 50).toFixed(3)),
            wins: seatWon ? 1 : 0,
            losses: seatWon ? 0 : 1,
            games: 1,
            source,
            curatedCandidate: knownTotal >= 32 || source === "replay",
            padded50: padded50[s],
          });
        }
      }

      const turnMeanValue = new Map<number, number>();
      for (const f of frames) {
        const tc = compactMap.get(`${matchId}#${f.seq}`);
        if (tc && typeof tc.value === "number") {
          const arr = decisionValuesByTurn.get(f.view.turnNumber) ?? [];
          arr.push(tc.value);
          decisionValuesByTurn.set(f.view.turnNumber, arr);
        }
      }
      for (const [t, vals] of decisionValuesByTurn) {
        turnMeanValue.set(t, vals.reduce((a, b) => a + b, 0) / vals.length);
      }

      const oppSummariesBySeat: Record<
        OplaySeat,
        Map<number, OppTurnSummary>
      > = {
        0: summarizeOppTurns(frames, 0, winner, knownCodes, cardRows),
        1: summarizeOppTurns(frames, 1, winner, knownCodes, cardRows),
      };

      const gameCrc =
        crc32(Buffer.from(`oplaytcg-replay-${matchId || file}`)) & 0x7fffffff;

      const capturedMidgameTurns = new Set<number>();
      const endTurn = frames[frames.length - 1]!.view.turnNumber;
      const observerLost = observerSeat !== null && winner !== observerSeat;

      for (let i = 0; i < frames.length; i++) {
        const frame = frames[i]!;
        const view = frame.view;
        const turn = view.turnNumber;

        if (
          turn >= midgameTurns.min &&
          turn <= midgameTurns.max &&
          !capturedMidgameTurns.has(turn) &&
          view.phase === "main" &&
          !view.battle &&
          openDecision(view)?.kind === "main"
        ) {
          const activeSeat = view.turnPlayer;
          const bf = backfillHandOnlyView(
            view,
            activeSeat,
            knownCodes,
            padded50[activeSeat],
            true,
          );
          if (bf.knownHandRatio >= 0.8) {
            const match: OplayMatch = {
              seat: activeSeat,
              deckLists: { 0: padded50[0], 1: padded50[1] },
              cards: new Map(),
            };
            try {
              const built = tableSnapshot(
                {
                  t: "state",
                  seq: frame.seq,
                  events: [],
                  view: bf.view,
                  ...(frame.offers && activeSeat === observerSeat
                    ? { offers: frame.offers }
                    : {}),
                },
                match,
              );
              if (built) {
                const imported = importPosition(built.snapshot);
                assertGameStateInvariants(imported.state);
                const obs = observe(
                  imported.state,
                  imported.state.activePlayer,
                );
                if (obs.legalActions.length >= 2) {
                  capturedMidgameTurns.add(turn);
                  const vNow = turnMeanValue.get(turn);
                  const vFuture = [
                    turnMeanValue.get(turn + 1),
                    turnMeanValue.get(turn + 2),
                  ].filter((x): x is number => x !== undefined);
                  const valueDrop =
                    vNow !== undefined && vFuture.length > 0
                      ? vNow - Math.min(...vFuture)
                      : 0;
                  const oversample = observerLost || valueDrop >= 0.35;
                  const record = JSON.stringify({
                    snapshot: built.snapshot,
                    matchId,
                    runDir: basename(runDir),
                    file,
                    turn,
                    endTurn,
                    turnsToEnd: endTurn - turn,
                    p1Leader: leaders[0],
                    p2Leader: leaders[1],
                    winner: playerId(winner),
                    valueDrop: Number(valueDrop.toFixed(4)),
                    oversampled: oversample,
                  });
                  midgameLines.push(record);
                  midgameUnique += 1;
                  if (oversample) {
                    midgameLines.push(record);
                    midgameOversampled += 1;
                  }
                }
              }
            } catch {
              skippedInvalidSnapshots += 1;
            }
          }
        }

        if (harvestSeats.includes(winner) && i + 1 < frames.length) {
          const dec = openDecision(view);
          if (dec && dec.player === winner && dec.kind !== "mulligan") {
            const bf = backfillHandOnlyView(
              view,
              winner,
              knownCodes,
              padded50[winner],
              true,
            );
            if (bf.knownHandRatio >= 0.8) {
              teacherAttempted += 1;
              const match: OplayMatch = {
                seat: winner,
                deckLists: { 0: padded50[0], 1: padded50[1] },
                cards: new Map(),
              };
              try {
                const built = tableSnapshot(
                  { t: "state", seq: frame.seq, events: [], view: bf.view },
                  match,
                );
                if (built) {
                  const imported = importPosition(built.snapshot);
                  assertGameStateInvariants(imported.state);
                  const seatPid = playerId(winner);
                  if (imported.state.activePlayer === seatPid) {
                    const obs = observe(imported.state, seatPid);
                    const pruned = prunedActions(obs);
                    const offered = obs.legalActions.filter(
                      (_, idx) => !pruned.has(idx),
                    );
                    if (offered.length >= 2) {
                      const nextFrame = frames[i + 1]!;
                      const chosen = matchEventToAction(
                        view,
                        nextFrame.view,
                        nextFrame.events,
                        winner,
                        offered,
                        imported.simIds,
                      );
                      if (chosen >= 0 && chosen < offered.length) {
                        const compact = compactDecision(
                          obs,
                          offered,
                          cardRows,
                          { ownDeck: countCards(padded50[winner]) },
                        );
                        const probs = new Array<number>(offered.length).fill(0);
                        probs[chosen] = 1.0;
                        teacherLines.push(
                          JSON.stringify({
                            compact,
                            probs,
                            chosen,
                            outcome: 1.0,
                            game: gameCrc,
                            leader: leaders[winner],
                          }),
                        );
                        teacherMatched += 1;
                      }
                    }
                  }
                }
              } catch {
                // Skip records that cannot be cleanly imported.
              }
            }
          }
        }

        if (view.phase !== "mulligan") {
          const activeSeat = view.turnPlayer;
          const oppSeat: OplaySeat = activeSeat === 0 ? 1 : 0;
          const oppKey = String(oppSeat) as "0" | "1";
          const tc = matchId
            ? compactMap.get(`${matchId}#${frame.seq}`)
            : undefined;
          const nxt = oppSummariesBySeat[activeSeat].get(turn + 1);
          const oppBoardIds = [
            view.players[oppKey].leaderInstanceId,
            ...view.players[oppKey].characters,
          ];

          const emitNextTurn = (
            compact: CompactDecision,
            probs: number[],
            chosen: number,
            outcome: number,
            game: number,
          ) => {
            const oppUnitTokens = compact.cards.filter(
              (row) => row[1] === 4 || row[1] === 5,
            ).length;
            if (oppUnitTokens !== oppBoardIds.length) return;
            const threat = nxt ? nxt.threat : new Array<number>(12).fill(0);
            const played = nxt ? nxt.playedRows : [];
            const boardAtk = nxt
              ? oppBoardIds.map((uid) => {
                  const pwr = nxt.attacksByUnit[uid];
                  return pwr !== undefined
                    ? [1.0, Math.min(1.0, pwr / 15000.0)]
                    : [0.0, 0.0];
                })
              : oppBoardIds.map(() => [0.0, 0.0]);
            nextTurnLines.push(
              JSON.stringify({
                compact,
                probs,
                chosen,
                outcome,
                game,
                leader: leaders[activeSeat],
                opp_leader: leaders[oppSeat],
                turn,
                seq: frame.seq,
                match_id: matchId || file,
                opp_threat: threat,
                opp_played: played,
                opp_board_atk: boardAtk,
              }),
            );
          };

          if (
            tc &&
            activeSeat === observerSeat &&
            tc.compact.options.length >= 2
          ) {
            emitNextTurn(tc.compact, tc.probs, tc.chosen, tc.outcome, tc.game);
          } else if (
            observerSeat === null &&
            i + 1 < frames.length &&
            openDecision(view)?.player === activeSeat
          ) {
            const bf = backfillHandOnlyView(
              view,
              activeSeat,
              knownCodes,
              padded50[activeSeat],
              true,
            );
            if (bf.knownHandRatio >= 0.8) {
              const match: OplayMatch = {
                seat: activeSeat,
                deckLists: { 0: padded50[0], 1: padded50[1] },
                cards: new Map(),
              };
              try {
                const built = tableSnapshot(
                  { t: "state", seq: frame.seq, events: [], view: bf.view },
                  match,
                );
                if (built) {
                  const imported = importPosition(built.snapshot);
                  assertGameStateInvariants(imported.state);
                  const seatPid = playerId(activeSeat);
                  if (imported.state.activePlayer === seatPid) {
                    const obs = observe(imported.state, seatPid);
                    const pruned = prunedActions(obs);
                    const offered = obs.legalActions.filter(
                      (_, idx) => !pruned.has(idx),
                    );
                    if (offered.length >= 2) {
                      const nextFrame = frames[i + 1]!;
                      const chosen = matchEventToAction(
                        view,
                        nextFrame.view,
                        nextFrame.events,
                        activeSeat,
                        offered,
                        imported.simIds,
                      );
                      if (chosen >= 0 && chosen < offered.length) {
                        const compact = compactDecision(
                          obs,
                          offered,
                          cardRows,
                          { ownDeck: countCards(padded50[activeSeat]) },
                        );
                        const probs = new Array<number>(offered.length).fill(0);
                        probs[chosen] = 1.0;
                        emitNextTurn(
                          compact,
                          probs,
                          chosen,
                          winner === activeSeat ? 1.0 : -1.0,
                          gameCrc,
                        );
                      }
                    }
                  }
                }
              } catch {
                // Skip records that cannot be cleanly imported.
              }
            }
          }
        }
      }
    }
  }

  const decklists = [...decklistMap.values()].sort(
    (a, b) => b.knownCards - a.knownCards || b.games - a.games,
  );
  const decklistsPath = join(outDir, "human-decklists.json");
  writeFileSync(
    decklistsPath,
    `${JSON.stringify(
      {
        totalMatches,
        uniqueLists: decklists.length,
        curatedCandidates: decklists.filter((d) => d.curatedCandidate).length,
        decklists,
      },
      null,
      2,
    )}\n`,
  );

  const midgamePath = join(outDir, "midgame-starts.jsonl");
  writeFileSync(
    midgamePath,
    midgameLines.length > 0 ? `${midgameLines.join("\n")}\n` : "",
  );

  const teacherJsonl = join(outDir, ".tmp-human-teacher.jsonl");
  const nextTurnJsonl = join(outDir, ".tmp-human-next-turn.jsonl");
  const teacherNpz = join(outDir, "human-teacher-compact.npz");
  const nextTurnNpz = join(outDir, "human-next-turn-labels.npz");

  writeFileSync(
    teacherJsonl,
    teacherLines.length > 0 ? `${teacherLines.join("\n")}\n` : "",
  );
  writeFileSync(
    nextTurnJsonl,
    nextTurnLines.length > 0 ? `${nextTurnLines.join("\n")}\n` : "",
  );

  if (!skipPack) {
    execFileSync(
      PYTHON_BIN,
      [
        "-m",
        "sys1.pack_harvest",
        "--teacher-in",
        teacherJsonl,
        "--teacher-out",
        teacherNpz,
        "--next-turn-in",
        nextTurnJsonl,
        "--next-turn-out",
        nextTurnNpz,
      ],
      { cwd: join(REPO_ROOT, "ml"), stdio: "inherit" },
    );
    unlinkSync(teacherJsonl);
    unlinkSync(nextTurnJsonl);
  }

  process.stderr.write(
    [
      `Harvest complete (${totalMatches} matches from ${replayDirs.length} dir(s)):`,
      `  1. human-decklists.json:       ${decklists.length} unique (${decklists.filter((d) => d.curatedCandidate).length} >=32/50 candidates)`,
      `  2. midgame-starts.jsonl:       ${midgameLines.length} rows (${midgameUnique} unique, ${midgameOversampled} oversampled 2x, ${skippedInvalidSnapshots} skipped)`,
      `  3. human-teacher-compact.npz:  ${teacherMatched} matched / ${teacherAttempted} attempted winning-player decisions`,
      `  4. human-next-turn-labels.npz: ${nextTurnLines.length} decisions with opponent T+1 labels`,
    ].join("\n") + "\n",
  );
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isMain) {
  let inDir = DEFAULT_IN;
  let outDir = DEFAULT_OUT;
  let skipPack = false;
  let seatsMode: SeatsMode = "auto";
  let sincePrefix: string | undefined;
  let midgameTurns = { min: 5, max: 15 };
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === "--in" && process.argv[i + 1]) {
      inDir = process.argv[++i]!;
    } else if (arg === "--out" && process.argv[i + 1]) {
      outDir = process.argv[++i]!;
    } else if (arg === "--since" && process.argv[i + 1]) {
      sincePrefix = process.argv[++i]!;
    } else if (arg === "--seats" && process.argv[i + 1]) {
      const val = process.argv[++i];
      if (val === "auto" || val === "both" || val === "opponent") {
        seatsMode = val;
      }
    } else if (arg === "--skip-pack") {
      skipPack = true;
    } else if (arg === "--turns" && process.argv[i + 1]) {
      const [min, max] = process.argv[++i]!.split("..").map(Number);
      if (Number.isInteger(min) && Number.isInteger(max))
        midgameTurns = { min: min!, max: max! };
    }
  }
  runHarvester(inDir, outDir, skipPack, seatsMode, sincePrefix, midgameTurns);
}
