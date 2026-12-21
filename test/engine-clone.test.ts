import { describe, expect, it } from "vitest";
import {
  applyAction,
  cloneGameData,
  createGame,
  getLegalActions,
  type GameState,
} from "@one-piece-sim/engine-core";
import { resolveDeck } from "@one-piece-sim/decks";

describe("cloneGameData", () => {
  it("copies plain data the way structuredClone does", () => {
    const value = {
      nested: { list: [1, "two", true, null, { deep: [] as number[] }] },
      absent: undefined,
      zero: 0,
      empty: "",
    };
    const copy = cloneGameData(value);
    expect(copy).toStrictEqual(structuredClone(value));
    expect(Object.keys(copy)).toContain("absent");
  });

  it("copies rather than shares every level it touches", () => {
    const value = { board: [{ don: ["a"] }] };
    const copy = cloneGameData(value);
    expect(copy).not.toBe(value);
    expect(copy.board).not.toBe(value.board);
    expect(copy.board[0]).not.toBe(value.board[0]);
    expect(copy.board[0]!.don).not.toBe(value.board[0]!.don);
  });

  it("hands anything that is not plain data to structuredClone", () => {
    const value = { when: new Date(0), tally: new Map([["a", 1]]) };
    const copy = cloneGameData(value);
    expect(copy.when).toBeInstanceOf(Date);
    expect(copy.when.getTime()).toBe(0);
    expect(copy.tally).toBeInstanceOf(Map);
    expect(copy.tally.get("a")).toBe(1);
    expect(copy.tally).not.toBe(value.tally);
  });

  it("matches structuredClone at every state of a played game", () => {
    let state: GameState = createGame({
      gameId: "clone-parity",
      p1: resolveDeck("FIXTURE-RED"),
      p2: resolveDeck("FIXTURE-BLUE"),
      seed: "clone-parity-seed",
    });
    let compared = 0;
    for (let step = 0; step < 200 && state.phase !== "finished"; step += 1) {
      expect(cloneGameData(state)).toStrictEqual(structuredClone(state));
      compared += 1;
      const offered = getLegalActions(state, state.activePlayer);
      const next = offered[0];
      if (!next) break;
      state = applyAction(state, { ...next, revision: state.revision }).state;
    }
    expect(compared).toBeGreaterThan(50);
  });
});
