import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import {
  DECKS_ON_THE_GENERIC_MULLIGAN,
  RegistryRulesAgent,
  policiesForDeck,
} from "@one-piece-sim/agents/local";
import { SELECTABLE_DECK_IDS, resolveDeck } from "@one-piece-sim/decks";

import { copies, instance, scenario } from "./support/index.js";

const OPPONENT = "(Green) Roronoa Zoro - Starter Deck 32";

const leaders = SELECTABLE_DECK_IDS.map((id) => ({
  id,
  leader: resolveDeck(id).leader,
}));

const mulliganVerdict = async (
  deck: string,
  hand: ReturnType<typeof instance>[],
): Promise<string | undefined> => {
  const game = scenario()
    .decks(deck, OPPONENT)
    .seed(`mulligan-${deck}`)
    .withHand("p1", hand)
    .allowPartialState()
    .build();
  const agent = new RegistryRulesAgent(resolveDeck(deck).leader);
  const decided = await agent.chooseAction(observe(game.state, "p1"));
  const chosen = game
    .legalActions()
    .find((action) => action.actionId === decided.actionId);
  return chosen?.type === "mulligan-decision" ? chosen.decision : undefined;
};

describe("the mulligan is registered per deck", () => {
  it("gives every deck either its own rule or a place on the admitted list", () => {
    const missing = leaders.filter(
      ({ leader }) =>
        !policiesForDeck(leader).some((module) =>
          module.id.endsWith("-mulligan"),
        ) && !DECKS_ON_THE_GENERIC_MULLIGAN.includes(leader),
    );
    expect(missing.map((entry) => `${entry.leader} ${entry.id}`)).toEqual([]);
  });

  it("holds the admitted list to a ratchet", () => {
    expect(DECKS_ON_THE_GENERIC_MULLIGAN.length).toBeLessThanOrEqual(10);
    for (const leader of DECKS_ON_THE_GENERIC_MULLIGAN) {
      expect(leaders.map((entry) => entry.leader)).toContain(leader);
    }
  });

  it("keeps the admitted decks on the generic keep, not on no rule", () => {
    for (const leader of DECKS_ON_THE_GENERIC_MULLIGAN) {
      expect(
        policiesForDeck(leader).filter((module) =>
          module.id.endsWith("-mulligan"),
        ),
      ).toEqual([]);
    }
  });
});

describe("the extracted rules reach the same verdicts", () => {
  it("keeps an ST31 hand with a searcher", async () => {
    await expect(
      mulliganVerdict("(Red) Monkey.D.Luffy - Starter Deck 31", [
        instance("sunny", "ST31-005"),
        ...copies(4, "OP04-016", "manners"),
      ]),
    ).resolves.toBe("keep");
  });

  it("mulligans an ST31 hand of nothing the curve can use", async () => {
    await expect(
      mulliganVerdict("(Red) Monkey.D.Luffy - Starter Deck 31", [
        instance("luffy", "ST31-001"),
        ...copies(4, "OP04-016", "manners"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("mulligans an Enel hand of Events", async () => {
    await expect(
      mulliganVerdict("(Purple) Enel - Official Feature Deck", [
        ...copies(5, "OP15-074", "varie"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("keeps an Enel hand with an early Character", async () => {
    await expect(
      mulliganVerdict("(Purple) Enel - Official Feature Deck", [
        instance("ohm", "OP15-061"),
        ...copies(4, "OP15-074", "varie"),
      ]),
    ).resolves.toBe("keep");
  });

  it("mulligans a Xebec hand of nothing but Events", async () => {
    await expect(
      mulliganVerdict("(Blue) Rocks.D.Xebec - Official Feature Deck", [
        ...copies(5, "OP17-055", "authority"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("mulligans a Xebec hand with a body but nothing that can defend", async () => {
    await expect(
      mulliganVerdict("(Blue) Rocks.D.Xebec - Official Feature Deck", [
        instance("kyo", "OP17-045"),
        ...copies(4, "OP17-040", "newgate"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("keeps a Xebec hand with an early body and a card that can say no", async () => {
    await expect(
      mulliganVerdict("(Blue) Rocks.D.Xebec - Official Feature Deck", [
        instance("kyo", "OP17-045"),
        instance("fullalead", "OP17-057"),
        ...copies(3, "OP17-040", "newgate"),
      ]),
    ).resolves.toBe("keep");
  });

  it("mulligans an ST-30 hand with no searcher", async () => {
    await expect(
      mulliganVerdict("(Red/Green) Luffy & Ace - Starter Deck 30", [
        ...copies(2, "ST30-005", "jozu"),
        ...copies(2, "ST30-013", "bentham"),
        instance("newgate", "ST30-003"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("keeps an ST-30 hand with either searcher", async () => {
    await expect(
      mulliganVerdict("(Red/Green) Luffy & Ace - Starter Deck 30", [
        instance("inazuma", "ST30-002"),
        ...copies(4, "ST30-005", "jozu"),
      ]),
    ).resolves.toBe("keep");
    await expect(
      mulliganVerdict("(Red/Green) Luffy & Ace - Starter Deck 30", [
        instance("trouble", "ST30-017"),
        ...copies(4, "ST30-005", "jozu"),
      ]),
    ).resolves.toBe("keep");
  });

  it("mulligans a Shanks hand of large bodies", async () => {
    await expect(
      mulliganVerdict("(Green) Shanks - Official Feature Deck", [
        ...copies(2, "OP17-038", "ugly"),
        ...copies(3, "OP17-022", "shanks"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("keeps a Shanks hand with either searcher", async () => {
    await expect(
      mulliganVerdict("(Green) Shanks - Official Feature Deck", [
        instance("limejuice", "OP17-032"),
        ...copies(4, "OP17-022", "shanks"),
      ]),
    ).resolves.toBe("keep");
    await expect(
      mulliganVerdict("(Green) Shanks - Official Feature Deck", [
        instance("new-era", "OP17-037"),
        ...copies(4, "OP17-022", "shanks"),
      ]),
    ).resolves.toBe("keep");
  });

  it("keeps an Ace hand holding OP16-015 and nothing cheap", async () => {
    await expect(
      mulliganVerdict("(Red) Portgas.D.Ace - Official Feature Deck", [
        instance("luffy", "OP16-015"),
        ...copies(4, "OP17-005", "newgate"),
      ]),
    ).resolves.toBe("keep");
  });

  it("mulligans an Ace hand whose only cheap card finds nothing", async () => {
    await expect(
      mulliganVerdict("(Red) Portgas.D.Ace - Official Feature Deck", [
        instance("asl", "OP13-007"),
        ...copies(4, "OP17-005", "newgate"),
      ]),
    ).resolves.toBe("mulligan");
  });

  it("keeps an Ace hand with a searcher and an 8000 body", async () => {
    await expect(
      mulliganVerdict("(Red) Portgas.D.Ace - Official Feature Deck", [
        instance("garp", "OP13-016"),
        instance("thatch", "OP16-005"),
        ...copies(3, "OP17-005", "newgate"),
      ]),
    ).resolves.toBe("keep");
  });

  it("still tells the two OP13-004 decks apart", async () => {
    await expect(
      mulliganVerdict(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        [instance("saul", "OP17-089"), ...copies(4, "OP17-095", "zoro")],
      ),
    ).resolves.toBe("keep");
    await expect(
      mulliganVerdict("(Red/Black) Sabo - Starter Deck 35", [
        instance("koala", "ST35-004"),
        ...copies(4, "OP13-005", "inazuma"),
      ]),
    ).resolves.toBe("keep");
  });
});
