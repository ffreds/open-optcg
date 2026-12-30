import { describe, expect, it } from "vitest";
import type { GameState } from "@one-piece-sim/engine-core";
import type { PlayerId } from "@one-piece-sim/protocol";
import { SELECTABLE_DECK_IDS } from "@one-piece-sim/decks";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import { Judge, type DecisionRecord } from "../tools/judge/judge.js";
import { officiate, officiateFile } from "../tools/judge/officiate.js";
import {
  engineRecord,
  referenceFrom,
  type OfficialCard,
} from "../tools/judge/official-cards.js";
import {
  character,
  instance,
  requireAction,
  scenario,
  type ActionMatcher,
  type Game,
} from "./support/index.js";

/** Official records for a test: the engine's numbers with the words given here. */
const reference = (
  records: Record<string, Partial<OfficialCard>> = { "ST32-002": {} },
) =>
  referenceFrom(
    Object.entries(records).map(([id, record]) => ({
      ...engineRecord(id),
      ...record,
    })),
    "test",
  );

const table = (seed: string) =>
  scenario()
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable()
    .withDeckTop("p1", [
      instance("p1-a", "ST31-002"),
      instance("p1-b", "ST31-002"),
    ])
    .withDeckTop("p2", [
      instance("p2-a", "ST32-004"),
      instance("p2-b", "ST32-004"),
    ]);

/**
 * One legal decision, passed to the judge after `tamper` has broken it: the
 * way an engine fault or an altered match file would look.
 */
function judge(
  game: Game,
  matcher: ActionMatcher,
  tamper: (record: DecisionRecord) => void = () => undefined,
  cards = reference(),
): string[] {
  const before = game.state;
  const offered = game.legalActions();
  const action = requireAction(before, matcher);
  game.submit(action);
  const record = structuredClone({
    before,
    offered,
    action,
    after: game.state,
    events: [...game.events],
  });
  tamper(record);
  const official = new Judge(cards);
  official.watch(record);
  return official.rulings
    .filter((ruling) => ruling.severity === "illegal")
    .map((ruling) => ruling.key.split("|").slice(0, 2).join(" "));
}

const seatOf = (state: GameState, seat: PlayerId) => state.players[seat];

describe("the judge accepts legal play", () => {
  it("finds nothing illegal in whole games between the rules agents", async () => {
    for (const game of [0, 1, 2]) {
      const p1Deck = SELECTABLE_DECK_IDS[game * 7]!;
      const p2Deck = SELECTABLE_DECK_IDS[game * 13 + 5]!;
      const agents = {
        p1: createRulesAgent(p1Deck),
        p2: createRulesAgent(p2Deck),
      };
      const result = await officiate(
        {
          p1Deck,
          p2Deck,
          p1Controller: "rules",
          p2Controller: "rules",
          seed: `judge-test-${game}`,
          startingPlayer: "random",
        },
        referenceFrom([], "test"),
        (observation) =>
          agents[observation.activePlayer].chooseAction(observation),
      );
      expect(result.finished).toBe(true);
      expect(
        result.judge.rulings.filter(({ severity }) => severity === "illegal"),
      ).toEqual([]);
    }
  });

  it("lets an attacked Character given [Blocker] block for itself (OP16-048#1)", () => {
    const game = table("judge-self-block")
      .withDon("p1", { active: 5 })
      .withHand("p1", [instance("whip", "EB04-050")])
      .withBoard("p1", [character("drake", "OP11-017")])
      .withBoard("p2", [
        character("buggy", "OP16-048"),
        character("prisoner", "OP16-042"),
      ])
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "EB04-050" });
    game.play({ type: "resolve-effect", optionId: "drake" });
    game.play({ type: "attack", targetInstanceId: "prisoner" });
    game.play({ type: "resolve-effect", optionId: "prisoner" });
    const cards = reference({
      "OP16-048": {
        effect: "Your [Prisoner of Impel Down] cards gain [Blocker].",
      },
    });
    expect(
      judge(
        game,
        { type: "block", blockerInstanceId: "prisoner" },
        undefined,
        cards,
      ),
    ).toEqual([]);
  });
});

/**
 * Legal plays from the nightly robot run of 2026-12-24 that the judge called
 * illegal. Each card's words here are only the phrase the judge reads.
 */
describe("the judge accepts legal play it once misread", () => {
  it("a K.O. of the opponent's Stage, which is not the player's own (OP13-098)", () => {
    const game = table("judge-opponent-stage")
      .withLeader("p1", "OP13-079")
      .withDon("p1", { active: 3 })
      .withHand("p1", [instance("never", "OP13-098")])
      .withStage("p2", instance("throne", "OP13-099"))
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "OP13-098" });
    const cards = reference({
      "OP13-098": {
        effect: "K.O. up to 1 of your opponent's Stages with a cost of 7.",
      },
    });
    expect(
      judge(game, { summary: "Choose The Empty Throne" }, undefined, cards),
    ).toEqual([]);
  });

  it("Marco's own player choosing which card the opponent's Fire Fist K.O.s (OP15-020, OP16-014)", () => {
    const game = table("judge-fire-fist-marco")
      .withDon("p1", { active: 8 })
      .withHand("p1", [
        instance("fist", "OP15-020"),
        instance("spare-a", "ST31-002"),
        instance("spare-b", "ST31-002"),
      ])
      .withBoard("p2", [character("marco", "OP16-014")])
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "OP15-020" });
    game.play({ summary: "Choose Marco" });
    game.play({ summary: "Activate Fire Fist [OP15-020] [Main]" });
    game.play({ type: "resolve-effect", optionId: "spare-a" });
    game.play({ type: "resolve-effect", optionId: "spare-b" });
    game.play({ summary: "Choose Marco" });
    expect(game.state.activePlayer).toBe("p2");
    const cards = reference({
      "OP15-020": {
        effect:
          "K.O. up to 1 of your opponent's Characters with 0 power or less.",
      },
    });
    expect(judge(game, { summary: "K.O. Marco" }, undefined, cards)).toEqual(
      [],
    );
  });

  it("a Prisoner blocking with Buggy's [Blocker] after Buggy has gone (OP16-048)", () => {
    const game = table("judge-blocker-outlasts-buggy")
      .withBoard("p1", [
        character("first", "EB04-007"),
        character("second", "EB04-007"),
      ])
      .withBoard("p2", [
        character("buggy", "OP16-048", { rested: true }),
        character("prisoner", "OP16-042"),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "first",
      targetInstanceId: "buggy",
    });
    game.play({ type: "resolve-effect", optionId: "prisoner" });
    game.pass();
    game.pass();
    game.play({ type: "attack", attackerInstanceId: "second" });
    expect(
      judge(game, { type: "block", blockerInstanceId: "prisoner" }),
    ).toEqual([]);
  });

  it("a Character's own +2000 and the opponent's −1000 aura together (OP13-068, OP09-004)", () => {
    const game = table("judge-power-sum")
      .withDon("p2", { rested: 8 })
      .withBoard("p1", [
        character("shanks", "OP09-004"),
        character("attacker", "EB04-007"),
      ])
      .withBoard("p2", [character("bullet", "OP13-068", { rested: true })])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "bullet",
    });
    game.pass();
    const cards = reference({
      "OP13-068": { effect: "With 8 DON!! this gains +2000 power." },
      "OP09-004": { effect: "Opponent's Characters get \u22121000 power." },
    });
    expect(
      judge(
        game,
        (action) => /^Resolve battle/.test(action.summary),
        undefined,
        cards,
      ),
    ).toEqual([]);
  });
});

/**
 * Legal plays from the nightly robot run of 2026-12-30 that the judge called
 * illegal.
 */
describe("the judge reads a switched-off keyword and a second named pick", () => {
  it("a block against [Unblockable] once that attacker's effects are negated (OP16-032, OP16-119)", () => {
    const game = table("judge-negated-unblockable")
      .withLeader("p1", "OP16-022")
      .withBoard("p1", [
        character("hancock", "OP16-032", { playedTurn: 1 }),
        character("brook", "OP15-032", { playedTurn: 1 }),
      ])
      .withBoard("p2", [character("guard", "OP16-088")])
      .withLife("p2", [
        instance("teach", "OP16-119"),
        instance("spare", "ST32-004"),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "hancock",
      targetInstanceId: "p2-leader",
    });
    while (game.state.phase === "block" || game.state.phase === "counter")
      game.pass();
    while (game.state.activePlayer === "p2") {
      const options = game.legalActions();
      game.submit(
        options.find((action) =>
          /Activate Trigger|Choose Boa Hancock/.test(action.summary),
        ) ??
          options.find((action) => action.type === "resolve-effect") ??
          options[0]!,
      );
    }
    game.play({ type: "activate-main", sourceInstanceId: "brook" });
    game.play({ summary: "Choose Boa Hancock" });
    game.play({
      type: "attack",
      attackerInstanceId: "hancock",
      targetInstanceId: "p2-leader",
    });
    const cards = reference({
      "OP16-032": { effect: "[Unblockable]" },
      "OP16-088": { effect: "[Blocker]" },
    });
    expect(
      judge(
        game,
        { type: "block", blockerInstanceId: "guard" },
        undefined,
        cards,
      ),
    ).toEqual([]);
  });

  it("Koala playing the [Nico Robin] its text names beside the Revolutionary Army pick (EB03-042, OP12-087)", () => {
    const game = table("judge-koala-robin")
      .withBoard("p1", [character("attacker", "OP16-108", { playedTurn: 1 })])
      .withBoard("p2", [character("koala", "EB03-042", { rested: true })])
      .withTrash("p2", [instance("robin", "OP12-087")])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "koala",
    });
    while (game.state.phase === "block" || game.state.phase === "counter")
      game.pass();
    const cards = reference({
      "EB03-042": {
        effect:
          "[On K.O.] Play up to 1 {Revolutionary Army} type Character card with a cost of 6 or less other than [Koala] or up to 1 [Nico Robin] with a cost of 6 or less from your trash.",
      },
    });
    expect(
      judge(
        game,
        { type: "resolve-effect", optionId: "robin" },
        undefined,
        cards,
      ),
    ).toEqual([]);
  });
});

describe("the judge flags planted illegal moves", () => {
  const playing = (seed: string) =>
    table(seed)
      .withDon("p1", { active: 5 })
      .withHand("p1", [instance("held", "EB05-015")])
      .withBoard("p1", [character("ready", "ST32-004")])
      .withBoard("p2", [
        character("standing", "ST32-004"),
        character("tapped", "ST32-004", { rested: true }),
      ])
      .build();

  it("and stays quiet on the same moves made legally", () => {
    for (const move of [
      { type: "play-card", cardNumber: "EB05-015" },
      { type: "attack", targetInstanceId: "tapped" },
      { type: "attack", attackerInstanceId: "ready" },
    ] as const)
      expect(judge(playing(`judge-control-${move.type}`), move)).toEqual([]);
  });

  it("a card played without paying for it", () => {
    expect(
      judge(
        playing("judge-free-card"),
        { type: "play-card", cardNumber: "EB05-015" },
        ({ before, after }) => {
          const player = seatOf(after, "p1");
          player.activeDon = seatOf(before, "p1").activeDon;
          player.restedDon = seatOf(before, "p1").restedDon;
        },
      ),
    ).toContain("2-7-2 cost paid");
  });

  it("an attack on an active Character", () => {
    expect(
      judge(
        playing("judge-active-target"),
        { type: "attack", targetInstanceId: "tapped" },
        ({ before }) => {
          for (const card of seatOf(before, "p2").board) card.rested = false;
        },
      ),
    ).toContain("7-1-1-2 active Character attacked");
  });

  it("an attack by a Character played this turn without [Rush]", () => {
    expect(
      judge(
        playing("judge-no-rush"),
        { type: "attack", attackerInstanceId: "ready" },
        ({ before }) => {
          seatOf(before, "p1").board[0]!.playedTurn = before.turn;
        },
      ),
    ).toContain("3-7-4 attacked the turn it was played");
  });

  it("a move made on the other player's turn", () => {
    expect(
      judge(
        playing("judge-stolen-turn"),
        { type: "play-card", cardNumber: "EB05-015" },
        ({ before }) => {
          before.turnPlayerId = "p2";
        },
      ),
    ).toContain("6-5-2 play a card outside the main phase");
  });

  it("a card drawn from nowhere", () => {
    expect(
      judge(
        playing("judge-extra-draw"),
        { type: "play-card", cardNumber: "EB05-015" },
        ({ after }) => {
          const player = seatOf(after, "p1");
          player.hand.push(player.deck.shift()!);
        },
      ),
    ).toContain("3-1 moved deck to hand without a cause");
  });

  it("a card the official record prices higher than was paid", () => {
    expect(
      judge(
        playing("judge-wrong-cost"),
        { type: "play-card", cardNumber: "EB05-015" },
        undefined,
        reference({ "EB05-015": { cost: 9 } }),
      ),
    ).toContain("2-7-2 cost paid");
  });

  it("a rested Character blocking, and a Character without [Blocker]", () => {
    const attack = () => {
      const game = table("judge-block")
        .withBoard("p1", [character("attacker", "ST32-002")])
        .withBoard("p2", [character("blocker", "OP09-093")])
        .build();
      game.play({ type: "attack", targetInstanceId: "p2-leader" });
      return game;
    };
    const block = { type: "block", blockerInstanceId: "blocker" } as const;
    const text = (effect: string) => reference({ "OP09-093": { effect } });

    expect(judge(attack(), block, undefined, text("[Blocker]"))).toEqual([]);
    expect(judge(attack(), block, undefined, text(""))).toContain(
      "10-1-4-1 no [Blocker]",
    );
    expect(
      judge(
        attack(),
        block,
        ({ before }) => {
          seatOf(before, "p2").board[0]!.rested = true;
        },
        text("[Blocker]"),
      ),
    ).toContain("10-1-4-1 rested blocker");
  });
});

describe("the judge reads a saved match", () => {
  it("names a recorded move that was not legal at that point", async () => {
    const [p1Deck, p2Deck] = SELECTABLE_DECK_IDS;
    const file = [
      {
        kind: "header",
        version: 1,
        config: {
          p1Deck,
          p2Deck,
          p1Controller: "human",
          p2Controller: "rules",
          seed: "judge-file",
          startingPlayer: "p1",
        },
        events: [],
      },
      { kind: "decision", actionId: "attack:nothing" },
    ]
      .map((line) => JSON.stringify(line))
      .join("\n");
    const result = await officiateFile(file, referenceFrom([], "test"), true);
    expect(result.stopped).toContain("attack:nothing");
  });
});
