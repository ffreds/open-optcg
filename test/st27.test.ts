import { describe, expect, it } from "vitest";
import {
  effectiveCost,
  getLegalActions,
  hasKeyword,
  playCostFromHand,
} from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import {
  character,
  copies,
  covers,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

const ST27 = "(Black) Marshall.D.Teach - Starter Deck 27";
const OPPONENT = "(Green) Roronoa Zoro - Starter Deck 32";

const table = (seed: string) =>
  scenario().decks(ST27, OPPONENT).seed(seed).atTurn(11, { active: "p1" });

const defending = (seed: string) =>
  scenario().decks(ST27, OPPONENT).seed(seed).atTurn(12, { active: "p2" });

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

const applyOptional = (game: Game) => {
  if (effectOptions(game.state).includes("apply")) {
    game.play({ type: "resolve-effect", optionId: "apply" });
  }
};

function settle(game: Game) {
  let guard = 0;
  while (game.state.pendingEffect) {
    if (guard++ > 40) throw new Error("pending effect never settled");
    game.play({ type: "resolve-effect" });
  }
}

const declineDefence = (game: Game) => {
  let guard = 0;
  while (game.state.phase === "block" || game.state.phase === "counter") {
    if (guard++ > 40) throw new Error("battle never settled");
    if (
      game.legalActions().some((action) => action.type === "resolve-trigger")
    ) {
      game.play({ type: "resolve-trigger", summary: "Add Life card to hand" });
      continue;
    }
    if (game.state.pendingEffect) {
      const options = effectOptions(game.state);
      const decline =
        options.find(
          (optionId) => optionId === "skip" || optionId === "done",
        ) ?? options.at(-1)!;
      game.play({ type: "resolve-effect", optionId: decline });
      continue;
    }
    game.pass();
  }
};

function mainOffered(game: Game, instanceId: string): boolean {
  return game
    .legalActions()
    .some(
      (action) =>
        action.type === "activate-main" &&
        action.optionId === `mechanic-main:${instanceId}`,
    );
}

describe("EB01-048 Laboon", () => {
  covers("EB01-048", "[Activate: Main]");

  it("rests to give an opponent's Character -4 cost for the turn", () => {
    const game = table("st27-laboon")
      .withBoard("p1", [character("laboon", "EB01-048")])
      .withBoard("p2", [character("target", "ST27-003")])
      .build();
    const before = effectiveCost(
      game.state,
      "p2",
      game.state.players.p2.board[0]!,
    );

    game.play({ type: "activate-main", optionId: "mechanic-main:laboon" });
    applyOptional(game);
    settle(game);

    expect(before).toBe(6);
    expect(
      effectiveCost(game.state, "p2", game.state.players.p2.board[0]!),
    ).toBe(2);
    expect(
      game.state.players.p1.board.find((card) => card.instanceId === "laboon")
        ?.rested,
    ).toBe(true);
  });

  it("is not offered once it has already rested", () => {
    const game = table("st27-laboon-rested")
      .withBoard("p1", [character("laboon", "EB01-048", { rested: true })])
      .withBoard("p2", [character("target", "ST27-003")])
      .build();

    expect(mainOffered(game, "laboon")).toBe(false);
  });
});

describe("ST27-005 Marshall.D.Teach", () => {
  covers("ST27-005", "[Activate: Main]", "[On K.O.]");

  it("rests to K.O. a Character at cost 3 or less, and reaches no further", () => {
    const game = table("st27-teach-ko")
      .withBoard("p1", [character("teach", "ST27-005")])
      .withBoard("p2", [
        character("cheap", "ST32-005"),
        character("expensive", "ST27-003"),
      ])
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-main:teach" });
    applyOptional(game);
    settle(game);

    expect(game.state.players.p2.board.map((card) => card.instanceId)).toEqual([
      "expensive",
    ]);
    expect(
      game.state.players.p1.board.find((card) => card.instanceId === "teach")
        ?.rested,
    ).toBe(true);
  });

  it("names 1 Character with no side, so its own board is a legal target", () => {
    const game = table("st27-teach-own")
      .withBoard("p1", [
        character("teach", "ST27-005"),
        character("stronger", "OP09-089"),
      ])
      .withBoard("p2", [])
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-main:teach" });
    applyOptional(game);
    settle(game);

    expect(game.state.players.p1.board.map((card) => card.instanceId)).toEqual([
      "teach",
    ]);
  });

  it("reaches a body a cost debuff has just dropped inside the ceiling", () => {
    const game = table("st27-teach-combo")
      .withBoard("p1", [
        character("laboon", "EB01-048"),
        character("teach", "ST27-005"),
      ])
      .withBoard("p2", [character("augur", "OP09-083")])
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-main:laboon" });
    applyOptional(game);
    settle(game);
    game.play({ type: "activate-main", optionId: "mechanic-main:teach" });
    applyOptional(game);
    settle(game);

    expect(game.state.players.p2.board).toHaveLength(0);
  });

  it("adds a black card back from the trash when it is K.O.'d", () => {
    const game = defending("st27-teach-onko")
      .withBoard("p1", [character("teach", "ST27-005", { rested: true })])
      // Uses a black card absent from ST-27 so the assertion cannot pass on an opening-hand copy.
      .withTrash("p1", [instance("devon", "OP09-084")])
      .withBoard("p2", [character("killer", "OP09-004")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "killer",
      targetInstanceId: "teach",
    });
    declineDefence(game);
    settle(game);

    expect(game.state.players.p1.hand.map((card) => card.cardNumber)).toContain(
      "OP09-084",
    );
    expect(
      game.state.players.p1.trash.map((card) => card.cardNumber),
    ).toContain("ST27-005");
  });
});

describe("ST27-003 Kuzan", () => {
  covers("ST27-003", "[Blocker]", "[On K.O.]");

  it("carries its printed [Blocker]", () => {
    const game = table("st27-kuzan-blocker")
      .withBoard("p1", [character("kuzan", "ST27-003")])
      .build();

    expect(hasKeyword(game.state, "p1", "kuzan", "Blocker")).toBe(true);
  });

  it("plays a Blackbeard Pirates body of cost 5 or less out of the trash, rested", () => {
    const game = defending("st27-kuzan-onko")
      .withBoard("p1", [character("kuzan", "ST27-003", { rested: true })])
      .withTrash("p1", [
        instance("burgess", "OP09-086"),
        instance("spare-kuzan", "ST27-003"),
      ])
      .withBoard("p2", [character("killer", "OP12-002")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "killer",
      targetInstanceId: "kuzan",
    });
    declineDefence(game);
    settle(game);

    const board = game.state.players.p1.board;
    expect(board.map((card) => card.instanceId)).toEqual(["burgess"]);
    expect(board[0]!.rested).toBe(true);
  });
});

describe("PRB02-015 Shiryu", () => {
  covers("PRB02-015", "static", "[On K.O.]");

  it("gains [Blocker] and +4 cost behind a Blackbeard Pirates Leader", () => {
    const game = table("st27-shiryu-static")
      .withBoard("p1", [character("shiryu", "PRB02-015")])
      .build();

    expect(hasKeyword(game.state, "p1", "shiryu", "Blocker")).toBe(true);
    expect(
      effectiveCost(game.state, "p1", game.state.players.p1.board[0]!),
    ).toBe(8);
  });

  it("has neither half behind a Leader without the type", () => {
    const game = scenario()
      .decks(OPPONENT, ST27)
      .seed("st27-shiryu-off")
      .atTurn(11, { active: "p1" })
      .withBoard("p1", [character("shiryu", "PRB02-015")])
      .build();

    expect(hasKeyword(game.state, "p1", "shiryu", "Blocker")).toBe(false);
    expect(
      effectiveCost(game.state, "p1", game.state.players.p1.board[0]!),
    ).toBe(4);
  });

  it("K.O.s an opponent's Character by base cost when it dies", () => {
    const game = defending("st27-shiryu-onko")
      .withBoard("p1", [character("shiryu", "PRB02-015", { rested: true })])
      // Uses EB01-048 Laboon (base cost 4) instead of OP09-086 Burgess because Burgess is immune to opponent effect K.O.
      .withBoard("p2", [
        character("laboon", "EB01-048"),
        character("killer", "OP12-002"),
      ])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "killer",
      targetInstanceId: "shiryu",
    });
    declineDefence(game);
    settle(game);

    expect(game.state.players.p2.board.map((card) => card.instanceId)).toEqual([
      "killer",
    ]);
  });

  it("K.O.s nothing when the Leader is not a Blackbeard Pirate", () => {
    const game = scenario()
      .decks(OPPONENT, ST27)
      .seed("st27-shiryu-onko-off")
      .atTurn(12, { active: "p2" })
      .withBoard("p1", [character("shiryu", "PRB02-015", { rested: true })])
      .withBoard("p2", [
        character("laboon", "EB01-048"),
        character("killer", "OP09-093"),
      ])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "killer",
      targetInstanceId: "shiryu",
    });
    declineDefence(game);
    settle(game);

    expect(game.state.players.p2.board.map((card) => card.instanceId)).toEqual([
      "laboon",
      "killer",
    ]);
  });
});

describe("PRB02-014 Sabo", () => {
  covers("PRB02-014", "static", "[Blocker]");

  it("carries its printed [Blocker]", () => {
    const game = table("st27-sabo-blocker")
      .withBoard("p1", [character("sabo", "PRB02-014")])
      .build();

    expect(hasKeyword(game.state, "p1", "sabo", "Blocker")).toBe(true);
  });

  it("costs 3 in hand at 15 cards in the trash, and 6 below it", () => {
    const deep = table("st27-sabo-deep")
      .withHand("p1", [instance("sabo", "PRB02-014")])
      .withTrash("p1", copies(15, "OP09-096", "st27-trash"))
      .build();
    expect(playCostFromHand(deep.state, "p1", "PRB02-014", 6)).toBe(3);

    const shallow = table("st27-sabo-shallow")
      .withHand("p1", [instance("sabo", "PRB02-014")])
      .withTrash("p1", copies(14, "OP09-096", "st27-trash"))
      .build();
    expect(playCostFromHand(shallow.state, "p1", "PRB02-014", 6)).toBe(6);

    const played = table("st27-sabo-board")
      .withBoard("p1", [character("sabo", "PRB02-014")])
      .withTrash("p1", copies(15, "OP09-096", "st27-trash"))
      .build();
    expect(
      effectiveCost(played.state, "p1", played.state.players.p1.board[0]!),
    ).toBe(6);
  });
});
