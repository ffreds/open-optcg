import { describe, expect, it } from "vitest";
import { currentPower, hasKeyword, observe } from "@one-piece-sim/engine-core";
import { deckManifests, deckShelf, loadDeck } from "@one-piece-sim/decks";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import {
  character,
  copies,
  covers,
  instance,
  scenario,
} from "./support/index.js";

const LIST = "(Purple) Enel - 2nd Place ChinoizeCup 2026-08-25";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

const board = (active: "p1" | "p2") =>
  scenario()
    .decks(LIST, OPPONENT)
    .seed("op16-enel-eu-final")
    .bareTable()
    .atTurn(6, { active })
    .withBoard("p1", [
      character("holly", "OP15-071"),
      character("ohm", "OP15-061"),
      character("shura", "OP15-067"),
    ])
    .build();

describe("the Community Enel list", () => {
  it("is a legal 50 shelved under Tournaments", () => {
    expect(loadDeck(LIST)).toHaveLength(50);
    expect(deckManifests[LIST]?.leader).toBe("OP15-058");
    expect(deckShelf(LIST)).toBe("tournament");
  });
});

describe("OP15-071 Holly", () => {
  covers("OP15-071", "static", "[Opponent's Turn]");

  it("grants [Double Attack] to every [Ohm] and to itself, and to nothing else", () => {
    const game = board("p1");
    expect(hasKeyword(game.state, "p1", "holly", "Double Attack")).toBe(true);
    expect(hasKeyword(game.state, "p1", "ohm", "Double Attack")).toBe(true);
    expect(hasKeyword(game.state, "p1", "shura", "Double Attack")).toBe(false);
  });

  it("makes its own and every [Ohm]'s base power 6000 on the opponent's turn only", () => {
    const own = board("p1");
    expect(currentPower(own.state, "p1", "holly")).toBe(4000);
    expect(currentPower(own.state, "p1", "ohm")).toBe(2000);

    const theirs = board("p2");
    expect(currentPower(theirs.state, "p1", "holly")).toBe(6000);
    expect(currentPower(theirs.state, "p1", "ohm")).toBe(6000);
    expect(currentPower(theirs.state, "p1", "shura")).toBe(2000);
  });
});

const ENEL_LEADER = "OP15-058";
const agent = () => new RegistryRulesAgent(ENEL_LEADER);
const OHM = "OP15-061";
const SHURA = "OP15-067";
const HOLLY = "OP15-071";
const LAW = "ST10-010";

describe("the Leader's gift once Holly is on the board", () => {
  it("gives the rested DON!! to the Ohm rather than the Shura listed before it", async () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op16-enel-eu-final-gift")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withLife("p1", copies(4, OHM, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [
        character("holly", HOLLY, { playedTurn: 7 }),
        character("shura", SHURA),
        character("ohm", OHM),
      ])
      .withBoard("p2", [])
      .withHand("p1", [])
      .withDonDeck("p1", 4)
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: ENEL_LEADER,
      targetInstanceId: "ohm",
    });
  });
});

describe("the Counter phase for this list's Blockers", () => {
  it("spends a card to keep Law alive", async () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op16-enel-eu-final-counter")
      .bareTable()
      .atTurn(8, { active: "p2" })
      .withLife("p1", copies(4, OHM, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [character("law", LAW)])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .withHand("p1", [instance("c1", OHM), instance("c2", OHM)])
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "law",
          attackPower: 6_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "counter" });
  });

  it("pitches a vassal rather than Holly when either would stop the hit", async () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op16-enel-eu-final-holly-counter")
      .bareTable()
      .atTurn(8, { active: "p2" })
      .withLife("p1", copies(4, OHM, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [character("law", LAW)])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .withHand("p1", [instance("holly", HOLLY), instance("c1", OHM)])
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "law",
          attackPower: 6_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "counter", cardInstanceId: "c1" });
  });
});

describe("the turn's active DON!! once Holly is on the board", () => {
  it("goes to the Ohm it lifts into the opposing Leader rather than onto the Leader", async () => {
    const game = scenario()
      .decks(LIST, OPPONENT)
      .seed("op16-enel-eu-final-attach")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withDon("p1", { active: 3 })
      .withDonDeck("p1", 0)
      .withLife("p1", copies(4, OHM, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [character("holly", HOLLY), character("ohm", OHM)])
      .withBoard("p2", [])
      .withHand("p1", [])
      .build();

    const pilot = agent();
    for (let step = 0; step < 4; step += 1) {
      const action = await pilot.chooseAction(observe(game.state, "p1"));
      if (action.type === "attach-don") {
        expect(action.targetInstanceId).not.toBe("p1-leader");
        return;
      }
      game.submit(action);
    }
    throw new Error("no attachment was chosen");
  });
});
