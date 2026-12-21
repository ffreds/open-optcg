import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import { character, copies, instance, scenario } from "./support/index.js";

const SENGOKU_LEADER = "OP16-060";
const SENGOKU_DECK = "(Purple) Sengoku - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

const KUZAN = "OP16-063";
const SAKAZUKI = "OP16-065";
const CHEAP_BODY = "OP16-064";

const agent = () => new RegistryRulesAgent(SENGOKU_LEADER);

function sengokuTurn(options: {
  hand: ReturnType<typeof instance>[];
  board?: ReturnType<typeof character>[];
  donDeck?: number;
}) {
  const posed = scenario()
    .decks(SENGOKU_DECK, OPPONENT)
    .seed("op16-sengoku-policy")
    .bareTable()
    .atTurn(11, { active: "p1" })
    .withLife("p1", copies(4, CHEAP_BODY, "p1-life"))
    .withLife("p2", copies(4, "ST34-002", "p2-life"))
    .withBoard("p1", options.board ?? [])
    .withBoard("p2", [])
    .withHand("p1", options.hand);
  return options.donDeck === undefined
    ? posed.build()
    : posed.withDonDeck("p1", options.donDeck).build();
}

describe("the Leader's eight-DON!! activation", () => {
  it("cashes it ahead of developing, with two Admiral names in hand", async () => {
    // Koby in hand creates a competing play-card; without it the test passes even with op16-sengoku disabled.
    const game = sengokuTurn({
      hand: [
        instance("kuzan", KUZAN),
        instance("sakazuki", SAKAZUKI),
        instance("koby", CHEAP_BODY),
      ],
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: SENGOKU_LEADER,
    });
  });

  it("develops instead with only one Admiral name in hand", async () => {
    const game = sengokuTurn({
      hand: [
        instance("kuzan", KUZAN),
        instance("kuzan-2", KUZAN),
        instance("koby", CHEAP_BODY),
      ],
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).not.toMatchObject({
      type: "activate-main",
      sourceCardNumber: SENGOKU_LEADER,
    });
  });
});

describe("Sakazuki's ramp", () => {
  it("takes the net DON!! before spending DON!! on a body", async () => {
    const game = sengokuTurn({
      hand: [instance("koby", CHEAP_BODY), instance("kuzan", KUZAN)],
      board: [character("sakazuki", SAKAZUKI)],
      donDeck: 2,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: SAKAZUKI,
    });
  });

  it("yields to the Leader's activation on the payoff turn", async () => {
    const game = sengokuTurn({
      hand: [instance("kuzan", KUZAN), instance("sakazuki-hand", SAKAZUKI)],
      board: [character("sakazuki", SAKAZUKI)],
      donDeck: 2,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: SENGOKU_LEADER,
    });
  });
});

const BORSALINO = "OP16-073";
const SENGOKU_BODY = "OP16-066";
const TSURU = "OP16-067";
const MAMARAGAN = "OP15-078";
const THREE_ADMIRALS = "OP16-076";
const MARINEFORD = "OP16-078";
const VANILLA = "OP16-062";
const GARP = "OP16-075";

function sengokuTurnWith(options: {
  hand: ReturnType<typeof instance>[];
  board?: ReturnType<typeof character>[];
  donDeck?: number;
  deckTop?: ReturnType<typeof instance>[];
  stage?: ReturnType<typeof instance>;
  opponentBoard?: ReturnType<typeof character>[];
}) {
  const posed = scenario()
    .decks(SENGOKU_DECK, OPPONENT)
    .seed("op16-sengoku-policy")
    .bareTable()
    .atTurn(11, { active: "p1" })
    .withLife("p1", copies(4, CHEAP_BODY, "p1-life"))
    .withLife("p2", copies(4, "ST34-002", "p2-life"))
    .withBoard("p1", options.board ?? [])
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand);
  if (options.deckTop) posed.withDeckTop("p1", options.deckTop);
  if (options.stage) posed.withStage("p1", options.stage);
  if (options.donDeck !== undefined) posed.withDonDeck("p1", options.donDeck);
  return posed.build();
}

describe("searches", () => {
  it("takes the Admiral name the hand is missing over the Event beside it", async () => {
    const game = sengokuTurnWith({
      hand: [instance("koby", CHEAP_BODY), instance("kuzan", KUZAN)],
      deckTop: [
        instance("top-event", THREE_ADMIRALS),
        instance("top-sakazuki", SAKAZUKI),
        instance("top-kuzan", KUZAN),
        instance("top-vanilla-1", VANILLA),
        instance("top-vanilla-2", VANILLA),
      ],
    });
    game.play({ type: "play-card", cardInstanceId: "koby" });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      optionCardNumber: SAKAZUKI,
    });
  });
});

function afterSengokuDraws(hand: ReturnType<typeof instance>[]) {
  const game = sengokuTurnWith({
    hand: [instance("sengoku-body", SENGOKU_BODY), ...hand],
    deckTop: [instance("drawn-1", VANILLA), instance("drawn-2", VANILLA)],
    donDeck: 2,
  });
  game.play({ type: "play-card", cardInstanceId: "sengoku-body" });
  return game;
}

describe("hand costs", () => {
  it("does not pitch the only copy of an Admiral name", async () => {
    const game = afterSengokuDraws([instance("kuzan", KUZAN)]);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("resolve-effect");
    expect(action).not.toMatchObject({ optionCardNumber: KUZAN });
  });

  it("pitches The Three Admirals!! first while no Admiral is on the board", async () => {
    const game = afterSengokuDraws([
      instance("kuzan", KUZAN),
      instance("event", THREE_ADMIRALS),
    ]);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      optionCardNumber: THREE_ADMIRALS,
    });
  });
});

describe("Kuzan's DON!! −1", () => {
  it("is left alone when the opponent has no [Blocker]", async () => {
    const game = sengokuTurnWith({
      hand: [],
      board: [character("kuzan", KUZAN)],
      opponentBoard: [character("big", VANILLA)],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).not.toMatchObject({
      type: "activate-main",
      sourceCardNumber: KUZAN,
    });
  });

  it("is paid against a [Blocker]", async () => {
    const game = sengokuTurnWith({
      hand: [],
      board: [character("kuzan", KUZAN)],
      opponentBoard: [character("blocker", "OP16-070")],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: KUZAN,
    });
  });
});

describe("DON!! for a card", () => {
  it("leaves Mamaragan's Main alone below the DON!! cap", async () => {
    const game = sengokuTurnWith({
      hand: [instance("mamaragan", MAMARAGAN)],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).not.toMatchObject({
      type: "activate-main",
      sourceCardNumber: MAMARAGAN,
    });
  });

  it("takes Mamaragan's Main at the cap, where the DON!! deck is empty", async () => {
    const game = sengokuTurnWith({
      hand: [instance("mamaragan", MAMARAGAN)],
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: MAMARAGAN,
    });
  });

  it("leaves Marineford's draw alone below the DON!! cap", async () => {
    const game = sengokuTurnWith({
      hand: [],
      stage: instance("marineford", MARINEFORD),
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).not.toMatchObject({
      type: "activate-main",
      sourceCardNumber: MARINEFORD,
    });
  });

  it("takes Marineford's draw at the cap", async () => {
    const game = sengokuTurnWith({
      hand: [],
      stage: instance("marineford", MARINEFORD),
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: MARINEFORD,
    });
  });
});

describe("bodies of equal cost", () => {
  // Keep the vanilla Marine before the ramp card in hand: stable sort ties fall back to offer order, making the hand order discriminating.

  it("plays the ramp body over the vanilla one of the same cost", async () => {
    const game = sengokuTurnWith({
      hand: [instance("vanilla", VANILLA), instance("garp", GARP)],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "garp",
    });
  });

  it("plays Sengoku's 5000 ramp body over the 6000 vanilla of the same cost", async () => {
    const game = sengokuTurnWith({
      hand: [instance("vanilla", VANILLA), instance("sengoku", SENGOKU_BODY)],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "sengoku",
    });
  });

  it("lets the format's power order pick Garp over Sengoku when both ramp", async () => {
    const game = sengokuTurnWith({
      hand: [
        instance("sengoku", SENGOKU_BODY),
        instance("vanilla", VANILLA),
        instance("garp", GARP),
      ],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "garp",
    });
  });

  it("still develops the dearer Admiral over the ramp body", async () => {
    const game = sengokuTurnWith({
      hand: [
        instance("vanilla", VANILLA),
        instance("garp", GARP),
        instance("kuzan", KUZAN),
      ],
      donDeck: 3,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "kuzan",
    });
  });

  it("is indifferent at the DON!! cap, where the ramp adds nothing", async () => {
    const game = sengokuTurnWith({
      hand: [instance("vanilla", VANILLA), instance("garp", GARP)],
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "play-card",
      cardInstanceId: "vanilla",
    });
  });
});

describe("a full board", () => {
  it("does not trash an 8000 Admiral to play a 2000 searcher", async () => {
    const game = sengokuTurnWith({
      hand: [instance("tsuru", TSURU)],
      board: [
        character("kuzan", KUZAN),
        character("sakazuki", SAKAZUKI),
        character("borsalino", BORSALINO),
        character("kuzan-2", KUZAN),
        character("sakazuki-2", SAKAZUKI),
      ],
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).not.toBe("play-card");
  });
});

function sengokuCountering(options: {
  hand: ReturnType<typeof instance>[];
  board?: ReturnType<typeof character>[];
  targetInstanceId: string;
  attackPower: number;
  life?: number;
  activeDon?: number;
}) {
  return scenario()
    .decks(SENGOKU_DECK, OPPONENT)
    .seed("op16-sengoku-policy")
    .bareTable()
    .atTurn(12, { active: "p2" })
    .withLife("p1", copies(options.life ?? 4, CHEAP_BODY, "p1-life"))
    .withLife("p2", copies(4, "ST34-002", "p2-life"))
    .withBoard("p1", options.board ?? [])
    .withBoard("p2", [character("attacker", "ST34-002")])
    .withHand("p1", options.hand)
    .withDon("p1", { active: options.activeDon ?? 0 })
    .withActiveAttack(
      {
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "attacker",
        targetInstanceId: options.targetInstanceId,
        attackPower: options.attackPower,
        counterPower: 0,
      },
      "counter",
    )
    .build();
}

describe("the Counter step", () => {
  it("spends the vanilla Marine before Sengoku's ramp body", async () => {
    // Keep Sengoku before vanilla in hand (generic counter picks first-offered) and Leader at 1 Life so the attack must be stopped.
    const game = sengokuCountering({
      hand: [instance("sengoku", SENGOKU_BODY), instance("vanilla", VANILLA)],
      targetInstanceId: "p1-leader",
      attackPower: 6_000,
      life: 1,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "counter",
      cardInstanceId: "vanilla",
    });
  });

  it("pays two cards to keep an Admiral on the board", async () => {
    const game = sengokuCountering({
      hand: [instance("vanilla", VANILLA), instance("tsuru", TSURU)],
      board: [character("sakazuki", SAKAZUKI, { rested: true })],
      targetInstanceId: "sakazuki",
      attackPower: 10_000,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).toBe("counter");
  });

  it("lets a searcher die rather than spend the hand on it", async () => {
    const game = sengokuCountering({
      hand: [instance("vanilla", VANILLA)],
      board: [character("koby", CHEAP_BODY, { rested: true })],
      targetInstanceId: "koby",
      attackPower: 3_000,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "pass" });
  });

  it("spends The Three Admirals!! rather than two ordinary Counter cards", async () => {
    const game = sengokuCountering({
      hand: [
        instance("vanilla", VANILLA),
        instance("tsuru", TSURU),
        instance("event", THREE_ADMIRALS),
      ],
      board: [character("sakazuki", SAKAZUKI)],
      targetInstanceId: "p1-leader",
      attackPower: 8_000,
      life: 1,
      activeDon: 1,
    });

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-counter-event",
      sourceCardNumber: THREE_ADMIRALS,
    });
  });
});
