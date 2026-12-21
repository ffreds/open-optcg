import { describe, expect, it } from "vitest";
import {
  archetypeOf,
  attacksAreLethal,
  incomingLeaderDamages,
  registeredDecks,
  tactics,
  tacticsFor,
} from "@one-piece-sim/agents/local";
import {
  applyAction,
  createGame,
  getLegalActions,
  observe,
  toGameAction,
  type GameState,
} from "@one-piece-sim/engine-core";
import {
  SELECTABLE_DECK_IDS,
  deckManifests,
  resolveDeck,
} from "@one-piece-sim/decks";
import type { GameObservation } from "@one-piece-sim/protocol";

function sweep(
  p1Deck: string,
  p2Deck: string,
  seed: string,
  check: (observation: GameObservation) => void,
): number {
  let state: GameState = createGame({
    gameId: `tactics-${p1Deck}-${p2Deck}`,
    p1: resolveDeck(p1Deck),
    p2: resolveDeck(p2Deck),
    seed,
  });
  let seen = 0;
  for (let step = 0; step < 400; step += 1) {
    const seat = state.activePlayer;
    const actions = getLegalActions(state, seat);
    if (actions.length === 0) break;
    check(observe(state, seat));
    seen += 1;
    const chosen = actions[0]!;
    if (state.phase === "finished") break;
    state = applyAction(state, toGameAction(chosen, state.revision)).state;
  }
  return seen;
}

describe("archetype coverage", () => {
  it("classifies every deck that registers a policy", () => {
    const decks = registeredDecks();
    expect(decks.length).toBeGreaterThan(5);
    const unknown = decks.filter((leader) => archetypeOf(leader) === "unknown");

    expect(unknown).toEqual([]);
  });

  it("classifies the Leader of every selectable deck", () => {
    expect(SELECTABLE_DECK_IDS.length).toBeGreaterThan(5);
    const unknown = SELECTABLE_DECK_IDS.filter(
      (deck) => archetypeOf(deckManifests[deck]!.leader) === "unknown",
    );
    expect(unknown).toEqual([]);
  });
});

describe("derived tactics facts", () => {
  const pairs: ReadonlyArray<readonly [string, string, string]> = [
    [
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Purple) Charlotte Katakuri - Starter Deck 34",
      "tactics-ST31",
    ],
    [
      "(Blue) Kuzan - Starter Deck 33",
      "(Yellow) Eustass Kid - Starter Deck 36",
      "tactics-ST33",
    ],
    [
      "(Purple) Enel - Official Feature Deck",
      "(Green) Roronoa Zoro - Starter Deck 32",
      "tactics-OP16-ENEL-SHONEN",
    ],
    [
      "(Blue/Yellow) Nami - Official Feature Deck",
      "(Red/Black) Sabo - Starter Deck 35",
      "tactics-OP16-NAMI-6738",
    ],
  ];

  it("holds its invariants across real games", () => {
    let observations = 0;
    for (const [left, right, seed] of pairs) {
      observations += sweep(left, right, seed, (observation) => {
        const t = tactics(observation);

        expect(t.donNextTurn).toBeGreaterThanOrEqual(t.donOnField);
        expect(t.donNextTurn).toBeLessThanOrEqual(10);

        expect(t.maxLeaderHits).toBeLessThanOrEqual(t.viableAttacks.length);
        expect(t.leaderAttacks.length).toBe(t.maxLeaderHits);

        expect(t.incomingLeaderAttacks).toBeGreaterThanOrEqual(0);
        expect(t.incomingLeaderAttacks).toBeLessThanOrEqual(
          observation.opponent.board.length + 1,
        );
        expect(t.facingLethal).toBe(
          attacksAreLethal(
            incomingLeaderDamages(observation),
            observation.self.lifeCount,
          ),
        );
        if (t.facingLethal) {
          expect(t.incomingLeaderDamage).toBeGreaterThan(
            observation.self.lifeCount - 1,
          );
        }

        if (t.lethalInRange) {
          expect(t.maxLeaderHits).toBeGreaterThanOrEqual(t.opponentLife);
          expect(t.opponentLife).toBeGreaterThan(0);
          expect(observation.opponent.board.some((card) => card.blocker)).toBe(
            false,
          );
        }

        expect(t.trash).toHaveLength(observation.self.trash.length);

        const total = (board: GameObservation["self"]["board"]): number =>
          board.reduce((sum, card) => sum + card.currentPower, 0);
        expect(t.selfBoardPower).toBe(total(observation.self.board));
        expect(t.opponentBoardPower).toBe(total(observation.opponent.board));
      });
    }
    expect(observations).toBeGreaterThan(100);
  });
});

describe("attacksAreLethal", () => {
  it("needs one attack more than it takes to empty the Life stack", () => {
    expect(attacksAreLethal([1, 1], 2)).toBe(false);
    expect(attacksAreLethal([1, 1, 1], 2)).toBe(true);
  });

  it("does not let a [Double Attack] swing win from 1 Life", () => {
    expect(attacksAreLethal([2], 1)).toBe(false);
    expect(attacksAreLethal([2], 2)).toBe(false);
    expect(attacksAreLethal([2, 1], 2)).toBe(true);
    expect(attacksAreLethal([2, 1], 1)).toBe(true);
  });

  it("reads the same whichever order the attacks are given in", () => {
    expect(attacksAreLethal([1, 1, 2], 3)).toBe(true);
    expect(attacksAreLethal([2, 1, 1], 3)).toBe(true);
    expect(attacksAreLethal([2, 1, 1], 4)).toBe(false);
  });

  it("wins from 0 Life with any attack at all, and never with none", () => {
    expect(attacksAreLethal([1], 0)).toBe(true);
    expect(attacksAreLethal([], 0)).toBe(false);
    expect(attacksAreLethal([], 3)).toBe(false);
  });
});

describe("hand, board and activation vocabulary", () => {
  it("counts copies and offered activations off the observation", () => {
    let checked = 0;
    sweep(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Blue) Kuzan - Starter Deck 33",
      "tactics-vocabulary-1",
      (observation) => {
        const t = tactics(observation);
        for (const card of observation.self.hand) {
          expect(t.copiesInHand(card.cardNumber)).toBe(
            observation.self.hand.filter(
              (held) => held.cardNumber === card.cardNumber,
            ).length,
          );
        }
        for (const card of observation.self.board) {
          expect(t.copiesOnBoard(card.cardNumber)).toBe(
            observation.self.board.filter(
              (body) => body.cardNumber === card.cardNumber,
            ).length,
          );
        }
        expect(t.copiesInHand("no-such-card")).toBe(0);
        expect(t.copiesOnBoard("no-such-card")).toBe(0);
        const offered = observation.legalActions.filter(
          (action) => action.type === "activate-main",
        );
        expect(t.activations).toEqual(offered);
        for (const action of t.activations) {
          expect(t.activationOffered(action.sourceCardNumber)).toBe(true);
          checked += 1;
        }
        expect(t.activationOffered("no-such-card")).toBe(false);
      },
    );
    expect(checked).toBeGreaterThan(0);
  });

  it("derives Tactics once per observation object", () => {
    sweep(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Blue) Kuzan - Starter Deck 33",
      "tactics-vocabulary-2",
      (observation) => {
        expect(tacticsFor(observation)).toBe(tacticsFor(observation));
        expect(tacticsFor({ ...observation })).not.toBe(
          tacticsFor(observation),
        );
      },
    );
  });
});
