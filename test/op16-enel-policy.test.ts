import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import { character, copies, instance, scenario } from "./support/index.js";

const ENEL_LEADER = "OP15-058";
const ENEL_DECK = "(Purple) Enel - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

const FINISHER = "OP15-118";
const VARIE = "OP15-074";
const VASSAL = "OP15-061";
const BLOCKER = "OP09-072";

const agent = () => new RegistryRulesAgent(ENEL_LEADER);

function enelUnderAttack(options: {
  hand?: ReturnType<typeof instance>[];
  selfBoard?: ReturnType<typeof character>[];
  opponentBoard?: ReturnType<typeof character>[];
  life?: number;
}) {
  return scenario()
    .decks(ENEL_DECK, OPPONENT)
    .seed("op16-enel-policy")
    .bareTable()
    .atTurn(8, { active: "p2" })
    .withLife("p1", copies(options.life ?? 4, VASSAL, "p1-life"))
    .withLife("p2", copies(4, "ST34-002", "p2-life"))
    .withBoard("p1", options.selfBoard ?? [])
    .withBoard("p2", options.opponentBoard ?? [])
    .withHand("p1", options.hand ?? []);
}

describe("the Leader's rested-DON!! gift", () => {
  it("gives the four DON!! to a body that can still swing, not a fresh one", async () => {
    // Fresh body (playedTurn: 7) must be listed first on board so first-offered differs from the rule's answer.
    const game = scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-gift")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withLife("p1", copies(4, VASSAL, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [
        character("fresh", FINISHER, { playedTurn: 7 }),
        character("veteran", VASSAL),
      ])
      .withBoard("p2", [])
      .withHand("p1", [])
      .withDonDeck("p1", 4)
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: ENEL_LEADER,
      targetInstanceId: "veteran",
    });
  });

  it("gives them to the body they lift over the opposing Leader, not to the finisher", async () => {
    // Finisher must be listed first on board so first-offered differs from the rule's answer.
    const game = scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-gift-unlocks")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withLife("p1", copies(4, VASSAL, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [
        character("finisher", FINISHER),
        character("vassal", VASSAL),
      ])
      .withBoard("p2", [])
      .withHand("p1", [])
      .withDonDeck("p1", 4)
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: ENEL_LEADER,
      targetInstanceId: "vassal",
    });
  });

  it("still ranks the bodies that can swing when one on the board cannot", async () => {
    const game = scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-gift-tiers")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withLife("p1", copies(4, VASSAL, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [
        character("finisher", FINISHER),
        character("fresh", VASSAL, { playedTurn: 7 }),
        character("vassal", VASSAL),
      ])
      .withBoard("p2", [])
      .withHand("p1", [])
      .withDonDeck("p1", 4)
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: ENEL_LEADER,
      targetInstanceId: "vassal",
    });
  });
});

describe("the Counter phase", () => {
  it("spends Counter to keep the removal-proof finisher alive", async () => {
    const game = enelUnderAttack({
      hand: [instance("c1", VASSAL), instance("c2", VASSAL)],
      selfBoard: [character("threatened", FINISHER)],
      opponentBoard: [character("attacker", "ST34-002")],
    })
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "threatened",
          attackPower: 11_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "counter" });
  });

  it("reaches for the free [Counter] Event before a two-card line", async () => {
    const game = enelUnderAttack({
      life: 1,
      hand: [
        instance("event", VARIE),
        instance("c1", VASSAL),
        instance("c2", VASSAL),
      ],
      opponentBoard: [character("attacker", "ST34-002")],
    })
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "p1-leader",
          attackPower: 6_500,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-counter-event",
      eventInstanceId: "event",
    });
  });

  it("opens a line that needs a second [Counter] Event to close", async () => {
    const game = enelUnderAttack({
      life: 0,
      hand: [
        instance("event-1", VARIE),
        instance("event-2", VARIE),
        instance("c1", VASSAL),
        instance("c2", VASSAL),
      ],
      opponentBoard: [character("attacker", "ST34-002")],
    })
      .withActiveAttack(
        {
          attackerPlayerId: "p2",
          defenderPlayerId: "p1",
          attackerInstanceId: "attacker",
          targetInstanceId: "p1-leader",
          attackPower: 10_000,
          counterPower: 0,
        },
        "counter",
      )
      .build();

    const enel = agent();
    const action = await enel.chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "activate-counter-event" });
    expect(enel.lastDecision?.reasons.join(" ")).toMatch(/Counter Event/);
  });
});

describe("the block window", () => {
  it("blocks with a Blocker that outpowers the attack to save the finisher", async () => {
    const game = enelUnderAttack({
      selfBoard: [
        character("threatened", FINISHER),
        character("blocker", BLOCKER),
      ],
      opponentBoard: [character("attacker", "ST34-002")],
    })
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "attacker",
        targetInstanceId: "threatened",
        attackPower: 4_000,
        counterPower: 0,
      })
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "block",
      blockerInstanceId: "blocker",
    });
  });

  it("leaves a replaceable vassal to die rather than resting the Blocker", async () => {
    const game = enelUnderAttack({
      selfBoard: [
        character("threatened", VASSAL),
        character("blocker", BLOCKER),
      ],
      opponentBoard: [character("attacker", "ST34-002")],
    })
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "attacker",
        targetInstanceId: "threatened",
        attackPower: 4_000,
        counterPower: 0,
      })
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action.type).not.toBe("block");
  });
});

describe("the mulligan", () => {
  it("keeps a hand with a 1-cost Character for the Leader to feed", async () => {
    const game = scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-mulligan-keep")
      .bareTable()
      .atTurn(1, { active: "p1" })
      .withHand("p1", [instance("vassal", VASSAL), instance("event", VARIE)])
      .withState((state) => {
        state.phase = "mulligan";
      })
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "mulligan-decision",
      decision: "keep",
    });
  });

  it("mulligans a hand of nothing but Events", async () => {
    const game = scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-mulligan-ship")
      .bareTable()
      .atTurn(1, { active: "p1" })
      .withHand("p1", [
        instance("e1", VARIE),
        instance("e2", "OP15-075"),
        instance("e3", "OP15-078"),
      ])
      .withState((state) => {
        state.phase = "mulligan";
      })
      .build();

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "mulligan-decision",
      decision: "mulligan",
    });
  });
});

describe("the thunder Events", () => {
  const EL_THOR = "OP15-075";

  function enelWithAnEvent(opposing: ReturnType<typeof character>) {
    return (
      scenario()
        .decks(ENEL_DECK, OPPONENT)
        .seed("op16-enel-events")
        .bareTable()
        .atTurn(5, { active: "p1" })
        .withDon("p1", { active: 3 })
        .withDonDeck("p1", 3)
        .withLife("p1", copies(4, VASSAL, "p1-life"))
        .withLife("p2", copies(4, "ST34-002", "p2-life"))
        // Three spare Counter Events in hand satisfy the reserve rule so these tests isolate the board gate.
        .withHand("p1", [
          instance("thor", EL_THOR),
          instance("spare-1", VARIE),
          instance("spare-2", VARIE),
          instance("spare-3", VARIE),
        ])
        .withBoard("p2", [opposing])
        .build()
    );
  }

  it("holds an Event against a body the board can already beat", async () => {
    const game = enelWithAnEvent(
      character("garp", "OP13-016", { playedTurn: 4 }),
    );
    const offered = game
      .legalActions("p1")
      .some(
        (action) =>
          action.type === "activate-main" &&
          action.sourceCardNumber === EL_THOR,
      );
    expect(offered).toBe(true);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(
      action.type === "activate-main" ? action.sourceCardNumber : undefined,
    ).not.toBe(EL_THOR);
  });

  it("spends it on a Blocker in the way", async () => {
    const game = enelWithAnEvent(
      character("franky", BLOCKER, { playedTurn: 4 }),
    );

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: EL_THOR,
    });
  });
});

describe("the Leader's gift against the Events' DON!! −1", () => {
  // Opposing Blocker opens the board gate and 4 Counter Events clear the reserve rule so only DON!! posture blocks the Event.
  const armedVassal = (options: { rested?: boolean; spareDon?: number }) =>
    scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-gift-guard")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withLife("p1", copies(4, VASSAL, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [
        character("veteran", VASSAL, { rested: options.rested ?? false }),
      ])
      .withBoard("p2", [character("wall", BLOCKER)])
      .withHand("p1", [
        instance("varie", VARIE),
        instance("spare-1", VARIE),
        instance("spare-2", VARIE),
        instance("spare-3", VARIE),
      ])
      .withGivenDon("p1", "veteran", 6 - (options.spareDon ?? 0))
      .build();

  it("attacks with the armed body before it lets an Event eat its DON!!", async () => {
    const game = armedVassal({});
    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({ type: "attack" });
  });

  it("keeps the Event rather than pay it off a rested body's DON!!", async () => {
    const game = armedVassal({ rested: true });
    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(
      action.type === "activate-main" ? action.sourceCardNumber : undefined,
    ).not.toBe(VARIE);
  });

  it("casts the Event when the cost area can pay for it", async () => {
    const game = armedVassal({ spareDon: 1 });
    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: VARIE,
    });
  });
});

describe("the Counter reserve", () => {
  const EL_THOR = "OP15-075";
  const LIGHTNING_DRAGON = "OP15-077";

  const withCounterEvents = (hand: ReturnType<typeof instance>[]) =>
    scenario()
      .decks(ENEL_DECK, OPPONENT)
      .seed("op16-enel-counter-reserve")
      .bareTable()
      .atTurn(7, { active: "p1" })
      .withDon("p1", { active: 3 })
      .withDonDeck("p1", 3)
      .withLife("p1", copies(4, VASSAL, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p2", [character("wall", BLOCKER)])
      .withHand("p1", hand)
      .build();

  it("holds the last three Counter Events out of the Main phase", async () => {
    const game = withCounterEvents([
      instance("thor", EL_THOR),
      instance("varie-1", VARIE),
      instance("varie-2", VARIE),
    ]);
    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(
      action.type === "activate-main" ? action.sourceCardNumber : undefined,
    ).not.toBe(EL_THOR);
  });

  it("casts a Counter Event while four are in hand", async () => {
    const game = withCounterEvents([
      instance("thor", EL_THOR),
      instance("varie-1", VARIE),
      instance("varie-2", VARIE),
      instance("varie-3", VARIE),
    ]);
    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: EL_THOR,
    });
  });

  it("does not count an Event with no [Counter] half toward the reserve", async () => {
    const game = withCounterEvents([
      instance("dragon", LIGHTNING_DRAGON),
      instance("varie", VARIE),
    ]);
    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "activate-main",
      sourceCardNumber: LIGHTNING_DRAGON,
    });
  });
});
