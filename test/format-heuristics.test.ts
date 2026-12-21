import { describe, expect, it } from "vitest";
import {
  createDonReservationModule,
  createStageReplacementModule,
  resolveWithModules,
  tactics,
  type PolicyModule,
} from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { copies, instance, scenario } from "./support/index.js";

describe("a play veto and a development veto in the same turn", () => {
  function deadlockedTurn() {
    return scenario()
      .decks(
        "(Black/Yellow) Marshall.D.Teach - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-veto-deadlock")
      .bareTable()
      .atTurn(4, { active: "p1" })
      .withStage("p1", instance("stage-in-play", "OP09-099"))
      .withHand("p1", [instance("second-copy", "OP09-099")])
      .withLife("p2", copies(3, "ST21-003", "p2-life"))
      .withDonDeck("p1", 9)
      .build();
  }

  const modules = [
    createStageReplacementModule(),
    createDonReservationModule(),
  ];

  const spy = (() => {
    let types: string[] = [];
    return {
      seen: () => types,
      module: {
        id: "spy",
        decide: (context) => {
          types = context.actions.map((action) => action.type);
          return undefined;
        },
      } satisfies PolicyModule,
    };
  })();

  it("still refuses the copy that replaces the Stage with itself", () => {
    const observation = observe(deadlockedTurn().state, "p1");
    const decision = resolveWithModules(observation, modules);

    expect(decision.action.type).not.toBe("play-card");
    expect(decision.narrowedBy).toContain("stage-replacement");
  });

  it("stops reserving the turn's last DON!! for a play nothing will make", () => {
    const observation = observe(deadlockedTurn().state, "p1");
    expect(tactics(observation).attachmentBlocksAllDevelopment).toBe(true);

    const decision = resolveWithModules(observation, [...modules, spy.module]);

    expect(decision.narrowedBy).not.toContain("don-reservation");
    // Asserted on the candidate set rather than the decision because the ladder takes the Stage's ability before attach-don.
    expect(spy.seen()).toContain("attach-don");
  });

  it("keeps reserving it while the play is one the seat would actually make", () => {
    const game = scenario()
      .decks(
        "(Black/Yellow) Marshall.D.Teach - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("format-veto-deadlock-open")
      .bareTable()
      .atTurn(4, { active: "p1" })
      .withHand("p1", [instance("first-copy", "OP09-099")])
      .withLife("p2", copies(3, "ST21-003", "p2-life"))
      .withDonDeck("p1", 9)
      .build();
    const decision = resolveWithModules(observe(game.state, "p1"), [
      ...modules,
      spy.module,
    ]);

    expect(decision.narrowedBy).toContain("don-reservation");
    expect(spy.seen()).not.toContain("attach-don");
  });
});
