import { describe, expect, it } from "vitest";
import {
  createAreaReplacementChoiceModule,
  createBoardReplacementModule,
  createReplacementBlockerModule,
  policyContext,
  tactics,
} from "@one-piece-sim/agents/local";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";

import { character, instance, scenario } from "./support/index.js";

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;

const DECK = "(Green/Blue) Monkey.D.Luffy - Official Feature Deck";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

function fullBoard(handCard: string) {
  return scenario()
    .decks(DECK, OPPONENT)
    .seed("format-area-limit")
    .atTurn(7, { active: "p1" })
    .bareTable()
    .withBoard("p1", [
      character("mr2", "OP16-055", { playedTurn: 1 }),
      character("luffy", "OP16-034", { playedTurn: 1 }),
      character("luffy-2", "OP16-034", { playedTurn: 1 }),
      character("ivankov", "OP16-026", { playedTurn: 1 }),
      character("mr1", "OP16-054", { playedTurn: 1 }),
    ])
    .withHand("p1", [instance("incoming", handCard)])
    .withDon("p1", { active: 6 })
    .build();
}

const playOf = (observation: GameObservation) =>
  observation.legalActions.find(
    (action) =>
      action.type === "play-card" && action.cardInstanceId === "incoming",
  )!;

const vetoOf = (observation: GameObservation, act: LegalAction) =>
  createBoardReplacementModule().veto?.(policyContext(observation), act);

describe("board-replacement-cost", () => {
  it("vetoes a play whose body is no stronger than the weakest one it replaces", () => {
    const observation = observe(fullBoard("OP16-034").state, "p1");

    expect(observation.self.board).toHaveLength(5);
    expect(vetoOf(observation, playOf(observation))).toBeDefined();
  });

  it("leaves a play that is a real power upgrade alone", () => {
    const observation = observe(fullBoard("OP16-032").state, "p1");

    expect(vetoOf(observation, playOf(observation))).toBeUndefined();
  });

  it("says nothing at all while the board has room", () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("format-area-room")
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withBoard("p1", [character("mr2", "OP16-055", { playedTurn: 1 })])
      .withHand("p1", [instance("incoming", "OP16-034")])
      .withDon("p1", { active: 6 })
      .build();
    const observation = observe(game.state, "p1");

    expect(vetoOf(observation, playOf(observation))).toBeUndefined();
  });

  it("stops reserving DON!! for a 'play' that is only a swap", () => {
    const game = scenario()
      .decks(DECK, OPPONENT)
      .seed("format-area-reservation")
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("mr2", "OP16-055", { playedTurn: 1 }),
        character("luffy", "OP16-034", { playedTurn: 1 }),
        character("luffy-2", "OP16-034", { playedTurn: 1 }),
        character("ivankov", "OP16-026", { playedTurn: 1 }),
        character("mr1", "OP16-054", { playedTurn: 1 }),
      ])
      .withHand("p1", [instance("incoming", "OP16-055")])
      .withDon("p1", { active: 2 })
      .build();
    const full = tactics(observe(game.state, "p1"));

    expect(full.cheapestAffordablePlay).toBe(2);
    expect(full.attachmentBlocksAllDevelopment).toBe(false);
  });
});

describe("area-replacement-choice", () => {
  function replacementOptions(): {
    observation: GameObservation;
    actions: readonly EffectAction[];
  } {
    const game = fullBoard("OP16-055");
    game.play({ type: "play-card", cardInstanceId: "incoming" });
    const observation = observe(game.state, "p1");
    return {
      observation,
      actions: observation.legalActions.filter(
        (action): action is EffectAction => action.type === "resolve-effect",
      ),
    };
  }

  function scores(): Map<string, number> {
    const { observation, actions } = replacementOptions();
    const module = createAreaReplacementChoiceModule();
    const context = policyContext(observation);
    const byOption = new Map<string, number>();
    for (const action of actions) {
      const contribution = module.rank?.(context, action);
      byOption.set(
        action.optionId,
        typeof contribution === "number"
          ? contribution
          : (contribution?.score ?? 0),
      );
    }
    return byOption;
  }

  it("offers every body on the field once the sixth Character arrives", () => {
    const { actions } = replacementOptions();

    expect(actions.map((action) => action.effectKind)).toEqual(
      Array.from({ length: 5 }, () => "character-area-replacement"),
    );
  });

  it("gives up a 0-power duplicate before a 4000-power engine piece", () => {
    const score = scores();

    expect(score.get("luffy")).toBeGreaterThan(score.get("ivankov")!);
    expect(score.get("luffy")).toBeGreaterThan(score.get("mr1")!);
  });

  it("breaks a power tie towards the duplicated name", () => {
    const score = scores();

    expect(score.get("luffy")).toBeGreaterThan(score.get("mr2")!);
  });

  it("does not name the first body offered, which is what the trace did", () => {
    const { actions } = replacementOptions();
    const score = scores();
    const best = [...score.entries()].sort(
      (left, right) => right[1] - left[1],
    )[0];

    expect(actions[0]?.optionId).toBe("mr2");
    expect(best?.[0]).not.toBe("mr2");
  });

  it("says nothing about effect kinds it was not written for", () => {
    const game = fullBoard("OP16-034");
    game.play({ type: "play-card", cardInstanceId: "incoming" });
    const observation = observe(game.state, "p1");
    const module = createAreaReplacementChoiceModule();
    const context = policyContext(observation);
    const other = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.effectKind !== "character-area-replacement",
    );

    if (other) expect(module.rank?.(context, other)).toBeUndefined();
    const replacement = observation.legalActions.find(
      (action) =>
        action.type === "resolve-effect" &&
        action.effectKind === "character-area-replacement",
    );
    expect(replacement).toBeDefined();
    expect(module.rank?.(context, replacement!)).toBeDefined();
  });
});

describe("replacement-blocker", () => {
  const ROBIN =
    "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1";
  const YAMATO = "OP17-074";
  const BRULEE = "ST34-003";
  const DAIFUKU = "OP17-107";
  const SWEET_3 = "OP17-114";

  function robinBoard(
    overrides: Partial<Parameters<typeof character>[2]> = {},
    swap?: { big: string },
  ): { observation: GameObservation; actions: readonly EffectAction[] } {
    const game = scenario()
      .decks(ROBIN, OPPONENT)
      .seed("replacement-blocker")
      .atTurn(7, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("brulee", BRULEE),
        character("daifuku", DAIFUKU),
        swap ? character("big", swap.big) : character("daifuku-2", DAIFUKU),
        character("smoothie", "OP17-106"),
        character("yamato", YAMATO, overrides),
      ])
      .withHand("p1", [instance("incoming", SWEET_3)])
      .withDon("p1", { active: 8 })
      .build();
    game.play({ type: "play-card", cardInstanceId: "incoming" });
    const observation = observe(game.state, "p1");
    return {
      observation,
      actions: observation.legalActions.filter(
        (action): action is EffectAction => action.type === "resolve-effect",
      ),
    };
  }

  function scores(
    overrides: Partial<Parameters<typeof character>[2]> = {},
    swap?: { big: string },
  ): Map<string, number> {
    const { observation, actions } = robinBoard(overrides, swap);
    const context = policyContext(observation);
    const modules = [
      createAreaReplacementChoiceModule(),
      createReplacementBlockerModule(),
    ];
    const byOption = new Map<string, number>();
    for (const action of actions) {
      let total = 0;
      for (const module of modules) {
        const contribution = module.rank?.(context, action);
        total +=
          typeof contribution === "number"
            ? contribution
            : (contribution?.score ?? 0);
      }
      byOption.set(action.optionId, total);
    }
    return byOption;
  }

  it("keeps the 1000 Blocker and gives up the bigger bare body", () => {
    const score = scores();

    const powerOnly = createAreaReplacementChoiceModule();
    const { observation, actions } = robinBoard();
    const context = policyContext(observation);
    const powerScore = (optionId: string) => {
      const action = actions.find(
        (candidate) => candidate.optionId === optionId,
      )!;
      const contribution = powerOnly.rank?.(context, action);
      return typeof contribution === "number"
        ? contribution
        : (contribution?.score ?? 0);
    };
    expect(powerScore("yamato")).toBeGreaterThan(powerScore("brulee"));

    expect(score.get("brulee")).toBeGreaterThan(score.get("yamato")!);
  });

  it("still gives up a small Blocker rather than the board's biggest body", () => {
    const score = scores({}, { big: "OP17-101" });

    expect(score.get("yamato")).toBeGreaterThan(score.get("big")!);
  });

  it("says nothing about a Blocker that is already rested", () => {
    const { observation, actions } = robinBoard({ rested: true });
    const context = policyContext(observation);
    const module = createReplacementBlockerModule();

    for (const action of actions) {
      expect(module.rank?.(context, action)).toBeUndefined();
    }
    expect(scores({ rested: true }).get("yamato")).toBeGreaterThan(
      scores({ rested: true }).get("brulee")!,
    );
  });

  it("says nothing about a Blocker that cannot be rested to block", () => {
    const { observation, actions } = robinBoard({ cannotRestUntilTurn: 8 });
    const context = policyContext(observation);
    const module = createReplacementBlockerModule();

    for (const action of actions) {
      expect(module.rank?.(context, action)).toBeUndefined();
    }
  });
});

describe("board-replacement-cost prices the body the choice will give up", () => {
  const ROBIN =
    "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1";
  const YAMATO = "OP17-074";
  const BRULEE = "ST34-003";
  const LINLIN = "OP17-112";
  const PEROSPERO = "OP17-110";
  const TEACH = "OP16-119";

  function robinBoard(
    incoming: string,
    yamato: Partial<Parameters<typeof character>[2]> = {},
  ): GameObservation {
    const game = scenario()
      .decks(ROBIN, OPPONENT)
      .seed("board-replacement-blocker")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("yamato", YAMATO, yamato),
        character("linlin", LINLIN),
        character("perospero", PEROSPERO),
        character("teach", TEACH),
        character("brulee", BRULEE, { playedTurn: 9 }),
      ])
      .withHand("p1", [instance("incoming", incoming)])
      .withDon("p1", { active: 3 })
      .build();
    return observe(game.state, "p1");
  }

  it("vetoes a second 2000 whose only cheaper body by power is a Blocker", () => {
    const observation = robinBoard(BRULEE);
    const weakestByPower = [...observation.self.board].sort(
      (left, right) => left.currentPower - right.currentPower,
    )[0]!;
    expect(weakestByPower.cardNumber).toBe(YAMATO);
    expect(weakestByPower.blocker).toBe(true);

    expect(vetoOf(observation, playOf(observation))).toBeDefined();
  });

  it("lets the same play through once the Blocker is rested", () => {
    const observation = robinBoard(BRULEE, { rested: true });

    expect(vetoOf(observation, playOf(observation))).toBeUndefined();
  });

  it("credits an incoming Blocker with its block as well", () => {
    const observation = robinBoard(YAMATO, { rested: true });

    expect(vetoOf(observation, playOf(observation))).toBeUndefined();
  });
});

describe("a replacement raised by a card program", () => {
  const ROBIN =
    "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1";

  function afterPerospero(): {
    observation: GameObservation;
    actions: readonly EffectAction[];
  } {
    const game = scenario()
      .decks(ROBIN, OPPONENT)
      .seed("program-replacement")
      .atTurn(10, { active: "p1" })
      .bareTable()
      .withBoard("p1", [
        character("linlin", "OP17-112"),
        character("daifuku", "OP17-107"),
        character("daifuku-2", "OP17-107"),
        character("pudding", "OP17-109"),
      ])
      .withHand("p1", [
        instance("perospero", "OP17-110"),
        instance("oven", "OP17-102"),
      ])
      .withDon("p1", { active: 10 })
      .build();
    game.play({ type: "play-card", cardInstanceId: "perospero" });
    game.play({ type: "resolve-effect", optionId: "oven" });
    const observation = observe(game.state, "p1");
    return {
      observation,
      actions: observation.legalActions.filter(
        (action): action is EffectAction => action.type === "resolve-effect",
      ),
    };
  }

  it("reports the choice as an area replacement, not a bare mechanic choice", () => {
    const { actions } = afterPerospero();

    expect(actions.map((action) => action.summary)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("to make room for Charlotte Oven"),
      ]),
    );
    expect(actions.map((action) => action.effectKind)).toEqual(
      Array.from({ length: 5 }, () => "area-replacement"),
    );
  });

  it("is ranked by the replacement choice, which keeps the 12000", () => {
    const { observation, actions } = afterPerospero();
    const module = createAreaReplacementChoiceModule();
    const context = policyContext(observation);
    const score = (optionId: string): number => {
      const contribution = module.rank?.(
        context,
        actions.find((action) => action.optionId === optionId)!,
      );
      return typeof contribution === "number"
        ? contribution
        : (contribution?.score ?? Number.NaN);
    };

    expect(actions[0]?.optionId).toBe("linlin");
    expect(score("linlin")).toBeLessThan(score("pudding"));
  });

  it("is answered by the Robin pilot with anything but the Linlin", async () => {
    const { observation } = afterPerospero();
    const chosen = await new RegistryRulesAgent("OP09-062").chooseAction(
      observation,
    );

    expect(chosen.type).toBe("resolve-effect");
    expect(chosen).not.toMatchObject({ optionId: "linlin" });
  });
});
