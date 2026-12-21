import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";
import {
  applyAction,
  createGame,
  getLegalActions,
} from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import type { ResolvedDeck } from "@one-piece-sim/protocol";

/**
 * Random-legal-play soak for newly imported sets. Every action goes through
 * applyAction, which already asserts the transition invariants, so this
 * catches crashes, invariant breaks and dead ends (no legal action while the
 * game is undecided) that per-clause scenario tests cannot reach. Add a set
 * here when its cards land.
 */
const SETS_UNDER_SOAK = ["ST01", "ST02", "ST03", "ST04"] as const;
const GAMES_PER_PAIRING = 50;
const ACTION_CAP = 1_500;

function setDeck(set: string): ResolvedDeck {
  const cards = [...cardRegistry.values()].filter((card) =>
    card.cardNumber.startsWith(`${set}-`),
  );
  const leader = cards.find((card) => card.category === "leader");
  if (!leader) throw new Error(`${set} has no Leader`);
  const pool = cards
    .filter((card) => card.category !== "leader")
    .map((card) => card.cardNumber);
  const deck: string[] = [];
  for (let index = 0; deck.length < 50; index += 1) {
    deck.push(pool[index % pool.length]!);
  }
  return { leader: leader.cardNumber, cards: deck };
}

// mulberry32: small, seeded, good enough to pick among legal actions.
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function soak(p1: ResolvedDeck, p2: ResolvedDeck, seed: number): GameState {
  let state = createGame({
    gameId: `soak-${seed}`,
    p1,
    p2,
    seed: `soak-${seed}`,
    startingPlayer: "random",
  });
  const random = rng(seed);
  for (let step = 0; step < ACTION_CAP && state.winner === null; step += 1) {
    const actions = getLegalActions(state, state.activePlayer);
    if (actions.length === 0) {
      throw new Error(
        `dead end at turn ${state.turn}, phase ${state.phase}, seed ${seed}`,
      );
    }
    const action = actions[Math.floor(random() * actions.length)]!;
    state = applyAction(state, { ...action, revision: state.revision }).state;
  }
  return state;
}

describe("Block 1 random-play soak", () => {
  for (const left of SETS_UNDER_SOAK) {
    for (const right of SETS_UNDER_SOAK) {
      it(`${left} vs ${right}: random legal play never breaks the engine`, () => {
        let finished = 0;
        for (let game = 0; game < GAMES_PER_PAIRING; game += 1) {
          const end = soak(setDeck(left), setDeck(right), 1_000 * game + 7);
          if (end.winner !== null) finished += 1;
        }
        // Random play is slow to finish; most games still should.
        expect(finished).toBeGreaterThan(GAMES_PER_PAIRING / 2);
      });
    }
  }
});
