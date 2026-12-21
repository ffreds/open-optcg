import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { policiesForDeck, policyContext } from "@one-piece-sim/agents/local";
import type { LegalAction } from "@one-piece-sim/protocol";

import { character, copies, instance, scenario } from "./support/index.js";

function contribution(
  state: Parameters<typeof observe>[0],
  moduleId: string,
  cardInstanceId: string,
): number | undefined {
  const observation = observe(state, "p1");
  const context = policyContext(observation);
  const module = policiesForDeck(observation.self.leader.cardNumber).find(
    (candidate) => candidate.id === moduleId,
  );
  if (!module) throw new Error(`no module ${moduleId}`);
  return observation.legalActions.flatMap((action: LegalAction) => {
    if (action.type !== "play-card") return [];
    if (action.cardInstanceId !== cardInstanceId) return [];
    const ranked = module.rank?.(context, action);
    if (ranked === undefined) return [];
    return [typeof ranked === "number" ? ranked : ranked.score];
  })[0];
}

function st34Turn(hand: ReturnType<typeof instance>[]) {
  return scenario()
    .decks(
      "(Purple) Charlotte Katakuri - Starter Deck 34",
      "(Red) Monkey.D.Luffy - Starter Deck 31",
    )
    .seed("st34-play-rules")
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withLife("p1", copies(4, "OP11-003", "p1-life"))
    .withLife("p2", copies(4, "OP11-003", "p2-life"))
    .withBoard("p2", [character("body", "ST31-002")])
    .withHand("p1", hand)
    .build();
}

describe("ST34 play ordering", () => {
  it("puts the finisher above the ramp bodies, as the old +200 bonus did", () => {
    const posed = st34Turn([
      instance("linlin", "ST34-004"),
      instance("pudding", "EB03-035"),
    ]);

    expect(
      contribution(posed.state, "st34#linlin-finisher", "linlin") ?? 0,
    ).toBeGreaterThan(
      contribution(posed.state, "st34#ramp-bodies", "pudding") ?? 0,
    );
  });

  it("prefers both ramp bodies flat, without gating either on its clause", () => {
    const posed = st34Turn([
      instance("pudding", "EB03-035"),
      instance("cracker", "ST34-002"),
    ]);

    expect(
      contribution(posed.state, "st34#ramp-bodies", "pudding"),
    ).toBeGreaterThan(0);
    expect(
      contribution(posed.state, "st34#ramp-bodies", "cracker"),
    ).toBeGreaterThan(0);
  });

  it("scores every play, so no gated rule can hide the rest", () => {
    const posed = st34Turn([
      instance("daifuku", "OP11-068"),
      instance("anana", "OP11-065"),
    ]);

    expect(
      contribution(posed.state, "st34#develop-by-value", "daifuku"),
    ).toBeGreaterThan(
      contribution(posed.state, "st34#develop-by-value", "anana") ?? 0,
    );
  });
});
