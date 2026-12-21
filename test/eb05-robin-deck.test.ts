import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import {
  deckManifests,
  deckShelf,
  loadDeck,
  validateDeck,
} from "@one-piece-sim/decks";
import { observe } from "@one-piece-sim/engine-core";
import type { LegalAction } from "@one-piece-sim/protocol";
import { instance, scenario } from "./support/index.js";

const LIST = "(Green/Yellow) Nico Robin - TCG Match Making EB05 2026-11-12 #4";
/** Katakuri, so no matchup module intercepts ahead of the deck's own rules. */
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "EB05-010";

describe("the TCG Match Making EB05 Robin list", () => {
  it("is a Standard-legal 50 under EB05-010, shelved under Tournaments", () => {
    const manifest = deckManifests[LIST]!;
    expect(loadDeck(LIST)).toHaveLength(50);
    expect(manifest.leader).toBe(LEADER);
    expect(validateDeck(manifest)).toEqual({
      cardCount: 50,
      format: "standard",
      errors: [],
    });
    expect(deckShelf(LIST)).toBe("tournament");
  });
});

describe("the opening hand", () => {
  async function decision(hand: readonly string[]): Promise<string> {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("robin-eb05-mulligan")
      .withHand(
        "p1",
        hand.map((cardNumber, index) => instance(`card-${index}`, cardNumber)),
      )
      .build();
    const agent = new RegistryRulesAgent(LEADER);
    const action: LegalAction = await agent.chooseAction(
      observe(game.state, "p1"),
    );
    return action.type === "mulligan-decision" ? action.decision : action.type;
  }

  it("keeps Atlas or Lilith and ships a hand whose only cheap card is an Event", async () => {
    expect(
      await decision([
        "EB05-050",
        "EB05-016",
        "EB05-055",
        "OP17-022",
        "OP17-112",
      ]),
    ).toBe("keep");
    expect(
      await decision([
        "OP13-113",
        "EB05-016",
        "EB05-055",
        "OP17-022",
        "OP17-112",
      ]),
    ).toBe("keep");
    expect(
      await decision([
        "OP06-115",
        "EB05-016",
        "EB05-055",
        "OP17-022",
        "OP17-112",
      ]),
    ).toBe("mulligan");
  });

  it("ships a hand whose only cheap cards are Olvia and Nojiko", async () => {
    expect(
      await decision([
        "OP09-106",
        "EB05-057",
        "EB05-016",
        "EB05-055",
        "OP17-022",
      ]),
    ).toBe("mulligan");
  });

  it("ships a Wisdom List hand whose only cheap cards are Olvia and Nojiko", async () => {
    expect(
      await decision([
        "EB05-056",
        "EB05-057",
        "EB05-016",
        "EB05-055",
        "OP17-022",
      ]),
    ).toBe("mulligan");
  });
});
