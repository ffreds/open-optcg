import { describe, expect, it } from "vitest";
import {
  createSearchBlockerModule,
  policyContext,
  tactics,
} from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";

import { character, instance, scenario } from "./support/index.js";

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;

const DECK = "(Red/Green) Luffy & Ace - Starter Deck 30";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

const DECK_TOP = [
  instance("blocker", "OP10-011"),
  instance("body", "OP12-015"),
  instance("sunny", "ST31-005"),
];

function search({ don, threat }: { don: number; threat: boolean }) {
  const game = scenario()
    .decks(DECK, OPPONENT)
    .seed("search-blocker")
    .atTurn(9, { active: "p1" })
    .bareTable()
    .withHand("p1", [instance("searcher", "OP01-016")])
    .withDeckTop("p1", DECK_TOP)
    .withBoard(
      "p2",
      threat ? [character("threat", "ST34-002", { playedTurn: 1 })] : [],
    )
    .withState((state) => {
      if (!threat) state.players.p2.leaderRested = true;
    })
    // bareTable() starts with 10 DON!! on the field; moving 10 - don to the DON!! deck leaves don on the field
    .withDonDeck("p1", 10 - don)
    .build();
  game.play({ type: "play-card", cardInstanceId: "searcher" });
  const observation = observe(game.state, "p1");
  return {
    observation,
    actions: observation.legalActions.filter(
      (action): action is EffectAction => action.type === "resolve-effect",
    ),
  };
}

function scores(
  observation: GameObservation,
  actions: readonly EffectAction[],
) {
  const module = createSearchBlockerModule();
  const context = policyContext(observation);
  const byCard = new Map<string, number | undefined>();
  for (const action of actions) {
    const contribution = module.rankAmong?.(context, action);
    byCard.set(
      action.option.kind === "card" ? action.option.card.instanceId : "skip",
      typeof contribution === "number" ? contribution : contribution?.score,
    );
  }
  return byCard;
}

describe("search-blocker", () => {
  it("takes the Blocker over a same-cost non-Blocker", () => {
    const { observation, actions } = search({ don: 6, threat: true });
    expect(tactics(observation).incomingLeaderAttacks).toBeGreaterThan(0);
    const score = scores(observation, actions);

    expect(score.get("blocker")!).toBeGreaterThan(score.get("body")!);
    expect(score.get("blocker")!).toBeGreaterThan(score.get("sunny")!);
  });

  it("scores the non-Blockers rather than passing over them", () => {
    const { observation, actions } = search({ don: 6, threat: true });
    const score = scores(observation, actions);

    expect(score.get("body")!).toBeLessThan(0);
    expect(score.get("sunny")!).toBeLessThan(0);
  });

  it("says nothing with no swing coming back", () => {
    const { observation, actions } = search({ don: 6, threat: false });
    expect(tactics(observation).incomingLeaderAttacks).toBe(0);
    const score = scores(observation, actions);

    expect(score.get("blocker")).toBeUndefined();
    expect(score.get("body")).toBeUndefined();
  });

  it("says nothing about a Blocker the DON!! cannot pay for", () => {
    const { observation, actions } = search({ don: 2, threat: true });
    expect(tactics(observation).incomingLeaderAttacks).toBeGreaterThan(0);
    const score = scores(observation, actions);

    expect(score.get("blocker")).toBeUndefined();
    expect(score.get("body")).toBeUndefined();
  });

  it("says nothing about declining the search", () => {
    const { observation, actions } = search({ don: 6, threat: true });
    const score = scores(observation, actions);

    expect(score.get("skip")).toBeUndefined();
  });
});
