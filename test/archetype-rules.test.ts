import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import {
  policiesForDeck,
  policyContext,
  St31RulesAgent,
} from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, copies, instance, scenario } from "./support/index.js";

function contributions(
  state: Parameters<typeof observe>[0],
  moduleIds: string | readonly string[],
  viewer: "p1" | "p2" = "p1",
): { action: LegalAction; score: number; reason: string | undefined }[] {
  const wanted = typeof moduleIds === "string" ? [moduleIds] : moduleIds;
  const observation = observe(state, viewer);
  const context = policyContext(observation);
  const leader = observation.self.leader.cardNumber;
  const registered = policiesForDeck(leader);
  const modules = wanted.map((id) => {
    const module = registered.find((candidate) => candidate.id === id);
    if (!module) throw new Error(`no module ${id} for ${leader}`);
    return module;
  });
  return observation.legalActions.flatMap((action) =>
    modules.flatMap((module) => {
      const ranked = module.rank?.(context, action);
      const vetoed = module.veto?.(context, action);
      if (ranked === undefined && vetoed === undefined) return [];
      const score = typeof ranked === "number" ? ranked : (ranked?.score ?? 0);
      const reason =
        typeof ranked === "object" ? ranked.reason : (vetoed ?? undefined);
      return [{ action, score, reason }];
    }),
  );
}

const PRESS_RULES = [
  "strategy:aggro#press-leader",
  "strategy:red-aggro#press-unless-lost",
] as const;

// bareTable() empties decks so Life must be explicit cards (counts deal 0); opponent is ST33 so no ST31 matchup module intercepts.
function st31Turn(options: {
  selfLife?: number;
  opponentLife?: number;
  opponentBoard?: ReturnType<typeof character>[];
  selfBoard?: ReturnType<typeof character>[];
}) {
  const life = (player: "p1" | "p2", count: number) =>
    copies(count, "OP11-003", `${player}-life`);
  return scenario()
    .decks(
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      "(Blue) Kuzan - Starter Deck 33",
    )
    .seed("archetype-rules")
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", life("p1", options.selfLife ?? 4))
    .withLife("p2", life("p2", options.opponentLife ?? 4))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard("p2", options.opponentBoard ?? []);
}

const BLOCKER = "OP17-012";

describe("aggro archetype rules", () => {
  it("presses the Leader over a marginal board attack while ahead on the clock", () => {
    const game = st31Turn({
      selfBoard: [character("zoro", "OP14-015")],
      opponentBoard: [character("chip", "OP11-003")],
    }).build();

    const opinions = contributions(
      game.state,
      "strategy:aggro#press-leader",
    ).filter((entry) => entry.action.type === "attack");
    const leaderHits = opinions.filter(
      (entry) =>
        entry.action.type === "attack" &&
        entry.action.targetInstanceId === "p2-leader",
    );
    const boardHits = opinions.filter(
      (entry) =>
        entry.action.type === "attack" &&
        entry.action.targetInstanceId === "chip",
    );
    expect(leaderHits.length).toBeGreaterThan(0);
    for (const hit of leaderHits) {
      expect(hit.score).toBeGreaterThan(0);
      expect(hit.reason).toContain("Life is the win condition");
    }
    for (const hit of boardHits) expect(hit.score).toBe(0);
  });

  it("stays out of the way where the measured threat-removal rule has jurisdiction", () => {
    const game = st31Turn({
      selfBoard: [character("zoro", "OP14-015")],
      opponentBoard: [character("engine", "OP12-023", { rested: true })],
    }).build();

    const attacks = contributions(game.state, PRESS_RULES).filter(
      (entry) => entry.action.type === "attack" && entry.score > 0,
    );
    expect(attacks).toEqual([]);
  });

  it("refuses to end the turn while a winning attack is unused", () => {
    const game = st31Turn({
      selfBoard: [character("zoro", "OP14-015")],
    }).build();

    const passOpinion = contributions(
      game.state,
      "strategy:aggro#keep-attacking",
    ).find((entry) => entry.action.type === "pass");
    expect(passOpinion?.reason).toContain("turn given back");
  });

  it("lets the turn end once no winning attack is left", () => {
    const game = st31Turn({
      selfBoard: [character("zoro", "OP14-015", { rested: true })],
    })
      .withState((state) => {
        state.players.p1.leaderRested = true;
      })
      .build();

    const passOpinion = contributions(
      game.state,
      "strategy:aggro#keep-attacking",
    ).find((entry) => entry.action.type === "pass");
    expect(passOpinion).toBeUndefined();
  });
});

describe("red-aggro archetype rules", () => {
  it("stops developing non-Rush bodies inside the kill range", () => {
    const game = st31Turn({ opponentLife: 0, selfBoard: [] })
      .withHand("p1", [
        instance("usopp", "OP11-003"),
        instance("franky", "OP11-012"),
      ])
      .build();

    const plays = contributions(
      game.state,
      "strategy:red-aggro#no-late-development",
    ).filter((entry) => entry.action.type === "play-card");
    expect(plays.length).toBeGreaterThan(0);
    for (const play of plays) {
      expect(play.reason).toContain("never attacks");
    }
  });

  it("keeps developing outside the kill range", () => {
    const game = st31Turn({ opponentLife: 4 })
      .withHand("p1", [
        instance("usopp", "OP11-003"),
        instance("franky", "OP11-012"),
      ])
      .build();

    const plays = contributions(
      game.state,
      "strategy:red-aggro#no-late-development",
    ).filter(
      (entry) =>
        entry.action.type === "play-card" &&
        entry.reason?.includes("never attacks") === true,
    );
    expect(plays).toEqual([]);
  });

  it("prefers a [Rush] body over an equal-cost body without it", () => {
    const game = st31Turn({})
      .withHand("p1", [
        instance("brook", "ST31-003"),
        instance("zoro", "OP14-015"),
      ])
      .build();

    const plays = contributions(
      game.state,
      "strategy:red-aggro#prefer-rush",
    ).filter((entry) => entry.action.type === "play-card");
    const rush = plays.find(
      (entry) =>
        entry.action.type === "play-card" &&
        entry.action.cardInstanceId === "zoro",
    );
    expect(rush?.score).toBeGreaterThan(0);
    expect(rush?.reason).toContain("[Rush]");
  });
});

describe("role reversal", () => {
  it("blocks a survivable hit once the race is lost", async () => {
    const game = st31Turn({
      selfLife: 1,
      selfBoard: [character("blocker", BLOCKER)],
      opponentBoard: [
        character("big-a", "OP12-023"),
        character("big-b", "OP12-023"),
      ],
    })
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "big-a",
        targetInstanceId: "p1-leader",
        attackPower: 6_000,
        counterPower: 0,
      })
      .build();

    const observation = observe(game.state, "p1");
    expect(
      observation.legalActions.some((action) => action.type === "block"),
    ).toBe(true);
    expect(
      observation.legalActions.some((action) => action.type === "pass"),
    ).toBe(true);

    const passOpinion = contributions(
      game.state,
      "strategy:aggro#stabilise",
    ).find((entry) => entry.action.type === "pass");
    expect(passOpinion?.reason).toContain("The race is lost");

    const action = await new St31RulesAgent().chooseAction(observation);
    expect(action.type).toBe("block");
  });

  it("preserves the Blocker while the race is still winnable", async () => {
    const game = st31Turn({
      selfLife: 4,
      selfBoard: [character("blocker", BLOCKER)],
      opponentBoard: [character("big-a", "OP12-023")],
    })
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "big-a",
        targetInstanceId: "p1-leader",
        attackPower: 6_000,
        counterPower: 0,
      })
      .build();

    const passOpinion = contributions(
      game.state,
      "strategy:aggro#stabilise",
    ).find((entry) => entry.action.type === "pass");
    expect(passOpinion).toBeUndefined();

    const action = await new St31RulesAgent().chooseAction(
      observe(game.state, "p1"),
    );
    expect(action.type).toBe("pass");
  });
});

function posedTurn(
  self:
    | "(Blue) Kuzan - Starter Deck 33"
    | "(Purple) Charlotte Katakuri - Starter Deck 34"
    | "(Red/Black) Sabo - Starter Deck 35"
    | "(Yellow) Eustass Kid - Starter Deck 36",
  opponent:
    "(Red) Monkey.D.Luffy - Starter Deck 31" | "(Blue) Kuzan - Starter Deck 33",
  options: {
    selfLife?: number;
    opponentLife?: number;
    selfBoard?: ReturnType<typeof character>[];
    opponentBoard?: ReturnType<typeof character>[];
    hand?: ReturnType<typeof instance>[];
    activeDon?: number;
  } = {},
) {
  const life = (player: "p1" | "p2", count: number) =>
    copies(count, "OP11-003", `${player}-life`);
  let posed = scenario()
    .decks(self, opponent)
    .seed(`archetype-rules-${self}`)
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", life("p1", options.selfLife ?? 4))
    .withLife("p2", life("p2", options.opponentLife ?? 4))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand ?? []);
  if (options.activeDon !== undefined) {
    posed = posed.withDon("p1", { rested: 10 - options.activeDon });
  }
  return posed;
}

function playScore(
  state: Parameters<typeof observe>[0],
  moduleId: string,
  cardInstanceId: string,
): { score: number; reason: string | undefined } | undefined {
  return contributions(state, moduleId).find(
    (entry) =>
      entry.action.type === "play-card" &&
      entry.action.cardInstanceId === cardInstanceId,
  );
}

describe("midrange archetype rules", () => {
  it("plays the biggest body the curve allows against a deck that is not control", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        hand: [instance("small", "ST36-004"), instance("big", "OP10-101")],
      },
    ).build();

    const big = playScore(game.state, "strategy:midrange#play-on-curve", "big");
    const small = playScore(
      game.state,
      "strategy:midrange#play-on-curve",
      "small",
    );
    expect(big?.reason).toContain("Play on curve");
    expect(big?.score ?? 0).toBeGreaterThan(small?.score ?? 0);
  });

  it("says nothing against a control deck, where going wide was measured worse", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Blue) Kuzan - Starter Deck 33",
      {
        hand: [instance("small", "ST36-004"), instance("big", "OP10-101")],
      },
    ).build();

    expect(
      contributions(game.state, "strategy:midrange#play-on-curve"),
    ).toEqual([]);
  });

  it("refuses to spend DON!! on power while the board is still being built", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        hand: [instance("body", "OP10-101")],
      },
    ).build();

    const attachments = contributions(
      game.state,
      "strategy:midrange#develop-before-power",
    ).filter((entry) => entry.action.type === "attach-don");
    expect(attachments.length).toBeGreaterThan(0);
    for (const attachment of attachments) {
      expect(attachment.reason).toContain("another body beats +1000 power");
    }
  });

  it("exempts a unit still waiting on its own [DON!! xN] condition", () => {
    const game = posedTurn(
      "(Red/Black) Sabo - Starter Deck 35",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        hand: [instance("body", "ST35-002")],
      },
    ).build();

    const leaderAttachment = contributions(
      game.state,
      "strategy:midrange#develop-before-power",
    ).find(
      (entry) =>
        entry.action.type === "attach-don" &&
        entry.action.targetInstanceId === "p1-leader",
    );
    expect(leaderAttachment).toBeUndefined();
  });

  it("converts the board into Life once it is built and the clock is won", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfBoard: [
          character("a", "OP10-101"),
          character("b", "OP12-113"),
          character("c", "P-088"),
          character("d", "P-085"),
        ],
        opponentBoard: [character("chip", "OP11-003")],
      },
    ).build();

    const attacks = contributions(
      game.state,
      "strategy:midrange#convert-the-board",
    ).filter((entry) => entry.action.type === "attack" && entry.score > 0);
    expect(attacks.length).toBeGreaterThan(0);
    for (const attack of attacks) {
      expect(attack.action).toMatchObject({ targetInstanceId: "p2-leader" });
      expect(attack.reason).toContain("convert it into Life");
    }
  });

  it("has no opinion about attacks before the board is built", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfBoard: [character("a", "OP10-101")],
        opponentBoard: [character("chip", "OP11-003")],
      },
    ).build();

    expect(
      contributions(game.state, "strategy:midrange#convert-the-board").filter(
        (entry) => entry.score > 0,
      ),
    ).toEqual([]);
  });
});

describe("control archetype rules", () => {
  it("no longer narrows development to [Blocker]s while losing the race", () => {
    const game = posedTurn(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        opponentBoard: [
          character("big-a", "OP12-045"),
          character("big-b", "OP12-045"),
        ],
        hand: [instance("blocker", "OP12-050"), instance("body", "OP12-045")],
      },
    ).build();

    const modules = policiesForDeck(
      observe(game.state, "p1").self.leader.cardNumber,
    );
    expect(modules.map((module) => module.id)).not.toContain(
      "strategy:control#prefer-blocker",
    );
    // Scoped to strategy: modules because deck-level rules may rank these cards independently of the archetype layer.
    const scoreOf = (instanceId: string) =>
      modules
        .filter((module) => module.id.startsWith("strategy:"))
        .flatMap((module) =>
          contributions(game.state, module.id).filter(
            (entry) =>
              entry.action.type === "play-card" &&
              entry.action.cardInstanceId === instanceId,
          ),
        )
        .reduce((total, entry) => total + entry.score, 0);
    expect(scoreOf("blocker")).toBe(scoreOf("body"));
  });

  it("blocks a survivable hit at its Life floor rather than absorbing it", () => {
    const game = posedTurn(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 3,
        selfBoard: [character("blocker", "OP12-050")],
        opponentBoard: [character("big-a", "OP12-045")],
      },
    )
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "big-a",
        targetInstanceId: "p1-leader",
        attackPower: 6_000,
        counterPower: 0,
      })
      .build();

    const passOpinion = contributions(
      game.state,
      "strategy:control#preserve-life",
    ).find((entry) => entry.action.type === "pass");
    expect(passOpinion?.reason).toContain("Life is not a resource");
  });

  it("leaves the Blocker alone once the hit has already been stopped", () => {
    const game = posedTurn(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 3,
        selfBoard: [character("blocker", "OP12-050")],
        opponentBoard: [character("big-a", "OP12-045")],
      },
    )
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "big-a",
        targetInstanceId: "p1-leader",
        attackPower: 6_000,
        counterPower: 2_000,
      })
      .build();

    expect(
      contributions(game.state, "strategy:control#preserve-life").find(
        (entry) => entry.action.type === "pass",
      ),
    ).toBeUndefined();
  });

  it("leaves a Character-targeted attack alone at the Life floor", () => {
    const game = posedTurn(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 3,
        selfBoard: [
          character("blocker", "OP12-050"),
          character("victim", "OP12-045"),
        ],
        opponentBoard: [character("big-a", "OP12-045")],
      },
    )
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "big-a",
        targetInstanceId: "victim",
        attackPower: 9_000,
        counterPower: 0,
      })
      .build();

    expect(
      contributions(game.state, "strategy:control#preserve-life").find(
        (entry) => entry.action.type === "pass",
      ),
    ).toBeUndefined();
  });

  it("leaves the Blocker alone above the Life floor", () => {
    const game = posedTurn(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 4,
        selfBoard: [character("blocker", "OP12-050")],
        opponentBoard: [character("big-a", "OP12-045")],
      },
    )
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "big-a",
        targetInstanceId: "p1-leader",
        attackPower: 6_000,
        counterPower: 0,
      })
      .build();

    expect(
      contributions(game.state, "strategy:control#preserve-life").find(
        (entry) => entry.action.type === "pass",
      ),
    ).toBeUndefined();
  });
});

describe("deck profiles for ST33 to ST36", () => {
  it("ST33 stops an attacker rather than trading with it", () => {
    const game = posedTurn(
      "(Blue) Kuzan - Starter Deck 33",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        opponentBoard: [character("attacker", "OP12-045")],
        hand: [instance("freeze", "OP12-043"), instance("body", "OP12-045")],
      },
    ).build();

    const freeze = playScore(
      game.state,
      "strategy:control-kuzan-st33#stop-the-attacker",
      "freeze",
    );
    expect(freeze?.reason).toContain("without taking it off the field");
    expect(
      playScore(
        game.state,
        "strategy:control-kuzan-st33#stop-the-attacker",
        "body",
      ),
    ).toBeUndefined();
  });

  it("ST34 buys the DON!! refund before the bigger body", () => {
    const game = posedTurn(
      "(Purple) Charlotte Katakuri - Starter Deck 34",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        hand: [instance("ramp", "ST34-002"), instance("body", "OP11-068")],
      },
    ).build();

    expect(
      playScore(game.state, "strategy:control-katakuri-st34#ramp-first", "ramp")
        ?.reason,
    ).toContain("pays for every turn after it");
    expect(
      playScore(
        game.state,
        "strategy:control-katakuri-st34#ramp-first",
        "body",
      ),
    ).toBeUndefined();
  });

  it("ST35 reaches cost 8 through printed text, not printed cost", () => {
    const game = posedTurn(
      "(Red/Black) Sabo - Starter Deck 35",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        hand: [instance("kuma", "ST35-005"), instance("lindbergh", "ST35-002")],
      },
    ).build();

    expect(
      playScore(
        game.state,
        "strategy:midrange-sabo-st35#enable-the-aura",
        "kuma",
      )?.reason,
    ).toContain("Land a cost-8 body");
    expect(
      playScore(
        game.state,
        "strategy:midrange-sabo-st35#enable-the-aura",
        "lindbergh",
      ),
    ).toBeUndefined();
  });

  it("ST35 puts the aura's DON!! on the Leader once the condition is met", () => {
    const game = posedTurn(
      "(Red/Black) Sabo - Starter Deck 35",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfBoard: [character("kuma", "ST35-005")],
      },
    ).build();

    const leaderAttachment = contributions(
      game.state,
      "strategy:midrange-sabo-st35#switch-on-the-aura",
    ).find(
      (entry) =>
        entry.action.type === "attach-don" &&
        entry.action.targetInstanceId === "p1-leader",
    );
    expect(leaderAttachment?.reason).toContain("for the whole board");
    const withoutEnabler = posedTurn(
      "(Red/Black) Sabo - Starter Deck 35",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {},
    ).build();
    expect(
      contributions(
        withoutEnabler.state,
        "strategy:midrange-sabo-st35#switch-on-the-aura",
      ),
    ).toEqual([]);
  });

  it("ST35 declines to pay for Life its own Leader is charging it for", () => {
    // Opponent must stay at 1 Life so mustStabilise does not turn off the tested rule.
    const game = posedTurn(
      "(Red/Black) Sabo - Starter Deck 35",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 4,
        opponentLife: 1,
        opponentBoard: [character("attacker", "OP12-045")],
        hand: [instance("counter", "ST35-002"), instance("spare", "OP13-005")],
      },
    )
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "p1-leader",
          attackPower: 8_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const counters = contributions(
      game.state,
      "strategy:midrange-sabo-st35#spend-life-to-four",
    ).filter((entry) => entry.action.type === "counter");
    expect(counters.length).toBeGreaterThan(0);
    for (const counter of counters) {
      expect(counter.reason).toContain("paying 1000 power for the buffer");
    }
  });

  it("ST35 pays again once Life is below the penalty", () => {
    const game = posedTurn(
      "(Red/Black) Sabo - Starter Deck 35",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 3,
        opponentLife: 1,
        opponentBoard: [character("attacker", "OP12-045")],
        hand: [instance("counter", "ST35-002")],
      },
    )
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "p1-leader",
          attackPower: 8_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    expect(
      contributions(
        game.state,
        "strategy:midrange-sabo-st35#spend-life-to-four",
      ).filter((entry) => entry.action.type === "counter"),
    ).toEqual([]);
  });

  it("ST36 keeps a body inside the Leader's restand band", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfBoard: [character("tiny", "ST36-004")],
        hand: [
          instance("in-band", "ST36-002"),
          instance("out-of-band", "ST36-004"),
        ],
      },
    ).build();

    expect(
      playScore(
        game.state,
        "strategy:midrange-kid-st36#keep-a-restand-target",
        "in-band",
      )?.reason,
    ).toContain("end-of-turn restand");
    expect(
      playScore(
        game.state,
        "strategy:midrange-kid-st36#keep-a-restand-target",
        "out-of-band",
      ),
    ).toBeUndefined();
  });

  it("ST36 stops wanting one once the band is occupied", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfBoard: [character("in-band", "ST36-002")],
        hand: [instance("another", "P-088")],
      },
    ).build();

    expect(
      contributions(
        game.state,
        "strategy:midrange-kid-st36#keep-a-restand-target",
      ),
    ).toEqual([]);
  });

  it("ST36 absorbs a hit while ahead on Life, because its own cards read parity", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 4,
        opponentLife: 2,
        opponentBoard: [character("attacker", "OP12-045")],
        hand: [instance("counter", "ST36-001"), instance("spare", "P-088")],
      },
    )
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "p1-leader",
          attackPower: 8_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const counters = contributions(
      game.state,
      "strategy:midrange-kid-st36#life-parity",
    ).filter((entry) => entry.action.type === "counter");
    expect(counters.length).toBeGreaterThan(0);
    for (const counter of counters) {
      expect(counter.reason).toContain("Life parity");
    }
  });

  it("ST36 defends once Life is level", () => {
    const game = posedTurn(
      "(Yellow) Eustass Kid - Starter Deck 36",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
      {
        selfLife: 3,
        opponentLife: 3,
        opponentBoard: [character("attacker", "OP12-045")],
        hand: [instance("counter", "ST36-001")],
      },
    )
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "p1-leader",
          attackPower: 8_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    expect(
      contributions(
        game.state,
        "strategy:midrange-kid-st36#life-parity",
      ).filter((entry) => entry.action.type === "counter"),
    ).toEqual([]);
  });
});
