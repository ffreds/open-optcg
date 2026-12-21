import { describe, expect, it } from "vitest";
import {
  character,
  copies,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

// Bandai Q&A Keywords 7 & OP09-009#1: trashing a Character does not fire [On K.O.] or K.O. watchers.

type Removal = "trash" | "ko";

const table = (seed: string) =>
  scenario()
    .decks("FIXTURE-RED", "FIXTURE-BLUE")
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable()
    .withHand("p1", [
      instance("beckman", "OP09-009"),
      instance("gatling", "ST10-016"),
    ])
    .withDeckTop("p1", copies(3, "FIX-001", "p1-deck"))
    .withDeckTop("p2", copies(3, "FIX-001", "p2-deck"));

const settle = (game: Game, victim: string): void => {
  let guard = 0;
  while (game.state.pendingEffect && guard < 20) {
    guard += 1;
    const actions = game.legalActions();
    const pick =
      actions.find(
        (action) =>
          action.type === "resolve-effect" &&
          action.option.kind === "card" &&
          action.option.card.instanceId === victim,
      ) ??
      actions.find(
        (action) =>
          action.type === "resolve-effect" &&
          action.option.kind === "confirm" &&
          action.option.choice !== "done",
      ) ??
      actions[0];
    if (!pick) throw new Error("nothing to answer");
    game.submit(pick);
  }
};

const remove = (game: Game, how: Removal, victim: string): void => {
  if (how === "trash") {
    game.play({ type: "play-card", cardNumber: "OP09-009" });
  } else {
    game.play({ type: "activate-main", sourceCardNumber: "ST10-016" });
  }
  settle(game, victim);
  expect(
    game.state.players.p2.board.some((card) => card.instanceId === victim),
  ).toBe(false);
  expect(
    game.state.players.p2.trash.some((card) => card.instanceId === victim),
  ).toBe(true);
};

describe("a trashed Character was not K.O.'d", () => {
  for (const [how, fires] of [
    ["trash", false],
    ["ko", true],
  ] as const) {
    it(`[On K.O.] ${fires ? "fires on a K.O." : "stays silent on a trash"} (OP05-046 Dalmatian)`, () => {
      const game = table(`trash-not-ko-on-ko-${how}`)
        .withBoard("p2", [character("dalmatian", "OP05-046")])
        .build();

      remove(game, how, "dalmatian");

      expect(game.state.players.p2.deck[0]?.instanceId).toBe(
        fires ? "p2-deck-2" : "p2-deck-1",
      );
    });

    it(`EB01-047 Laboon ${fires ? "draws on a K.O." : "ignores a trash"}`, () => {
      const game = table(`trash-not-ko-laboon-${how}`)
        .withBoard("p1", [character("laboon", "EB01-047")])
        .withBoard("p2", [character("victim", "FIX-002")])
        .build();

      remove(game, how, "victim");

      expect(3 - game.state.players.p1.deck.length).toBe(fires ? 1 : 0);
    });

    it(`EB04-044 Koby ${fires ? "draws on a K.O." : "ignores a trash"}`, () => {
      const game = table(`trash-not-ko-koby-${how}`)
        .withBoard("p1", [character("koby", "EB04-044")])
        .withBoard("p2", [character("victim", "FIX-002")])
        .build();

      remove(game, how, "victim");

      expect(3 - game.state.players.p1.deck.length).toBe(fires ? 1 : 0);
    });

    it(`OP13-002 Portgas.D.Ace's Leader ${fires ? "draws on a K.O." : "ignores a trash"}`, () => {
      const game = table(`trash-not-ko-ace-${how}`)
        .withLeader("p2", "OP13-002")
        .withGivenDon("p2", "p2-leader", 1)
        .withBoard("p2", [character("victim", "OP08-048")])
        .build();

      remove(game, how, "victim");

      expect(3 - game.state.players.p2.deck.length).toBe(fires ? 1 : 0);
    });

    it(`OP14-041 Boa Hancock's Leader ${fires ? "strips a Life card on a K.O." : "ignores a trash"}`, () => {
      const game = table(`trash-not-ko-hancock-${how}`)
        .withLeader("p2", "OP14-041")
        .withGivenDon("p2", "p2-leader", 1)
        .withBoard("p2", [character("victim", "OP08-048")])
        .withLife("p1", copies(2, "FIX-001", "p1-life"))
        .build();

      remove(game, how, "victim");

      expect(game.state.players.p1.life).toHaveLength(fires ? 1 : 2);
    });
  }
});
