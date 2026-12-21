import { describe, expect, it } from "vitest";
import { loadDeck, requireSupportedDeck } from "@one-piece-sim/decks";
import { currentPower, getLegalActions } from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import {
  character,
  covers,
  hasPrintedText,
  instance,
  scenario,
} from "./support/index.js";

const DECK = "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1";
const OPPONENT = "(Red) Monkey.D.Luffy - Starter Deck 31";

const table = (seed: string) =>
  scenario().decks(DECK, OPPONENT).seed(seed).atTurn(11, { active: "p1" });

const defending = (seed: string) =>
  scenario().decks(DECK, OPPONENT).seed(seed).atTurn(12, { active: "p2" });

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

interface Playable {
  state: GameState;
  pass: () => void;
  legalActions: () => readonly { type: string; summary: string }[];
  play: (matcher: {
    type: "resolve-effect" | "resolve-trigger";
    optionId?: string;
    summary?: string;
  }) => unknown;
}

const passToCounter = (game: Playable) => {
  let guard = 0;
  while (game.state.phase === "block") {
    if (guard++ > 20) throw new Error("block step never closed");
    if (game.state.pendingEffect) {
      const options = effectOptions(game.state);
      const decline =
        options.find(
          (optionId) => optionId === "skip" || optionId === "done",
        ) ?? options.at(-1);
      if (!decline) throw new Error("pending effect offered nothing");
      game.play({ type: "resolve-effect", optionId: decline });
      continue;
    }
    game.pass();
  }
};

function settle(game: { state: GameState; play: Playable["play"] }) {
  let guard = 0;
  while (game.state.pendingEffect) {
    if (guard++ > 40) throw new Error("pending effect never settled");
    game.play({ type: "resolve-effect" });
  }
}

const declineDefence = (
  game: Playable,
  trigger: "decline" | "stop" = "decline",
) => {
  let guard = 0;
  while (game.state.phase === "block" || game.state.phase === "counter") {
    if (guard++ > 40) throw new Error("battle never settled");
    if (
      game.legalActions().some((action) => action.type === "resolve-trigger")
    ) {
      if (trigger === "stop") return;
      game.play({ type: "resolve-trigger", summary: "Add Life card to hand" });
      continue;
    }
    if (game.state.pendingEffect) {
      const options = effectOptions(game.state);
      const decline =
        options.find(
          (optionId) => optionId === "skip" || optionId === "done",
        ) ?? options.at(-1);
      if (!decline) throw new Error("pending effect offered nothing");
      game.play({ type: "resolve-effect", optionId: decline });
      continue;
    }
    game.pass();
  }
};

describe("Purple/Yellow Nico Robin deck list", () => {
  it("loads a 50-card Standard list behind OP09-062", () => {
    const manifest = requireSupportedDeck(DECK);
    expect(manifest.leader).toBe("OP09-062");
    expect(manifest.format).toBe("standard");
    expect(loadDeck(DECK)).toHaveLength(50);
  });
});

describe("OP09-062 Nico Robin (Leader)", () => {
  covers("OP09-062", "[When Attacking]", "[Banish]");

  it("trades a [Trigger] card out of hand for a rested DON!!", () => {
    const game = table("op09-062-ramp")
      .bareTable()
      .withDonDeck("p1", 2)
      .withHand("p1", [
        instance("trigger-card", "OP17-107"),
        instance("plain-card", "OP17-113"),
      ])
      .build();

    const donBefore =
      game.state.players.p1.activeDon.length +
      game.state.players.p1.restedDon.length;

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    game.play({ type: "resolve-effect", optionId: "apply" });
    expect(effectOptions(game.state)).toEqual(["trigger-card"]);
    game.play({ type: "resolve-effect", optionId: "trigger-card" });

    expect(game.state.players.p1.trash.map((card) => card.cardNumber)).toEqual([
      "OP17-107",
    ]);
    expect(
      game.state.players.p1.activeDon.length +
        game.state.players.p1.restedDon.length,
    ).toBe(donBefore + 1);
    expect(game.state.players.p1.restedDon.length).toBeGreaterThan(0);
  });

  it('names the card and the clause on the offer, not just "optional effect"', () => {
    const game = table("op09-062-offer-label")
      .bareTable()
      .withDonDeck("p1", 2)
      .withHand("p1", [instance("trigger-card", "OP17-107")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });

    const summaries = Object.fromEntries(
      getLegalActions(game.state, "p1")
        .filter((action) => action.type === "resolve-effect")
        .map((action) => [action.optionId, action.summary]),
    );
    expect(summaries.skip).toBe("Don't apply Nico Robin [OP09-062]'s effect");
    if (hasPrintedText()) {
      // Asserted as prefix because clauseTextOf truncates at the mid-sentence [Trigger] marker until clauseSummaries is regenerated.
      expect(summaries.apply).toMatch(/^Activate Nico Robin \[OP09-062\]: /);
    } else {
      expect(summaries.apply).toBe(
        "Activate Nico Robin [OP09-062] [When Attacking]",
      );
    }
  });

  it("is not offered when no card in hand prints a [Trigger]", () => {
    const game = table("op09-062-no-trigger")
      .bareTable()
      .withHand("p1", [instance("plain-card", "OP17-113")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });
    expect(game.state.pendingEffect).toBeNull();
  });

  it("[Banish]: damage it deals trashes the Life card without its Trigger", () => {
    const game = table("op09-062-banish")
      .bareTable()
      .withHand("p1", [])
      .withLife("p2", [instance("their-life", "OP17-107")])
      .build();

    const declared = game.action({
      type: "attack",
      targetInstanceId: "p2-leader",
    });
    expect(declared.summary).toContain("to their trash");
    expect(declared.summary).not.toContain("to their hand");
    game.submit(declared);
    declineDefence(game, "stop");

    expect(
      game.legalActions().some((action) => action.type === "resolve-trigger"),
    ).toBe(false);
    expect(game.state.players.p2.life).toHaveLength(0);
    expect(
      game.state.players.p2.trash.map((card) => card.instanceId),
    ).toContain("their-life");
    expect(
      game.state.players.p2.hand.map((card) => card.instanceId),
    ).not.toContain("their-life");
  });
});

describe("OP09-078 Gum-Gum Giant", () => {
  covers("OP09-078", "[Counter]");

  it("pays two DON!! and a card for +4000 in the battle and two cards back", () => {
    const game = defending("op09-078-counter")
      .bareTable()
      .withHand("p1", [
        instance("giant", "OP09-078"),
        instance("pitch", "OP17-113"),
      ])
      .withDeckTop("p1", [
        instance("draw-a", "OP17-113"),
        instance("draw-b", "OP17-113"),
      ])
      .withBoard("p2", [character("attacker", "ST32-004")])
      .build();

    const handBefore = game.state.players.p1.hand.length;
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    passToCounter(game);
    game.play({ summary: "[OP09-078]" });
    settle(game);

    expect(game.state.activeAttack?.counterPower).toBe(4_000);
    expect(game.state.players.p1.hand).toHaveLength(handBefore - 2 + 2);
    expect(
      game.state.players.p1.trash.map((card) => card.cardNumber),
    ).toContain("OP17-113");
  });
});

describe("OP09-106 Nico Olvia", () => {
  covers("OP09-106", "[On Play]", "[Trigger]");

  it("pushes the [Nico Robin] Leader to 8000 for the turn", () => {
    const game = table("op09-106-on-play")
      .bareTable()
      .withHand("p1", [instance("olvia", "OP09-106")])
      .build();

    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5_000);
    game.play({ type: "play-card", cardNumber: "OP09-106" });
    game.play({ type: "resolve-effect", optionId: "p1-leader" });
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(8_000);
  });
});

const triggerFrom = (seed: string, cardNumber: string) => {
  const game = defending(seed)
    .bareTable()
    .withLife("p1", [instance("life-card", cardNumber)])
    .withBoard("p2", [character("attacker", "ST32-004")])
    .build();
  game.play({
    type: "attack",
    attackerInstanceId: "attacker",
    targetInstanceId: "p1-leader",
  });
  declineDefence(game, "stop");
  return game;
};

describe("OP09-106 Nico Olvia's Trigger", () => {
  covers("OP09-106", "[Trigger]");

  it("draws three and trashes two behind the [Nico Robin] Leader", () => {
    const game = defending("op09-106-trigger")
      .bareTable()
      .withLife("p1", [instance("life-card", "OP09-106")])
      .withDeckTop("p1", [
        instance("draw-a", "OP17-113"),
        instance("draw-b", "OP17-113"),
        instance("draw-c", "OP17-113"),
      ])
      .withBoard("p2", [character("attacker", "ST32-004")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    declineDefence(game, "stop");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p1.hand).toHaveLength(1);
    expect(
      game.state.players.p1.trash.filter(
        (card) => card.cardNumber === "OP17-113",
      ),
    ).toHaveLength(2);
  });
});

describe("OP17-107 Charlotte Daifuku", () => {
  covers("OP17-107", "[Trigger]");

  it("plays itself off the Life card it was hit for", () => {
    const game = triggerFrom("op17-107-trigger", "OP17-107");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p1.board.map((card) => card.cardNumber)).toEqual([
      "OP17-107",
    ]);
  });
});

describe("OP17-102 Charlotte Oven", () => {
  covers("OP17-102", "[On K.O.]", "[Trigger]");

  it("plays itself off a Life card", () => {
    const game = triggerFrom("op17-102-trigger", "OP17-102");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);

    expect(game.state.players.p1.board.map((card) => card.cardNumber)).toEqual([
      "OP17-102",
    ]);
  });

  it("replaces itself out of the trash when it dies", () => {
    const game = defending("op17-102-on-ko")
      .bareTable()
      .withBoard("p1", [character("oven", "OP17-102", { rested: true })])
      .withTrash("p1", [
        instance("small", "OP17-107"),
        instance("another-oven", "OP17-102"),
        instance("big", "OP17-112"),
      ])
      .withBoard("p2", [character("attacker", "OP17-112")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "oven",
    });
    declineDefence(game, "stop");

    expect(effectOptions(game.state)).toEqual(["small", "done"]);
    game.play({ type: "resolve-effect", optionId: "small" });
    expect(game.state.players.p1.board.map((card) => card.cardNumber)).toEqual([
      "OP17-107",
    ]);
  });
});

describe("OP17-113 Streusen", () => {
  covers("OP17-113", "[On Play]");

  it("digs three deep for a {Big Mom Pirates} card", () => {
    const game = table("op17-113-on-play")
      .bareTable()
      .withHand("p1", [instance("streusen", "OP17-113")])
      .withDeckTop("p1", [
        instance("miss", "OP09-078"),
        instance("hit", "OP17-107"),
        instance("miss-2", "OP09-078"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-113" });
    expect(effectOptions(game.state)).toEqual(["hit", "done"]);
    game.play({ type: "resolve-effect", optionId: "hit" });
    settle(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "hit",
    ]);
    expect(game.state.players.p1.deck).toHaveLength(2);
  });
});

describe("OP17-106 Charlotte Smoothie", () => {
  covers("OP17-106", "[Your Turn]", "[On Play]", "[Trigger]");

  it("rests two DON!! to bank a Life card and strip a card from hand", () => {
    const game = table("op17-106-on-play")
      .bareTable()
      .withHand("p1", [instance("smoothie", "OP17-106")])
      .withHand("p2", [instance("theirs", "ST32-004")])
      .withDeckTop("p1", [instance("banked", "OP17-107")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-106" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    settle(game);

    expect(game.state.players.p1.life.map((card) => card.instanceId)).toEqual([
      "banked",
    ]);
    expect(game.state.players.p1.deck).toHaveLength(0);
    expect(game.state.players.p2.hand).toHaveLength(0);
    expect(game.state.players.p2.trash.map((card) => card.instanceId)).toEqual([
      "theirs",
    ]);
    expect(game.state.players.p1.restedDon).toHaveLength(7);
    expect(game.state.players.p1.activeDon).toHaveLength(3);
  });

  it("plays itself off a Life card", () => {
    const game = triggerFrom("op17-106-trigger", "OP17-106");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);
    expect(game.state.players.p1.board.map((card) => card.cardNumber)).toEqual([
      "OP17-106",
    ]);
  });
});

describe("OP17-109 Charlotte Pudding", () => {
  covers("OP17-109", "[On Play]", "[Trigger]");

  it("trades a [Trigger] card for three cards, and is not offered without one", () => {
    const game = table("op17-109-on-play")
      .bareTable()
      .withHand("p1", [
        instance("pudding", "OP17-109"),
        instance("fuel", "OP17-107"),
      ])
      .withDeckTop("p1", [
        instance("draw-a", "OP17-113"),
        instance("draw-b", "OP17-113"),
        instance("draw-c", "OP17-113"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-109" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    expect(effectOptions(game.state)).toEqual(["fuel"]);
    game.play({ type: "resolve-effect", optionId: "fuel" });
    settle(game);

    expect(game.state.players.p1.hand).toHaveLength(3);

    const bare = table("op17-109-no-fuel")
      .bareTable()
      .withHand("p1", [instance("pudding", "OP17-109")])
      // Deck must be non-empty because bareTable() starts empty and would hide an unintended draw.
      .withDeckTop("p1", [
        instance("d-a", "OP17-113"),
        instance("d-b", "OP17-113"),
        instance("d-c", "OP17-113"),
      ])
      .build();
    bare.play({ type: "play-card", cardNumber: "OP17-109" });
    bare.play({ type: "resolve-effect", optionId: "apply" });
    settle(bare);
    expect(bare.state.players.p1.hand).toHaveLength(0);
  });

  it("searches five deep off a Life card", () => {
    const game = defending("op17-109-trigger")
      .bareTable()
      .withLife("p1", [instance("life-card", "OP17-109")])
      .withDeckTop("p1", [
        instance("miss", "OP09-078"),
        instance("hit", "OP17-110"),
      ])
      .withBoard("p2", [character("attacker", "ST32-004")])
      .build();

    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    declineDefence(game, "stop");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    expect(effectOptions(game.state)).toEqual(["hit", "done"]);
    game.play({ type: "resolve-effect", optionId: "hit" });
    settle(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "hit",
    ]);
  });
});

describe("OP17-110 Charlotte Perospero", () => {
  covers("OP17-110", "[Your Turn]", "[On Play]", "[Trigger]");

  it("deploys a second {Big Mom Pirates} body and attacks the same turn", () => {
    const game = table("op17-110-on-play")
      .bareTable()
      .withHand("p1", [
        instance("perospero", "OP17-110"),
        instance("free", "OP17-106"),
        instance("too-big", "OP17-112"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-110" });
    expect(effectOptions(game.state)).toEqual(["free", "done"]);
    game.play({ type: "resolve-effect", optionId: "free" });
    settle(game);

    expect(
      game.state.players.p1.board.map((card) => card.cardNumber).sort(),
    ).toEqual(["OP17-106", "OP17-110"]);
    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "attack" &&
            "attackerInstanceId" in action &&
            game.state.players.p1.board.some(
              (card) =>
                card.cardNumber === "OP17-110" &&
                card.instanceId === action.attackerInstanceId,
            ),
        ),
    ).toBe(true);
  });

  it("survives being the body given up for the Character it played", () => {
    const game = table("op17-110-self-replacement")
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
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-110" });
    game.play({ type: "resolve-effect", optionId: "oven" });
    expect(effectOptions(game.state)).toContain("perospero");
    game.play({ type: "resolve-effect", optionId: "perospero" });
    settle(game);

    expect(
      game.state.players.p1.board.map((card) => card.cardNumber).sort(),
    ).toEqual(["OP17-102", "OP17-107", "OP17-107", "OP17-109", "OP17-112"]);
    expect(
      game.state.players.p1.trash.map((card) => card.cardNumber),
    ).toContain("OP17-110");
  });

  it("plays itself off a Life card", () => {
    const game = triggerFrom("op17-110-trigger", "OP17-110");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);
    expect(game.state.players.p1.board.map((card) => card.cardNumber)).toEqual([
      "OP17-110",
    ]);
  });
});

describe("OP17-112 Charlotte Linlin", () => {
  covers("OP17-112", "[Your Turn]", "[On Play]");

  it("makes every 4000-power [Trigger] body an 8000 on its controller's turn", () => {
    const mine = table("op17-112-aura")
      .bareTable()
      .withBoard("p1", [
        character("linlin", "OP17-112"),
        character("daifuku", "OP17-107"),
        character("streusen", "OP17-113"),
      ])
      .build();
    expect(currentPower(mine.state, "p1", "daifuku")).toBe(8_000);
    expect(currentPower(mine.state, "p1", "streusen")).toBe(2_000);

    const theirs = defending("op17-112-aura-off")
      .bareTable()
      .withBoard("p1", [
        character("linlin", "OP17-112"),
        character("daifuku", "OP17-107"),
      ])
      .build();
    expect(currentPower(theirs.state, "p1", "daifuku")).toBe(4_000);
  });

  it("draws, then either banks a Life card or takes one off the opponent", () => {
    const game = table("op17-112-on-play")
      .bareTable()
      .withHand("p1", [instance("linlin", "OP17-112")])
      .withDeckTop("p1", [
        instance("draw", "OP17-113"),
        instance("banked", "OP17-107"),
      ])
      .withLife("p2", [instance("their-life", "OP17-107")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-112" });
    expect(effectOptions(game.state).sort()).toEqual(["life", "steal"]);
    game.play({ type: "resolve-effect", optionId: "steal" });
    settle(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "draw",
    ]);
    expect(game.state.players.p2.hand.map((card) => card.instanceId)).toEqual([
      "their-life",
    ]);
  });
});

describe("OP17-114 Sweet 3 Generals", () => {
  covers("OP17-114", "[Your Turn]", "[On Play]", "[Trigger]");

  it("rests two DON!! for a card, a Life card and two debuffs", () => {
    const game = table("op17-114-on-play")
      .bareTable()
      .withHand("p1", [instance("generals", "OP17-114")])
      .withDeckTop("p1", [
        instance("draw", "OP17-113"),
        instance("banked", "OP17-107"),
      ])
      .withBoard("p2", [
        character("first", "ST32-004"),
        character("second", "ST32-004"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP17-114" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "banked" });
    game.play({ type: "resolve-effect", optionId: "first" });
    game.play({ type: "resolve-effect", optionId: "second" });
    settle(game);

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual([
      "draw",
    ]);
    expect(game.state.players.p1.life.map((card) => card.instanceId)).toEqual([
      "banked",
    ]);
    expect(currentPower(game.state, "p2", "first")).toBe(2_000);
    expect(currentPower(game.state, "p2", "second")).toBe(2_000);
  });

  it("plays itself off a Life card", () => {
    const game = triggerFrom("op17-114-trigger", "OP17-114");
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    settle(game);
    expect(game.state.players.p1.board.map((card) => card.cardNumber)).toEqual([
      "OP17-114",
    ]);
  });
});
