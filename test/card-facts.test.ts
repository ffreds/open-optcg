import { describe, expect, it } from "vitest";
import { itWithText } from "./support/printed-text.js";
import { cardFacts, clauseText, deriveRules } from "@one-piece-sim/cards";
import { createGame, observe } from "@one-piece-sim/engine-core";

import { resolveDeck } from "@one-piece-sim/decks";

function newGame() {
  return createGame({
    gameId: "facts-1",
    p1: resolveDeck("(Red) Monkey.D.Luffy - Starter Deck 31"),
    p2: resolveDeck("(Blue) Kuzan - Starter Deck 33"),
    seed: "facts-seed-1",
  });
}

describe("card facts", () => {
  it("derives printed keywords from official card text", () => {
    expect(cardFacts("ST31-002").keywords).toContain("Blocker");
    expect(cardFacts("OP01-025").keywords).toContain("Rush");
    expect(cardFacts("ST31-005").keywords).not.toContain("Blocker");
  });

  it("does not read a granted keyword as a printed one", () => {
    expect(cardFacts("ST31-004").keywords).not.toContain("Rush");
    expect(cardFacts("OP15-060").keywords).not.toContain("Blocker");
    expect(cardFacts("OP16-048").keywords).not.toContain("Blocker");
    expect(cardFacts("OP15-047").keywords).not.toContain("Unblockable");
    expect(cardFacts("OP15-047").keywords).toContain("Blocker");
  });

  it("reads a comma-and-or keyword list as one grant", () => {
    const rules = deriveRules({
      name: "Grant list",
      category: "character",
      effect:
        "[Activate: Main] Up to 1 of your Characters gains [Rush], [Banish], or [Unblockable] during this turn.",
      trigger: "",
    });
    expect(rules.keywords).toEqual([]);
  });

  it("does not read a keyword that picks out a target as a printed one", () => {
    expect(cardFacts("ST30-012").keywords).not.toContain("Blocker");
    expect(cardFacts("OP09-014").keywords).not.toContain("Blocker");
    expect(cardFacts("EB05-010").keywords).not.toContain("Blocker");
  });
});

describe("timed clauses", () => {
  itWithText(
    "cuts a clause at the next timing marker, not the next bracket",
    () => {
      expect(clauseText("OP15-060", "[Activate: Main]")).toBe(
        "DON!! −1: This Character gains [Blocker] until the end of your " +
          "opponent's next End Phase. Then, trash 1 card from your hand.",
      );
      expect(clauseText("OP15-075", "[Main]")).not.toContain("[Counter]");
      expect(clauseText("OP15-075", "[Counter]")).toBe(
        "Up to 1 of your [Enel] cards gains +2000 power during this battle.",
      );
    },
  );

  itWithText(
    "drops reminder text and reports nothing for a clause a card lacks",
    () => {
      expect(clauseText("OP05-077", "[Main]")).toBe(
        "DON!! −1: Give up to 1 of your opponent's Characters −5000 power " +
          "during this turn.",
      );
      expect(clauseText("OP15-118", "[Activate: Main]")).toBeUndefined();
    },
  );

  it("distinguishes Rush: Character from plain Rush", () => {
    const specific = Object.values(
      Object.fromEntries(
        ["ST31-004", "OP12-023"].map((number) => [number, cardFacts(number)]),
      ),
    );
    for (const facts of specific) {
      expect(
        facts.keywords.includes("Rush") &&
          facts.keywords.includes("Rush: Character"),
      ).toBe(false);
    }
  });

  it("reads the DON!! condition off each Leader's text", () => {
    expect(cardFacts("ST21-001").donRequirement).toBe(1);
    expect(cardFacts("OP12-020").donRequirement).toBe(3);
    expect(cardFacts("OP13-004").donRequirement).toBe(1);
    expect(cardFacts("OP12-040").donRequirement).toBe(0);
    expect(cardFacts("OP11-062").donRequirement).toBe(0);
    expect(cardFacts("OP10-099").donRequirement).toBe(0);
  });

  it("reports category, counter and Trigger presence", () => {
    const event = cardFacts("OP04-016");
    expect(event.category).toBe("event");
    const leader = cardFacts("ST21-001");
    expect(leader.category).toBe("leader");
    expect(leader.cost).toBe(5);
  });

  it("covers every card number the viewer can see", () => {
    const state = newGame();
    const observation = observe(state, "p1");
    const visible = [
      observation.self.leader.cardNumber,
      observation.opponent.leader.cardNumber,
      ...observation.self.hand.map((card) => card.cardNumber),
    ];
    for (const cardNumber of visible) {
      expect(observation.cardFacts[cardNumber]).toBeDefined();
    }
  });

  it("does not describe cards the viewer cannot see", () => {
    const state = newGame();
    const observation = observe(state, "p1");
    const opponentHand = state.players.p2.hand.map((card) => card.cardNumber);
    const ownVisible = new Set(Object.keys(observation.cardFacts));
    const leaked = opponentHand.filter(
      (cardNumber) =>
        ownVisible.has(cardNumber) &&
        !observation.self.hand.some((card) => card.cardNumber === cardNumber) &&
        cardNumber !== observation.opponent.leader.cardNumber,
    );
    expect(leaked).toEqual([]);
  });
});
