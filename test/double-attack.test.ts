import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";
import {
  STATIC_ABILITIES,
  hasKeyword,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import { tactics } from "@one-piece-sim/agents/local";
import {
  Game,
  character,
  covers,
  instance,
  scenario,
} from "./support/index.js";

const table = (seed: string) =>
  scenario()
    .decks(
      "(Red) Portgas.D.Ace - Official Feature Deck",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
    )
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable();

// bareTable() empties the deck that withLife(n) draws from, so Life must be built as named instances.
const life = (count: number, owner: string) =>
  Array.from({ length: count }, (_, index) =>
    instance(`${owner}-life-${index}`, "OP01-016"),
  );

interface Source {
  readonly cardNumber: string;
  readonly shape: string;
  readonly holder: string;
  readonly reach: (seed: string, opponentLife: number) => Game;
}

const SOURCES: readonly Source[] = [
  {
    cardNumber: "OP16-003",
    shape: "aura onto the Leader, [Your Turn]",
    holder: "p1-leader",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("newgate", "OP16-003")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP15-071",
    shape: "aura onto a named group, reaching the source itself",
    holder: "holly",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [
          character("holly", "OP15-071"),
          character("ohm", "OP15-061"),
        ])
        .withGivenDon("p1", "holly", 2)
        .withGivenDon("p1", "ohm", 4)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP15-071",
    shape:
      "aura onto a named group, reaching the [Ohm] card rather than the source",
    holder: "ohm",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [
          character("holly", "OP15-071"),
          character("ohm", "OP15-061"),
        ])
        .withGivenDon("p1", "holly", 2)
        .withGivenDon("p1", "ohm", 4)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP06-022",
    shape: "printed on the Leader",
    holder: "p1-leader",
    reach: (seed, opponentLife) =>
      table(seed)
        .withLeader("p1", "OP06-022")
        .withGivenDon("p1", "p1-leader", 2)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP13-046",
    shape: "printed on the card",
    holder: "printed",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("printed", "OP13-046")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP13-118",
    shape: "printed on the card",
    holder: "printed",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("printed", "OP13-118")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "EB04-023",
    shape: "printed on the card",
    holder: "printed",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("printed", "EB04-023")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP07-009",
    shape: "[On Play] granting it to a red 1-cost Character for the turn",
    holder: "deuce",
    reach: (seed, opponentLife) => {
      const game = table(seed)
        .withBoard("p1", [character("deuce", "OP07-013")])
        .withGivenDon("p1", "deuce", 4)
        .withHand("p1", [instance("dogura", "OP07-009")])
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({ type: "play-card", cardNumber: "OP07-009" });
      game.play({ type: "resolve-effect", optionId: "deuce" });
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      return game;
    },
  },
  {
    cardNumber: "OP09-047",
    shape: "printed on the card",
    holder: "printed",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("printed", "OP09-047")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP09-084",
    shape: "[Activate: Main] choosing between three keywords",
    holder: "devon",
    reach: (seed, opponentLife) => {
      const game = table(seed)
        .withLeader("p1", "OP09-081")
        .withBoard("p1", [character("devon", "OP09-084", { playedTurn: 1 })])
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({ type: "activate-main", optionId: "mechanic-main:devon" });
      game.play({ type: "resolve-effect", optionId: "double-attack" });
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      return game;
    },
  },
  {
    cardNumber: "OP10-094",
    shape: "conditional on its own [DON!! x1]",
    holder: "donned",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("donned", "OP10-094")])
        .withGivenDon("p1", "donned", 1)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP13-009",
    shape: "conditional on another Character's type",
    holder: "dadan",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [
          character("dadan", "OP13-009"),
          character("higuma", "OP13-013"),
        ])
        .withGivenDon("p1", "dadan", 4)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP15-056",
    shape: "[Main] Event granting it to the Leader for the turn",
    holder: "p1-leader",
    reach: (seed, opponentLife) => {
      const game = table(seed)
        .withLeader("p1", "OP15-002")
        .withHand("p1", [instance("plan", "OP15-056")])
        .withDeckTop("p1", [
          instance("draw-a", "OP01-016"),
          instance("draw-b", "OP01-016"),
        ])
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({ summary: "[OP15-056]" });
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      return game;
    },
  },
  {
    cardNumber: "OP16-039",
    shape: "[Main] Event granting it to a named Character for the turn",
    holder: "luffy",
    reach: (seed, opponentLife) => {
      const game = table(seed)
        .withHand("p1", [instance("plan", "OP16-039")])
        .withBoard("p1", [character("luffy", "OP16-015", { playedTurn: 1 })])
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({ summary: "[OP16-039]" });
      game.play({ type: "resolve-effect", optionId: "luffy" });
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      return game;
    },
  },
  {
    cardNumber: "EB02-018",
    shape: "[On Play] granting it to the Leader for the turn",
    holder: "p1-leader",
    reach: (seed, opponentLife) => {
      const game = table(seed)
        .withHand("p1", [instance("buggy", "EB02-018")])
        .withDon("p1", { active: 2 })
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({ type: "play-card", cardInstanceId: "buggy" });
      game.play({ type: "resolve-effect", optionId: "p1-leader" });
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      game.play({ type: "attach-don", targetInstanceId: "p1-leader" });
      return game;
    },
  },
  {
    cardNumber: "EB03-050",
    shape: "[On Play] granting it to a {Sky Island} Character for the turn",
    holder: "zoro",
    reach: (seed, opponentLife) => {
      const game = table(seed)
        .withHand("p1", [instance("conis", "EB03-050")])
        .withBoard("p1", [character("zoro", "OP15-113", { playedTurn: 1 })])
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({ type: "play-card", cardInstanceId: "conis" });
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      return game;
    },
  },
  {
    cardNumber: "P-028",
    shape: "printed on the Character, unconditional",
    holder: "ace",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("ace", "P-028")])
        .withGivenDon("p1", "ace", 6)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "ST22-003",
    shape: "printed on the Character, unconditional, 10000",
    holder: "newgate",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("newgate", "ST22-003")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "P-003",
    shape: "granted by the card's own [DON!! x2]",
    holder: "kid",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("kid", "P-003")])
        .withGivenDon("p1", "kid", 6)
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP18-106",
    shape: "printed on the Character, unconditional, 7000",
    holder: "doberman",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [character("doberman", "OP18-106")])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
  {
    cardNumber: "OP18-081",
    shape: "granted while a named Character is on the board",
    holder: "oars",
    reach: (seed, opponentLife) =>
      table(seed)
        .withBoard("p1", [
          character("oars", "OP18-081"),
          character("moria", "OP09-085"),
        ])
        .withLife("p2", life(opponentLife, "p2"))
        .build(),
  },
];

const BATTLE_SCOPED_SOURCES: readonly string[] = ["OP05-080"];

const elizabelloTrash = () =>
  Array.from({ length: 20 }, (_, index) =>
    instance(`elizabello-trash-${index}`, "OP01-016"),
  );

function swing(game: Game, holder: string): GameState {
  game.play({
    type: "attack",
    attackerInstanceId: holder,
    targetInstanceId: "p2-leader",
  });
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
  while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
  return game.state;
}

describe("[Double Attack], every source in the format", () => {
  covers("OP16-003", "[Your Turn]");
  covers("OP15-056", "[Main]");
  covers("OP16-039", "[Main]");
  covers("EB03-050", "[On Play]");

  it.each(
    SOURCES.map(
      (source, index) =>
        [`${source.cardNumber}: ${source.shape}`, index, source] as const,
    ),
  )(
    "%s is reported by the observation, not only known to the engine",
    (_label, index, source) => {
      const state = source.reach(`double-attack-observed-${index}`, 3).state;
      expect(hasKeyword(state, "p1", source.holder, "Double Attack")).toBe(
        true,
      );

      const view = observe(state, "p1");
      const holder =
        source.holder === "p1-leader"
          ? view.self.leader
          : view.self.board.find((card) => card.instanceId === source.holder);
      expect(holder?.effectiveKeywords).toContain("Double Attack");
    },
  );

  it.each(
    SOURCES.map(
      (source, index) =>
        [`${source.cardNumber}: ${source.shape}`, index, source] as const,
    ),
  )("%s takes two Life, and does not win from one", (_label, index, source) => {
    const after = swing(
      source.reach(`double-attack-two-${index}`, 3),
      source.holder,
    );
    expect(after.players.p2.life).toHaveLength(1);
    expect(after.winner).toBeNull();

    // Bandai Q&A (Keyword Effects): Double Attack at 1 Life cannot win because the second damage has no Life card to check.
    const notLethal = swing(
      source.reach(`double-attack-lethal-${index}`, 1),
      source.holder,
    );
    expect(notLethal.winner).toBeNull();
    expect(notLethal.players.p2.life).toEqual([]);
    expect(notLethal.players.p2.hand).toHaveLength(1);
  });

  it.each(
    SOURCES.map(
      (source, index) =>
        [`${source.cardNumber}: ${source.shape}`, index, source] as const,
    ),
  )(
    "%s wins from zero, where the attack itself is the kill",
    (_label, index, source) => {
      const lethal = swing(
        source.reach(`double-attack-from-zero-${index}`, 0),
        source.holder,
      );
      expect(lethal.winner).toBe("p1");
    },
  );

  it("OP05-080: granted mid-attack, takes two Life and does not win from one", () => {
    covers("OP05-080", "[When Attacking]");
    const swingElizabello = (seed: string, opponentLife: number) => {
      const game = table(seed)
        .withBoard("p1", [character("elizabello", "OP05-080")])
        .withTrash("p1", elizabelloTrash())
        .withLife("p2", life(opponentLife, "p2"))
        .build();
      game.play({
        type: "attack",
        attackerInstanceId: "elizabello",
        targetInstanceId: "p2-leader",
      });
      game.play({ type: "resolve-effect", optionId: "apply" });
      let guard = 0;
      while (
        game.state.pendingEffect &&
        game.state.phase !== "block" &&
        game.state.phase !== "counter"
      ) {
        if (guard++ > 40) throw new Error("Elizabello's cost never settled");
        game.play({ type: "resolve-effect" });
      }
      expect(hasKeyword(game.state, "p1", "elizabello", "Double Attack")).toBe(
        true,
      );
      expect(
        observe(game.state, "p1").self.board.find(
          (card) => card.instanceId === "elizabello",
        )?.effectiveKeywords,
      ).toContain("Double Attack");
      expect(game.state.players.p1.trash).toHaveLength(0);
      expect(game.state.players.p1.deck).toHaveLength(20);
      while (game.state.phase === "block" || game.state.phase === "counter") {
        game.pass();
      }
      while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
      return game.state;
    };

    const two = swingElizabello("double-attack-elizabello-two", 3);
    expect(two.players.p2.life).toHaveLength(1);
    expect(two.winner).toBeNull();

    const notLethal = swingElizabello("double-attack-elizabello-one", 1);
    expect(notLethal.winner).toBeNull();
    expect(notLethal.players.p2.life).toEqual([]);
    expect(notLethal.players.p2.hand).toHaveLength(1);

    const lethal = swingElizabello("double-attack-elizabello-zero", 0);
    expect(lethal.winner).toBe("p1");
  });

  it("states what a hit will cost the defender, in the battle they must answer", () => {
    const game = SOURCES[0]!.reach("double-attack-life-cost", 2);
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    expect(observe(game.state, "p2").activeBattle?.lifeCost).toBe(2);
  });

  it("caps that cost at the Life the defender actually holds", () => {
    const game = SOURCES[0]!.reach("double-attack-life-cost-capped", 1);
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });

    expect(observe(game.state, "p2").activeBattle?.lifeCost).toBe(1);
  });

  it("says what the attack really does, in the summary both seats read", () => {
    const game = SOURCES[0]!.reach("double-attack-summary", 1);
    const attack = game
      .legalActions()
      .find(
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === "p1-leader" &&
          action.targetInstanceId === "p2-leader",
      );
    expect(attack?.summary).toContain(
      "the defender loses 1 of their 1 Life card",
    );
    expect(attack?.summary).not.toContain("wins the game");

    const kill = SOURCES[0]!.reach("double-attack-summary-0", 0);
    expect(
      kill
        .legalActions()
        .find(
          (action) =>
            action.type === "attack" &&
            action.attackerInstanceId === "p1-leader" &&
            action.targetInstanceId === "p2-leader",
        )?.summary,
    ).toContain("the attacker wins the game");

    const survivable = SOURCES[0]!.reach("double-attack-summary-2", 2);
    const nonLethal = survivable
      .legalActions()
      .find(
        (action) =>
          action.type === "attack" &&
          action.attackerInstanceId === "p1-leader" &&
          action.targetInstanceId === "p2-leader",
      );
    expect(nonLethal?.summary).toContain(
      "the defender loses 2 of their 2 Life cards",
    );
  });

  it("every source in the format is exercised here", () => {
    const printed = [...cardRegistry]
      .filter(([, definition]) =>
        definition.rules.tokens.includes("[Double Attack]"),
      )
      .map(([cardNumber]) => cardNumber)
      .sort();
    const covered = [
      ...new Set([
        ...SOURCES.map((source) => source.cardNumber),
        ...BATTLE_SCOPED_SOURCES,
      ]),
    ].sort();

    expect(covered).toEqual(printed);
  });
});

describe("a keyword an aura hands over is reported, whatever the keyword", () => {
  const auraKeywordSources = STATIC_ABILITIES.filter(
    (ability) => ability.keyword && ability.scope.endsWith("aura"),
  ).map((ability) => ability.cardNumber);

  interface AuraCase {
    readonly build: () => GameState;
    readonly holder: string;
    readonly keyword: string;
  }

  const CASES: Record<string, AuraCase> = {
    "OP16-003": {
      build: () =>
        table("aura-op16-003")
          .withBoard("p1", [character("source", "OP16-003")])
          .build().state,
      holder: "p1-leader",
      keyword: "Double Attack",
    },
    "OP15-071": {
      build: () =>
        table("aura-op15-071")
          .withBoard("p1", [
            character("source", "OP15-071"),
            character("ohm", "OP15-061"),
          ])
          .build().state,
      holder: "ohm",
      keyword: "Double Attack",
    },
    "OP15-070": {
      build: () =>
        table("aura-op15-070")
          .withBoard("p1", [
            character("source", "OP15-070"),
            character("shura", "OP15-067"),
          ])
          .build().state,
      holder: "shura",
      keyword: "Unblockable",
    },
    "OP11-001": {
      build: () =>
        table("aura-op11-001")
          .withLeader("p1", "OP11-001")
          .withBoard("p1", [character("sword", "OP11-004", { playedTurn: 11 })])
          .build().state,
      holder: "sword",
      keyword: "Rush: Character",
    },
    "OP04-096": {
      build: () =>
        table("aura-op04-096")
          .withLeader("p1", "OP10-042")
          .withStage("p1", instance("source", "OP04-096"))
          .withBoard("p1", [character("zoro", "OP10-095", { playedTurn: 11 })])
          .build().state,
      holder: "zoro",
      keyword: "Rush: Character",
    },
    "OP17-079": {
      build: () =>
        table("aura-op17-079")
          .withLeader("p1", "OP17-079")
          .withBoard("p1", [character("giant", "OP17-089")])
          .build().state,
      holder: "giant",
      keyword: "Blocker",
    },
    "OP18-001": {
      build: () =>
        table("aura-op18-001")
          .withLeader("p1", "OP18-001")
          .withBoard("p1", [
            character("seacat", "OP18-003", { playedTurn: 11 }),
          ])
          .build().state,
      holder: "seacat",
      keyword: "Rush",
    },
  };

  it("has a position for every aura in the table", () => {
    expect(Object.keys(CASES).sort()).toEqual([...auraKeywordSources].sort());
  });

  it.each(Object.keys(CASES))(
    "%s: the observation agrees with the engine on every keyword",
    (cardNumber) => {
      const { build, holder, keyword } = CASES[cardNumber]!;
      const state = build();
      const view = observe(state, "p1");

      const reported = new Map<string, readonly string[]>([
        ["p1-leader", view.self.leader.effectiveKeywords],
        ...view.self.board.map(
          (card) =>
            [card.instanceId, card.effectiveKeywords] as [
              string,
              readonly string[],
            ],
        ),
      ]);

      for (const [instanceId, keywords] of reported) {
        for (const candidate of [
          "Blocker",
          "Rush",
          "Rush: Character",
          "Unblockable",
          "Double Attack",
          "Banish",
        ] as const) {
          expect(
            keywords.includes(candidate),
            `${cardNumber}: ${instanceId} ${candidate}`,
          ).toBe(hasKeyword(state, "p1", instanceId, candidate));
        }
      }

      expect(reported.get(holder)).toContain(keyword);
    },
  );
});

describe("the rules layer prices a hit in Life rather than in swings", () => {
  it("calls one [Double Attack] swing lethal against an opponent at 2 Life", () => {
    const state = table("tactics-lethal")
      .withBoard("p1", [character("newgate", "OP16-003")])
      .withLife("p1", life(4, "p1"))
      .withLife("p2", life(2, "p2"))
      .build().state;
    const read = tactics(observe(state, "p1"));

    expect(read.maxLeaderHits).toBe(2);
    expect(read.maxLeaderDamage).toBe(3);
    expect(read.lethalInRange).toBe(true);
  });

  it("still reads one Life per swing when nothing grants the keyword", () => {
    const state = table("tactics-plain")
      .withLife("p1", life(4, "p1"))
      .withLife("p2", life(2, "p2"))
      .build().state;
    const read = tactics(observe(state, "p1"));

    expect(read.maxLeaderDamage).toBe(read.maxLeaderHits);
    expect(read.lethalInRange).toBe(false);
  });

  it("prices the Life it is facing, not the attacks", () => {
    const state = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red) Portgas.D.Ace - Official Feature Deck",
      )
      .seed("tactics-facing")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withBoard("p2", [character("newgate", "OP16-003", { playedTurn: 1 })])
      .withLife("p1", life(2, "p1"))
      .withLife("p2", life(4, "p2"))
      .build().state;
    const read = tactics(observe(state, "p1"));

    expect(read.incomingLeaderAttacks).toBe(2);
    expect(read.incomingLeaderDamage).toBe(3);
    expect(read.facingLethal).toBe(true);
  });
});
