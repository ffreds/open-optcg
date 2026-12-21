import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, instance, scenario } from "./support/index.js";

const LUCY = "(Red/Blue) Lucy - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP15-002";

async function chosen(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

const LIFE = [
  instance("life-1", "OP15-040"),
  instance("life-2", "OP15-040"),
  instance("life-3", "OP15-040"),
];

const THEIR_LIFE = [
  instance("their-life-1", "OP15-040"),
  instance("their-life-2", "OP15-040"),
  instance("their-life-3", "OP15-040"),
];

const LAST_LIFE = [instance("life-1", "OP15-040")];

describe("Lucy pitches Events only where the power decides the battle", () => {
  const attacked = (
    seed: string,
    attacker: string,
    life: readonly ReturnType<typeof instance>[] = LAST_LIFE,
  ) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withHand("p1", [instance("bulls", "OP15-019")])
      .withBoard("p2", [character("attacker", attacker)])
      .withLife("p1", [...life])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    return game;
  };

  it("takes the hit at full Life, as the Counter window would", async () => {
    const game = attacked("lucy-pitch-absorbs", "OP15-048", LIFE);

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("trashes an Event for the 1000 that turns the attack away", async () => {
    const game = attacked("lucy-pitch-pays", "OP15-048");

    const action = await chosen(game);
    expect(action.type).toBe("resolve-effect");
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("keeps the card when the attack already fails", async () => {
    const game = attacked("lucy-pitch-pointless", "ST31-003");

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("keeps the card when the whole hand still loses the battle", async () => {
    const game = attacked("lucy-pitch-hopeless", "OP15-046");

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("pitches the whole hand once the rule is off", async () => {
    const game = attacked("lucy-pitch-default", "ST31-003");

    const action = await chosen(game, ["op15-lucy-pitch"]);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("pays with the Event the Counter window does not want", async () => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed("lucy-pitch-order")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withHand("p1", [
        instance("ace", "OP15-021"),
        instance("fire", "OP15-020"),
        instance("bulls", "OP15-019"),
      ])
      .withBoard("p2", [character("attacker", "OP15-048")])
      .withLife("p1", LAST_LIFE)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  const attackedHoldingCounters = (
    seed: string,
    attacker: string,
    life: readonly ReturnType<typeof instance>[],
  ) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withHand("p1", [
        instance("bulls", "OP15-019"),
        instance("viola", "OP15-040"),
      ])
      .withBoard("p2", [character("attacker", attacker)])
      .withLife("p1", [...life])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    return game;
  };

  it("keeps the card when the 1000 leaves the attack 1 short and the Counter window will not pay", async () => {
    const game = attackedHoldingCounters(
      "lucy-pitch-one-short",
      "OP15-014",
      LIFE,
    );

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("trashes it when the Counter window is the one that finishes the job", async () => {
    const game = attackedHoldingCounters("lucy-pitch-lethal", "OP15-014", [
      instance("life-1", "OP15-040"),
    ]);

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("trashes it into the same 1001 once the rule is off", async () => {
    const game = attackedHoldingCounters(
      "lucy-pitch-one-short-default",
      "OP15-014",
      LIFE,
    );

    const action = await chosen(game, ["op15-lucy-pitch"]);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("leaves the shortfall to the Stage, which buys 2000 for the same card", async () => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed("lucy-pitch-stage-credit")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withStage("p1", instance("kingdom", "OP15-057"))
      .withHand("p1", [
        instance("bulls", "OP15-019"),
        instance("luffy", "OP15-055"),
      ])
      .withBoard("p2", [character("attacker", "OP15-014")])
      .withDon("p2", { leaderAttached: 1 })
      .withLife("p1", LAST_LIFE)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });
});

describe("Lucy rests the Stage for the battle it decides", () => {
  const attacked = (
    seed: string,
    attacker: string,
    life: readonly ReturnType<typeof instance>[] = LAST_LIFE,
  ) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withStage("p1", instance("kingdom", "OP15-057"))
      .withHand("p1", [instance("bulls", "OP15-019")])
      .withBoard("p2", [character("attacker", attacker)])
      .withLife("p1", [...life])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    while (
      game
        .legalActions()
        .some((action) => action.summary.includes("no more cards"))
    ) {
      game.play({ summary: "no more cards" });
    }
    return game;
  };

  it("keeps the card at full Life, as the Counter window would", async () => {
    const game = attacked("lucy-stage-absorbs", "OP15-014", LIFE);

    const action = await chosen(game);
    expect(action.summary).toContain("Don't apply");
  });

  it("applies the clause when the 2000 saves the Leader", async () => {
    const game = attacked("lucy-stage-pays", "OP15-014");

    const action = await chosen(game);
    expect(action.summary).toContain("Activate Dressrosa Kingdom");
  });

  it("declines when the attack already fails", async () => {
    const game = attacked("lucy-stage-pointless", "ST31-003");

    const action = await chosen(game);
    expect(action.type === "resolve-effect" && action.optionId).toBe("skip");
  });

  const attackedPastTheStage = (seed: string) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withStage("p1", instance("kingdom", "OP15-057"))
      .withHand("p1", [
        instance("bulls", "OP15-019"),
        instance("viola", "OP15-040"),
        instance("leo", "OP15-052"),
      ])
      .withBoard("p2", [character("attacker", "OP15-046")])
      .withLife("p1", LIFE)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    while (
      game
        .legalActions()
        .some((action) => action.summary.includes("no more cards"))
    ) {
      game.play({ summary: "no more cards" });
    }
    return game;
  };

  it("declines when the 2000 needs a Counter line the window will not open", async () => {
    const game = attackedPastTheStage("lucy-stage-promise");

    const action = await chosen(game);
    expect(action.type === "resolve-effect" && action.optionId).toBe("skip");
  });

  it("applies it anyway once the rule is off", async () => {
    const game = attacked("lucy-stage-default", "ST31-003");

    const action = await chosen(game, ["op15-lucy-stage"]);
    expect(action.summary).toContain("Activate Dressrosa Kingdom");
  });
});

describe("Lucy casts the Event the free activation exists to pay for", () => {
  const saboWithChoices = (seed: string, opponentBoard: string[]) =>
    scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("sabo", "OP15-046"),
        instance("bulls", "OP15-019"),
        instance("fire", "OP15-020"),
      ])
      .withBoard(
        "p2",
        opponentBoard.map((cardNumber, index) =>
          character(`body-${index}`, cardNumber),
        ),
      )
      .withLife("p1", LIFE)
      .build();

  it("casts the 7-cost removal Event while they have a body", async () => {
    const game = saboWithChoices("lucy-free-removal", ["OP15-014"]);
    game.play({ type: "play-card", cardNumber: "OP15-046" });

    const action = await chosen(game);
    expect(action.summary).toContain("Fire Fist");
  });

  it("casts the draw spell into an empty board", async () => {
    const game = saboWithChoices("lucy-free-draw", []);
    game.play({ type: "play-card", cardNumber: "OP15-046" });

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("takes hand order once the rule is off", async () => {
    const game = saboWithChoices("lucy-free-default", ["OP15-014"]);
    game.play({ type: "play-card", cardNumber: "OP15-046" });

    const action = await chosen(game, ["op15-lucy-free-event"]);
    expect(action.summary).toContain("Barrier Bulls");
  });
});

describe("Lucy plays Dressrosa Kingdom before the bodies", () => {
  const openingTurn = (seed: string) =>
    scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("kingdom", "OP15-057"),
        instance("sabo", "OP15-046"),
        instance("barto", "OP15-014"),
      ])
      .withLife("p1", LIFE)
      .withLife("p2", THEIR_LIFE)
      .build();

  it("takes the 1-cost Stage ahead of a 7-cost body", async () => {
    const game = openingTurn("lucy-stage-first");

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
    expect(action.summary).toContain("Dressrosa Kingdom");
  });

  it("develops the highest-cost card once the rule is off", async () => {
    const game = openingTurn("lucy-stage-first-off");

    const action = await chosen(game, ["op15-lucy-stage-first"]);
    expect(action.summary).toContain("Sabo");
  });

  it("stops preferring it once a Stage is already out", async () => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed("lucy-stage-occupied")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withStage("p1", instance("standing", "OP15-057"))
      .withHand("p1", [
        instance("kingdom", "OP15-057"),
        instance("sabo", "OP15-046"),
      ])
      .withLife("p1", LIFE)
      .withLife("p2", THEIR_LIFE)
      .build();

    const action = await chosen(game);
    expect(action.summary).toContain("Sabo");
  });
});

describe("Lucy spends a card on the body its Events are cast off", () => {
  const underAttack = (seed: string, defender: string) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withBoard("p1", [character("body", defender, { rested: true })])
      .withHand("p1", [instance("counter", "OP15-006")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withLife("p1", LIFE)
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "body",
    });
    while (game.state.phase === "block") game.pass();
    return game;
  };

  it("counters to keep Bartolomeo on the field", async () => {
    const game = underAttack("lucy-counter-barto", "OP15-014");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
  });

  it("lets a searcher that has already drawn its card die", async () => {
    const game = underAttack("lucy-counter-viola", "OP15-040");

    const action = await chosen(game);
    expect(action.type).toBe("pass");
  });

  it("lets Bartolomeo die once the rule is off", async () => {
    const game = underAttack("lucy-counter-off", "OP15-014");

    const action = await chosen(game, ["op15-lucy-counter"]);
    expect(action.type).toBe("pass");
  });
});

describe("Lucy searches for the body that casts its Events", () => {
  const searching = (seed: string) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(3, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("viola", "OP15-040")])
      .withDeckTop("p1", [
        instance("chinjao", "OP15-048"),
        instance("barto", "OP15-014"),
        instance("fire", "OP15-020"),
      ])
      .withLife("p1", LIFE)
      .build();
    game.play({ type: "play-card", cardInstanceId: "viola" });
    return game;
  };

  it("takes Bartolomeo over the 4-cost offered ahead of it", async () => {
    const game = searching("lucy-search-barto");

    const action = await chosen(game);
    expect(action.summary).toContain("Bartolomeo");
  });

  it("takes the first card offered once the table is off", async () => {
    const game = searching("lucy-search-default");

    const action = await chosen(game, ["search:op15-lucy"]);
    expect(action.summary).toContain("Chinjao");
  });
});

describe("Lucy pays a card cost with the card it can most afford to lose", () => {
  const chinjaoPaying = (seed: string) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("chinjao", "OP15-048"),
        instance("ace", "OP15-021"),
        instance("bulls", "OP15-019"),
      ])
      .withLife("p1", LIFE)
      .build();
    game.play({ type: "play-card", cardInstanceId: "chinjao" });
    game.play({ summary: "Trash 1 Event from your hand" });
    return game;
  };

  it("pays Chinjao with the Counter-less Event, not the [Counter] one", async () => {
    const game = chinjaoPaying("lucy-pay-bulls");

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("pays with the first card offered once the rule is off", async () => {
    const game = chinjaoPaying("lucy-pay-default");

    const action = await chosen(game, ["op15-lucy-hand-payment"]);
    expect(action.summary).toContain("Just Watch Me, Ace!!!");
  });

  const mementoOffSabo = (seed: string) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("sabo", "OP15-046"),
        instance("memento", "OP15-054"),
        instance("cavendish", "OP15-006"),
        instance("barto", "OP15-014"),
      ])
      .withDeckTop("p1", [
        instance("draw-1", "OP15-019"),
        instance("draw-2", "OP15-019"),
      ])
      .withLife("p1", LIFE)
      .build();
    game.play({ type: "play-card", cardInstanceId: "sabo" });
    game.play({ summary: "And No One Else Can Have It" });
    game.play({ summary: "Draw 2, trash 1" });
    return game;
  };

  it("trashes the drawn Event rather than a body", async () => {
    const game = mementoOffSabo("lucy-memento-trash");

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("then puts Bartolomeo down with the free play", async () => {
    const game = mementoOffSabo("lucy-memento-play");
    game.play({ summary: "Barrier Bulls" });

    const action = await chosen(game);
    expect(action.summary).toContain("Bartolomeo");
  });
});

describe("Lucy pays Fire Fist's rider only for a body worth two cards", () => {
  const fireFistInto = (seed: string, body: string) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(13, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("fire", "OP15-020"),
        instance("bulls", "OP15-019"),
        instance("sabo", "OP15-046"),
      ])
      .withBoard("p2", [character("target", body)])
      .withLife("p1", LIFE)
      .build();
    game.play({ type: "activate-main", sourceCardNumber: "OP15-020" });
    game.play({ type: "resolve-effect", optionId: "target" });
    return game;
  };

  it("trashes two cards to K.O. a 4-cost put at 0", async () => {
    const game = fireFistInto("lucy-fire-ko", "OP15-048");

    const action = await chosen(game);
    expect(action.type === "resolve-effect" && action.optionId).toBe("apply");
  });

  it("then pays with the Event, not the 7-cost body", async () => {
    const game = fireFistInto("lucy-fire-pay", "OP15-048");
    game.play({ type: "resolve-effect", optionId: "apply" });

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("keeps the cards when the body at 0 is a 1-cost", async () => {
    const game = fireFistInto("lucy-fire-keep", "OP15-040");

    const action = await chosen(game);
    expect(action.type === "resolve-effect" && action.optionId).toBe("skip");
  });

  it("pays for the 1-cost once the rule is off", async () => {
    const game = fireFistInto("lucy-fire-default", "OP15-040");

    const action = await chosen(game, ["op15-lucy-fire-fist"]);
    expect(action.type === "resolve-effect" && action.optionId).toBe("apply");
  });
});

describe("Lucy pitches into a Leader attack only to put it past their last hand", () => {
  const swinging = (
    seed: string,
    options: {
      theirLife?: readonly ReturnType<typeof instance>[];
      theirHand?: readonly ReturnType<typeof instance>[];
      theirBoard?: readonly ReturnType<typeof character>[];
    } = {},
  ) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("bulls", "OP15-019"),
        instance("luffy", "OP15-055"),
      ])
      .withHand("p2", [...(options.theirHand ?? [])])
      .withBoard("p2", [...(options.theirBoard ?? [])])
      .withLife("p1", LIFE)
      .withLife("p2", [
        ...(options.theirLife ?? [instance("their-life-1", "ST34-003")]),
      ])
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    return game;
  };

  it("trashes the one card that puts the hit past an empty hand", async () => {
    const game = swinging("lucy-lethal-pitch");

    const action = await chosen(game);
    expect(action.summary).toContain("Barrier Bulls");
  });

  it("stops once the attack is past what they hold", async () => {
    const game = swinging("lucy-lethal-stop");
    game.play({ summary: "Barrier Bulls" });

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("keeps the cards while they have Life to spare", async () => {
    const game = swinging("lucy-lethal-early", {
      theirLife: [
        instance("their-life-1", "ST34-003"),
        instance("their-life-2", "ST34-003"),
        instance("their-life-3", "ST34-003"),
      ],
    });

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("keeps the cards when the hand cannot clear their Counter", async () => {
    const game = swinging("lucy-lethal-short", {
      theirHand: [instance("c-1", "ST34-003"), instance("c-2", "ST34-003")],
    });

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });

  it("keeps the cards when an active Blocker can take the attack", async () => {
    const game = swinging("lucy-lethal-blocker", {
      theirBoard: [character("blocker", "OP15-046")],
    });

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });
});

describe("Lucy free-casts the Counter Event only into a body", () => {
  const saboHoldingAce = (seed: string, opponentBoard: string[]) => {
    const game = scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withHand("p1", [
        instance("sabo", "OP15-046"),
        instance("ace", "OP15-021"),
      ])
      .withBoard(
        "p2",
        opponentBoard.map((cardNumber, index) =>
          character(`body-${index}`, cardNumber),
        ),
      )
      .withLife("p1", LIFE)
      .build();
    game.play({ type: "play-card", cardInstanceId: "sabo" });
    return game;
  };

  it("casts it off Sabo while they have a Character to shrink", async () => {
    const game = saboHoldingAce("lucy-free-ace", ["OP15-014"]);

    const action = await chosen(game);
    expect(action.summary).toContain("Just Watch Me, Ace!!!");
  });

  it("keeps it for the Counter window into an empty board", async () => {
    const game = saboHoldingAce("lucy-free-ace-empty", []);

    const action = await chosen(game);
    expect(action.summary).toContain("no more cards");
  });
});

describe("Lucy casts OP15-054 before paying for the body it plays", () => {
  // Stage is pre-placed so op15-lucy-stage-first does not intercept.
  const fourDon = (
    seed: string,
    hand: readonly ReturnType<typeof instance>[],
  ) =>
    scenario()
      .decks(LUCY, OPPONENT)
      .seed(seed)
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withDonDeck("p1", 6)
      .withStage("p1", instance("standing", "OP15-057"))
      .withHand("p1", [...hand])
      .withLife("p1", LIFE)
      .withLife("p2", THEIR_LIFE)
      .build();

  const line = [
    instance("cavendish", "OP15-006"),
    instance("memento", "OP15-054"),
    instance("barto", "OP15-014"),
  ];

  it("casts the Event rather than paying for Bartolomeo", async () => {
    const game = fourDon("lucy-memento-line", line);

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
    expect(action.summary).toContain("And No One Else Can Have It");
  });

  it("develops the 4-cost body once the rule is off", async () => {
    const game = fourDon("lucy-memento-line-off", line);

    const action = await chosen(game, ["op15-lucy-memento-line"]);
    expect(action.type).toBe("play-card");
  });

  it("leaves the Events in hand order when the Event has nothing to put down", async () => {
    const game = fourDon("lucy-memento-no-body", [
      instance("bulls", "OP15-019"),
      instance("memento", "OP15-054"),
      instance("sabo", "OP15-046"),
    ]);

    const action = await chosen(game);
    expect(action.type).toBe("activate-main");
    expect(action.summary).toContain("Barrier Bulls");
  });
});

describe("Lucy spends the turn on attacks once they are on their last Life", () => {
  const BONNEY = "(Red/Yellow) Jewelry Bonney - Official Feature Deck";

  const pressTurn = (seed: string, opponentLife: number) =>
    scenario()
      .decks(LUCY, BONNEY)
      .seed(seed)
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withDonDeck("p1", 4)
      .withBoard("p1", [character("barto", "OP15-014")])
      .withHand("p1", [
        instance("cavendish", "OP15-006"),
        instance("bulls", "OP15-019"),
      ])
      .withLife("p1", LIFE)
      .withLife(
        "p2",
        Array.from({ length: opponentLife }, (_, i) =>
          instance(`their-life-${i}`, "EB04-002"),
        ),
      )
      .build();

  it("gives the first DON!! to the body nearest their Leader", async () => {
    const game = pressTurn("lucy-press", 1);

    const action = await chosen(game);
    expect(action.type).toBe("attach-don");
    expect(action.summary).toContain("Bartolomeo");
  });

  it("develops first once the rule is off", async () => {
    const game = pressTurn("lucy-press-off", 1);

    const action = await chosen(game, ["op15-lucy-press"]);
    expect(action.type).toBe("play-card");
  });

  it("develops when only one attack can be brought up to their Leader", async () => {
    const game = scenario()
      .decks(LUCY, BONNEY)
      .seed("lucy-press-lone")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withDonDeck("p1", 4)
      .withHand("p1", [
        instance("cavendish", "OP15-006"),
        instance("bulls", "OP15-019"),
      ])
      .withLife("p1", LIFE)
      .withLife("p2", [instance("their-life-1", "EB04-002")])
      .build();

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
  });

  it("develops while they still have Life to trade", async () => {
    const game = pressTurn("lucy-press-shut", 2);

    const action = await chosen(game);
    expect(action.type).toBe("play-card");
  });
});
