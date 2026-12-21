import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";
import { observe } from "@one-piece-sim/engine-core";
import { compactDecision } from "@one-piece-sim/agents/scorer";
import {
  CARD_LIFE_ORDER_COLUMN,
  CARD_REFRESH_LOCK_COLUMN,
  CARD_REST_LOCK_COLUMN,
  COMPACT_FEATURES,
  ZONES,
} from "../packages/agents/src/scorer/compact.js";
import { character, instance, scenario, type Game } from "./support/index.js";

const ROWS = new Map(
  [...cardRegistry.keys()].sort().map((number, row) => [number, row]),
);
const P1 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const P2 = "(Green) Roronoa Zoro - Starter Deck 32";
const table = (seed: string) =>
  scenario().decks(P1, P2).seed(seed).atTurn(11, { active: "p1" });
const defending = (seed: string) =>
  scenario().decks(P1, P2).seed(seed).atTurn(12, { active: "p2" });
const settle = (game: Game) => {
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
};
const encode = (game: Game, seat: "p1" | "p2" = "p1") => {
  const observation = observe(game.state, seat);
  return compactDecision(observation, observation.legalActions, ROWS);
};
const cardColumn = (game: Game, id: string, column: number) => {
  const decision = encode(game);
  const entry = observe(game.state, "p1").opponent.board.find(
    (card) => card.instanceId === id,
  );
  expect(entry).toBeDefined();
  const row = decision.cards.find(
    (candidate) =>
      candidate[0] === ROWS.get(entry!.cardNumber) &&
      candidate[1] === ZONES.indexOf("op-board"),
  );
  expect(row).toBeDefined();
  return row![2 + column];
};

describe("compact scorer experimental v7 inputs", () => {
  it("records the remaining rest lock on the exact opponent's body", () => {
    const game = table("compact-v7-rest-lock")
      .withLeader("p1", "OP12-020")
      .withHand("p1", [instance("bonney", "EB03-017")])
      .withBoard("p2", [character("frozen", "EB03-030")])
      .build();
    game.play({ type: "play-card", cardNumber: "EB03-017" });
    settle(game);
    expect(
      observe(game.state, "p1").opponent.board[0]?.cannotRestUntilTurn,
    ).toBe(12);
    expect(cardColumn(game, "frozen", CARD_REST_LOCK_COLUMN)).toBe(2);
  });

  it("records a rested body's remaining refresh lock", () => {
    const game = table("compact-v7-refresh-lock")
      .withHand("p1", [instance("bonney", "EB02-015")])
      .withBoard("p2", [character("spent", "OP06-065", { rested: true })])
      .build();
    game.play({ type: "play-card", cardNumber: "EB02-015" });
    game.play({ type: "resolve-effect", optionId: "spent" });
    settle(game);
    expect(cardColumn(game, "spent", CARD_REFRESH_LOCK_COLUMN)).toBe(2);
  });

  it.runIf(COMPACT_FEATURES.nextDon)(
    "records each side's DON!! rest booked for its next Main Phase",
    () => {
      const game = table("compact-v7-next-don")
        .withLeader("p1", "EB04-001")
        .withHand("p1", [instance("luffy", "PRB02-005")])
        .withDonDeck("p2", 5)
        .build();
      game.play({ type: "play-card", cardNumber: "PRB02-005" });
      settle(game);
      expect(encode(game).global.slice(45, 47)).toEqual([0, 1]);
    },
  );

  it.runIf(COMPACT_FEATURES.lifeOrder)(
    "writes one top-first token per visible Life card, without naming hidden cards",
    () => {
      const game = table("compact-v7-life-order")
        .withLife("p2", [
          instance("life-top", "ST32-004", { faceUp: true }),
          instance("life-hidden", "ST32-005"),
          instance("life-third", "ST32-003", { faceUp: true }),
        ])
        .build();
      const decision = encode(game);
      const ordered = decision.cards.filter(
        (row) => row[1] === ZONES.indexOf("op-life-order"),
      );
      expect(ordered.map((row) => row[0])).toEqual([
        ROWS.get("ST32-004"),
        ROWS.get("ST32-003"),
      ]);
      expect(ordered.map((row) => row[2 + CARD_LIFE_ORDER_COLUMN])).toEqual([
        1 / 3,
        1,
      ]);
      expect(
        decision.cards.some((row) => row[0] === ROWS.get("ST32-005")),
      ).toBe(false);
    },
  );

  it.runIf(COMPACT_FEATURES.replacements)(
    "records a publicly installed K.O. replacement on its controller's side",
    () => {
      const game = defending("compact-v7-replacement")
        .withHand("p1", [
          instance("event", "EB02-030"),
          instance("fodder", "EB02-001"),
        ])
        .withBoard("p1", [character("wall", "EB02-029")])
        .withBoard("p2", [character("attacker", "EB02-004")])
        .withActiveAttack(
          {
            attackerPlayerId: "p2",
            defenderPlayerId: "p1",
            attackerInstanceId: "attacker",
            targetInstanceId: "wall",
            attackPower: 9000,
            counterPower: 0,
          },
          "counter",
        )
        .build();
      game.play({ type: "activate-counter-event", eventInstanceId: "event" });
      expect(encode(game).global.slice(-2)).toEqual([1, 0]);
    },
  );
});
