import { describe, expect, it } from "vitest";
import {
  currentPower,
  getLegalActions,
  reorderAction,
} from "@one-piece-sim/engine-core";
import type { GameState } from "@one-piece-sim/engine-core";
import {
  character,
  copies,
  covers,
  instance,
  scenario,
} from "./support/index.js";

const DECK = "(Green) Roronoa Zoro - OP17 Post-Ban List";

const declineDefence = (game: {
  state: { phase: string };
  pass: () => unknown;
}) => {
  while (game.state.phase === "block" || game.state.phase === "counter") {
    game.pass();
  }
};

const table = (seed: string) =>
  scenario()
    .decks(DECK, "(Red) Monkey.D.Luffy - Starter Deck 31")
    .withLeader("p1", "OP14-020")
    .seed(seed)
    .atTurn(11, { active: "p1" })
    .bareTable();

const defending = (seed: string) =>
  scenario()
    .decks(DECK, "(Red) Monkey.D.Luffy - Starter Deck 31")
    .withLeader("p1", "OP14-020")
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .bareTable();

const ATTACK = {
  attackerPlayerId: "p2",
  defenderPlayerId: "p1",
  attackerInstanceId: "attacker",
  targetInstanceId: "p1-leader",
  attackPower: 6000,
  counterPower: 0,
} as const;

function effectOptions(state: GameState): string[] {
  return getLegalActions(state, state.activePlayer)
    .filter((action) => action.type === "resolve-effect")
    .map((action) => action.optionId);
}

describe("OP07-022 Otama", () => {
  covers("OP07-022", "[On Play]");

  it("reveals a green {Land of Wano} card that is not another Otama", () => {
    const game = table("op07-022-search")
      .withHand("p1", [instance("otama", "OP07-022")])
      .withDeckTop("p1", [
        instance("kinemon", "ST32-001"),
        instance("otama-2", "OP07-022"),
        instance("kawamatsu", "OP12-023"),
        instance("perona", "OP14-033"),
        instance("brook", "ST31-003"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP07-022" });

    expect(effectOptions(game.state)).toEqual(["kinemon", "kawamatsu", "done"]);
    game.play({ type: "resolve-effect", optionId: "kawamatsu" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "kawamatsu",
    );
    expect(
      game.state.players.p1.deck.slice(-4).map((c) => c.instanceId),
    ).toEqual(["kinemon", "otama-2", "perona", "brook"]);
  });
});

describe("OP12-034 Perona", () => {
  covers("OP12-034", "[On Play]");

  const withFiveOnTop = (seed: string) =>
    table(seed)
      .withHand("p1", [instance("perona", "OP12-034")])
      .withDeckTop("p1", [
        instance("mihawk", "ST32-003"),
        instance("brook", "ST31-003"),
        instance("samurai", "OP01-055"),
        instance("perona-5", "OP14-033"),
        instance("jinbe", "ST31-002"),
      ]);

  it("digs five for a <Slash> card or a green Event behind a <Slash> Leader", () => {
    const game = withFiveOnTop("op12-034-search").build();

    game.play({ type: "play-card", cardNumber: "OP12-034" });

    expect(effectOptions(game.state)).toEqual([
      "mihawk",
      "brook",
      "samurai",
      "done",
    ]);
    game.play({ type: "resolve-effect", optionId: "samurai" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "samurai",
    );
  });

  it("does nothing at all behind a Leader without the <Slash> attribute", () => {
    const game = withFiveOnTop("op12-034-gate")
      .withLeader("p1", "OP14-040")
      .build();

    game.play({ type: "play-card", cardNumber: "OP12-034" });

    expect(game.state.pendingEffect).toBeNull();
    expect(effectOptions(game.state)).toEqual([]);
    expect(game.state.players.p1.deck[0]?.instanceId).toBe("mihawk");
  });
});

describe("ST24-004 Law & Bepo", () => {
  covers("ST24-004", "[On Play]");

  it("rests a Character through the opponent's Refresh Phase and buys the Leader +2000", () => {
    const game = table("st24-004-lock")
      .withHand("p1", [instance("lawbepo", "ST24-004")])
      .withBoard("p2", [
        character("awake", "ST31-002"),
        character("napping", "ST31-003", { rested: true }),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "ST24-004" });

    // Bandai FAQ ST24-004#1: an already-rested body is also offered.
    expect(effectOptions(game.state)).toEqual(["awake", "napping", "done"]);
    game.play({ type: "resolve-effect", optionId: "awake" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    const rested = game.state.players.p2.board.filter((card) => card.rested);
    expect(rested.map((card) => card.instanceId).sort()).toEqual([
      "awake",
      "napping",
    ]);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(7000);

    game.pass();
    const afterRefresh = new Map(
      game.state.players.p2.board.map((card) => [card.instanceId, card.rested]),
    );
    expect(afterRefresh.get("awake")).toBe(true);
    expect(afterRefresh.get("napping")).toBe(false);
  });

  it("leaves the Leader alone when the rest is the only rested Character", () => {
    const game = table("st24-004-one")
      .withHand("p1", [instance("lawbepo", "ST24-004")])
      .withBoard("p2", [character("awake", "ST31-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "ST24-004" });
    game.play({ type: "resolve-effect", optionId: "awake" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p2.board[0]?.rested).toBe(true);
    expect(currentPower(game.state, "p1", "p1-leader")).toBe(5000);
  });
});

describe("OP01-055 You Can Be My Samurai!!", () => {
  covers("OP01-055", "[Main]");

  it("rests two of its own Characters to draw two", () => {
    const game = table("op01-055-draw")
      .withHand("p1", [instance("samurai", "OP01-055")])
      .withBoard("p1", [
        character("kawamatsu", "OP12-023"),
        character("kawamatsu-2", "OP12-023"),
      ])
      .withDeckTop("p1", copies(2, "ST32-005", "draw"))
      .build();

    game.play({ summary: "You Can Be My Samurai" });
    game.play({ type: "resolve-effect", optionId: "apply" });
    game.play({ type: "resolve-effect", optionId: "kawamatsu" });
    game.play({ type: "resolve-effect", optionId: "kawamatsu-2" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p1.board.every((card) => card.rested)).toBe(true);
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toEqual(
      expect.arrayContaining(["draw-1", "draw-2"]),
    );
  });

  it("cannot pay its cost with one Character on the board", () => {
    const game = table("op01-055-unpayable")
      .withHand("p1", [instance("samurai", "OP01-055")])
      .withBoard("p1", [character("kawamatsu", "OP12-023")])
      .withDeckTop("p1", copies(2, "ST32-005", "draw"))
      .build();

    game.play({ summary: "You Can Be My Samurai" });

    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });
    expect(game.state.players.p1.board[0]?.rested).toBe(false);
    expect(
      game.state.players.p1.hand.map((card) => card.instanceId),
    ).not.toContain("draw-1");
  });

  // Regression (open-optcg-trace(18).jsonl, turn 2): tests inert flag read by rules veto and scorer.
  const offerOf = (game: ReturnType<ReturnType<typeof table>["build"]>) =>
    getLegalActions(game.state, "p1").find(
      (action) =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "OP01-055",
    );

  it("is offered as selecting nothing when the board cannot pay", () => {
    const game = table("op01-055-inert")
      .withHand("p1", [instance("samurai", "OP01-055")])
      .withBoard("p1", [character("kawamatsu", "OP12-023")])
      .build();
    expect(offerOf(game)).toMatchObject({ selectsNothing: true });
  });

  it("is offered without the flag once two Characters can pay", () => {
    const game = table("op01-055-payable")
      .withHand("p1", [instance("samurai", "OP01-055")])
      .withBoard("p1", [
        character("kawamatsu", "OP12-023"),
        character("kawamatsu-2", "OP12-023"),
      ])
      .build();
    const offer = offerOf(game);
    expect(offer).toBeDefined();
    expect(offer).not.toHaveProperty("selectsNothing");
  });
});

describe("OP06-038 The Billion-fold World Trichiliocosm", () => {
  covers("OP06-038", "[Counter]", "[Trigger]");

  const underAttack = (seed: string, restedDon: number) =>
    defending(seed)
      .withHand("p1", [instance("event", "OP06-038")])
      .withDon("p1", { rested: restedDon })
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withActiveAttack(ATTACK, "counter")
      .build();

  it("adds +2000, and +4000 once eight of its cards are rested", () => {
    const game = underAttack("op06-038-eight", 7);

    game.play({ type: "activate-counter-event", eventInstanceId: "event" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.activeAttack?.counterPower).toBe(4000);
  });

  it("adds only +2000 one card short of the threshold", () => {
    const game = underAttack("op06-038-seven", 6);

    game.play({ type: "activate-counter-event", eventInstanceId: "event" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.activeAttack?.counterPower).toBe(2000);
  });

  it("K.O.s a rested cost-3-or-less Character off a Life card", () => {
    const game = table("op06-038-trigger")
      .withLife("p1", [
        instance("trigger", "OP06-038"),
        instance("life-spare", "ST32-005"),
      ])
      .withBoard("p2", [
        character("attacker", "ST31-002"),
        character("brook", "ST31-003"),
      ])
      .withDeckTop("p2", copies(3, "ST32-005", "p2-deck"))
      .build();

    game.pass();
    // Brook must attack to rest; game.pass() triggers p2 Refresh Phase which would stand a pre-rested body.
    game.play({
      type: "attack",
      attackerInstanceId: "brook",
      targetInstanceId: "p1-leader",
    });
    declineDefence(game);
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    declineDefence(game);

    game.play({ type: "resolve-trigger", optionId: "activate" });
    expect(effectOptions(game.state)).toEqual(["brook", "done"]);
    game.play({ type: "resolve-effect", optionId: "brook" });

    expect(
      game.state.players.p2.trash.map((card) => card.instanceId),
    ).toContain("brook");
  });
});

describe("OP07-022 Otama's bottom ordering", () => {
  covers("OP07-022", "[On Play]");

  const orderScenario = (seed: string) =>
    table(seed)
      .withHand("p1", [instance("otama", "OP07-022")])
      .withDeckTop("p1", [
        instance("kinemon", "ST32-001"),
        instance("perona", "OP14-033"),
        instance("brook", "ST31-003"),
        instance("jinbe", "ST31-002"),
        instance("luffy", "ST31-001"),
      ])
      .build();

  it("asks for the whole order in one action", () => {
    const game = orderScenario("op07-022-order");

    game.play({ type: "play-card", cardNumber: "OP07-022" });
    game.play({ type: "resolve-effect", optionId: "kinemon" });

    const offer = game.action({ type: "resolve-effect" });
    expect(effectOptions(game.state)).toEqual(["order:0,1,2,3"]);
    expect(offer.summary).toBe(
      "Place Perona, Brook, Jinbe, Sanji at the bottom of your deck, in that order",
    );

    game.submit(reorderAction(offer, [2, 3, 0, 1]));
    expect(game.state.pendingEffect).toBeNull();
    expect(
      game.state.players.p1.deck.slice(-4).map((card) => card.instanceId),
    ).toEqual(["jinbe", "luffy", "perona", "brook"]);
  });

  it("takes the offered order as it stands", () => {
    const game = orderScenario("op07-022-offered-order");

    game.play({ type: "play-card", cardNumber: "OP07-022" });
    game.play({ type: "resolve-effect", optionId: "kinemon" });
    game.play({ type: "resolve-effect" });

    expect(
      game.state.players.p1.deck.slice(-4).map((card) => card.instanceId),
    ).toEqual(["perona", "brook", "jinbe", "luffy"]);
  });

  it("refuses an order that is not a permutation of the offer", () => {
    const game = orderScenario("op07-022-bad-order");

    game.play({ type: "play-card", cardNumber: "OP07-022" });
    game.play({ type: "resolve-effect", optionId: "kinemon" });
    const offer = game.action({ type: "resolve-effect" });

    const head = offer.actionId.slice(0, offer.actionId.lastIndexOf(":") + 1);
    expect(() => game.submit({ ...offer, actionId: `${head}0,0,1,2` })).toThrow(
      /not currently legal/,
    );
    expect(() => reorderAction(offer, [0, 0, 1, 2])).toThrow(/INVALID_ORDER/);
  });

  it("places identical leftovers without asking", () => {
    const game = table("op07-022-identical")
      .withHand("p1", [instance("otama", "OP07-022")])
      .withDeckTop("p1", [
        instance("kinemon", "ST32-001"),
        instance("brook-a", "ST31-003"),
        instance("brook-b", "ST31-003"),
        instance("brook-c", "ST31-003"),
        instance("brook-d", "ST31-003"),
      ])
      .build();

    game.play({ type: "play-card", cardNumber: "OP07-022" });
    game.play({ type: "resolve-effect", optionId: "kinemon" });

    expect(game.state.pendingEffect).toBeNull();
    expect(
      game.state.players.p1.deck.slice(-4).map((card) => card.instanceId),
    ).toEqual(["brook-a", "brook-b", "brook-c", "brook-d"]);
  });
});

describe("OP06-033 Vander Decken IX", () => {
  covers("OP06-033", "[On Play]");

  const withPrey = (seed: string) =>
    table(seed)
      .withHand("p1", [
        instance("decken", "OP06-033"),
        instance("kawamatsu", "OP12-023"),
        instance("kinemon", "ST32-001"),
      ])
      .withBoard("p2", [
        character("napping", "ST31-003", { rested: true }),
        character("awake", "ST31-002"),
      ]);

  it("trashes a {Fish-Man} from hand to K.O. a rested Character", () => {
    const game = withPrey("op06-033-ko").build();

    game.play({ type: "play-card", cardNumber: "OP06-033" });

    expect(effectOptions(game.state)).toEqual(["apply", "skip"]);
    game.play({ type: "resolve-effect", optionId: "apply" });
    expect(effectOptions(game.state)).toEqual(["kawamatsu"]);
    game.play({ type: "resolve-effect", optionId: "kawamatsu" });

    expect(effectOptions(game.state)).toEqual(["napping", "done"]);
    game.play({ type: "resolve-effect", optionId: "napping" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(
      game.state.players.p1.trash.map((card) => card.instanceId),
    ).toContain("kawamatsu");
    expect(
      game.state.players.p2.trash.map((card) => card.instanceId),
    ).toContain("napping");
  });

  it("keeps the {Fish-Man} when the cost is declined", () => {
    const game = withPrey("op06-033-decline").build();

    game.play({ type: "play-card", cardNumber: "OP06-033" });
    game.play({ type: "resolve-effect", optionId: "skip" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "kawamatsu",
    );
    expect(game.state.players.p2.trash).toHaveLength(0);
  });

  it("is not offered the cost at all with no {Fish-Man} to pay it", () => {
    const game = table("op06-033-unpayable")
      .withHand("p1", [
        instance("decken", "OP06-033"),
        instance("kinemon", "ST32-001"),
      ])
      .withBoard("p2", [character("napping", "ST31-003", { rested: true })])
      .build();

    game.play({ type: "play-card", cardNumber: "OP06-033" });

    expect(game.state.pendingEffect).toBeNull();
    expect(game.state.players.p2.board).toHaveLength(1);
  });

  it("is not offered the cost at all with no rested Character to shoot", () => {
    const game = table("op06-033-no-prey")
      .withHand("p1", [
        instance("decken", "OP06-033"),
        instance("kawamatsu", "OP12-023"),
      ])
      .withBoard("p2", [character("awake", "ST31-002")])
      .build();

    game.play({ type: "play-card", cardNumber: "OP06-033" });

    expect(game.state.pendingEffect).toBeNull();
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "kawamatsu",
    );
    expect(game.state.players.p2.board).toHaveLength(1);
  });
});

describe("OP06-035 Hody Jones", () => {
  covers("OP06-035", "[Rush]", "[On Play]");

  const withTargets = (seed: string) =>
    table(seed)
      .withHand("p1", [instance("hody", "OP06-035")])
      .withLife("p1", [
        instance("life-top", "ST32-005"),
        instance("life-under", "OP06-038"),
      ])
      .withBoard("p2", [
        character("awake", "ST31-002"),
        character("second", "ST31-004"),
      ]);

  it("spends its two rests across a Character and a DON!!, then pulls a Life card", () => {
    const game = withTargets("op06-035-mixed").build();

    game.play({ type: "play-card", cardNumber: "OP06-035" });

    expect(effectOptions(game.state)).toEqual([
      "awake",
      "second",
      "don",
      "skip",
    ]);
    game.play({ type: "resolve-effect", optionId: "awake" });
    expect(effectOptions(game.state)).toEqual(["second", "don", "skip"]);

    const activeDonBefore = game.state.players.p2.activeDon.length;
    game.play({ type: "resolve-effect", optionId: "don" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p2.activeDon).toHaveLength(activeDonBefore - 1);
    expect(
      game.state.players.p2.board.find((card) => card.instanceId === "awake")
        ?.rested,
    ).toBe(true);
    expect(
      game.state.players.p2.board.find((card) => card.instanceId === "second")
        ?.rested,
    ).toBe(false);
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "life-top",
    );
    expect(game.state.players.p1.life).toHaveLength(1);
  });

  it("takes the Life card even when the rests are declined", () => {
    const game = withTargets("op06-035-skip").build();

    game.play({ type: "play-card", cardNumber: "OP06-035" });
    game.play({ type: "resolve-effect", optionId: "skip" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p2.board.every((card) => !card.rested)).toBe(
      true,
    );
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "life-top",
    );
  });

  it("still pulls the Life card with nothing across the table to rest", () => {
    const game = table("op06-035-empty")
      .withHand("p1", [instance("hody", "OP06-035")])
      .withLife("p1", [
        instance("life-top", "ST32-005"),
        instance("life-under", "OP06-038"),
      ])
      .withDon("p2", { rested: 10 })
      .build();

    game.play({ type: "play-card", cardNumber: "OP06-035" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "life-top",
    );
  });

  it("attacks on the turn it is played", () => {
    const game = withTargets("op06-035-rush").build();

    game.play({ type: "play-card", cardNumber: "OP06-035" });
    game.play({ type: "resolve-effect", optionId: "skip" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(
      game.action({
        type: "attack",
        attackerInstanceId: "hody",
        targetInstanceId: "p2-leader",
      }),
    ).toBeDefined();
  });
});

describe("OP08-036 Electrical Luna", () => {
  covers("OP08-036", "[Main]", "[Trigger]");

  it("holds every rested cost-7-or-less Character through the Refresh Phase", () => {
    const game = table("op08-036-main")
      .withHand("p1", [instance("luna", "OP08-036")])
      .withBoard("p2", [
        character("napping", "ST31-003", { rested: true }),
        character("dozing", "ST31-002", { rested: true }),
        character("awake", "ST31-004"),
      ])
      .build();

    game.play({ summary: "Electrical Luna" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    game.pass();
    const afterRefresh = new Map(
      game.state.players.p2.board.map((card) => [card.instanceId, card.rested]),
    );
    expect(afterRefresh.get("napping")).toBe(true);
    expect(afterRefresh.get("dozing")).toBe(true);
    expect(afterRefresh.get("awake")).toBe(false);
  });

  it("locks nothing when the board across the table is standing", () => {
    const game = table("op08-036-empty")
      .withHand("p1", [instance("luna", "OP08-036")])
      .withBoard("p2", [character("awake", "ST31-002")])
      .build();

    game.play({ summary: "Electrical Luna" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    game.pass();
    expect(game.state.players.p2.board[0]?.rested).toBe(false);
  });

  it("rests one Character off a Life card, with no cost ceiling", () => {
    const game = table("op08-036-trigger")
      .withLife("p1", [
        instance("trigger", "OP08-036"),
        instance("life-spare", "ST32-005"),
      ])
      .withBoard("p2", [
        character("attacker", "ST31-002"),
        character("bystander", "ST31-004"),
      ])
      .withDeckTop("p2", copies(3, "ST32-005", "p2-deck"))
      .build();

    game.pass();
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    declineDefence(game);

    game.play({ type: "resolve-trigger", optionId: "activate" });
    expect(effectOptions(game.state)).toEqual(["bystander", "done"]);
    game.play({ type: "resolve-effect", optionId: "bystander" });

    expect(
      game.state.players.p2.board.find(
        (card) => card.instanceId === "bystander",
      )?.rested,
    ).toBe(true);
  });
});

describe("OP12-037 Demon Aura Nine Sword Style Asura", () => {
  covers("OP12-037", "[Main]", "[Counter]");

  it("rests three DON!! to rest an opposing Character and a DON!!", () => {
    const game = table("op12-037-main")
      .withHand("p1", [instance("asura", "OP12-037")])
      .withBoard("p2", [character("awake", "ST31-002")])
      .build();

    game.play({ type: "activate-main", optionId: "mechanic-event:asura" });
    game.play({ type: "resolve-effect", optionId: "awake" });
    game.play(
      (action) =>
        action.type === "resolve-effect" && action.optionId !== "done",
    );
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.players.p2.board[0]?.rested).toBe(true);
    expect(game.state.players.p2.restedDon).toHaveLength(1);
    expect(game.state.players.p1.restedDon.length).toBeGreaterThanOrEqual(3);
  });

  it("gives the Leader +3000 as a Counter", () => {
    const game = defending("op12-037-counter")
      .withHand("p1", [instance("asura", "OP12-037")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withActiveAttack(ATTACK, "counter")
      .build();

    game.play({ type: "activate-counter-event", eventInstanceId: "asura" });
    while (game.state.pendingEffect) game.play({ type: "resolve-effect" });

    expect(game.state.activeAttack?.counterPower).toBe(3000);
  });

  it("is not offered as a Counter while a Character is the target", () => {
    const game = defending("op12-037-counter-character")
      .withHand("p1", [instance("asura", "OP12-037")])
      .withBoard("p1", [character("body", "OP14-022")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withActiveAttack({ ...ATTACK, targetInstanceId: "body" }, "counter")
      .build();

    expect(
      game
        .legalActions()
        .find((action) => action.type === "activate-counter-event"),
    ).toBeUndefined();
  });
});
