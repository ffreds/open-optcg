/**
 * The OPlayTCG adapter (`tools/oplaytcg/`): its states read as the table
 * bridge's snapshots, the bridge's moves sent as its intents, and a match
 * followed frame by frame. The states are built by hand in OPlayTCG's shape,
 * as `optcgsim-bridge.test.ts` builds the plugin's snapshots.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  effectiveCost,
  getLegalActions,
  hasKeyword,
} from "@one-piece-sim/engine-core";
import { deckManifests } from "@one-piece-sim/decks";
import { importPosition } from "../tools/table-bridge/position.js";
import type { TableSnapshot } from "../tools/table-bridge/snapshot.js";
import { Decider, type Decision } from "../tools/table-bridge/decide.js";
import {
  openDecision,
  PENDING_KINDS,
  type OplayCard,
  type OplayInstance,
  type OplayState,
  type OplayTicket,
  type OplayView,
  type PendingKind,
} from "../tools/oplaytcg/protocol.js";
import {
  fallbackIntent,
  oplayIntent,
  pendingCandidates,
  tableSnapshot,
  type OplayMatch,
} from "../tools/oplaytcg/table.js";
import { OplaySession } from "../tools/oplaytcg/session.js";

const modelPath = join(process.cwd(), "packages/web/src/scorer-model.json");

const LUFFY = "(Red) Monkey.D.Luffy - Starter Deck 31";
const ZORO = "(Green) Roronoa Zoro - Starter Deck 32";

function list(deckId: string): string[] {
  return Object.entries(deckManifests[deckId]!.cards).flatMap(
    ([card, copies]) => Array<string>(copies).fill(card),
  );
}

function ticket(): OplayTicket {
  const cards = (deckId: string): OplayCard[] => [
    {
      code: deckManifests[deckId]!.leader,
      type: "LEADER",
      power: 5000,
      cost: null,
      counter: null,
    },
  ];
  return {
    human: {
      userId: "u",
      leader: deckManifests[LUFFY]!.leader,
      deck: list(LUFFY),
      cards: cards(LUFFY),
    },
    cpu: {
      level: "normal",
      cpuDeckId: "st32-001",
      leader: deckManifests[ZORO]!.leader,
      deck: list(ZORO),
      cards: cards(ZORO),
    },
  };
}

function match(): OplayMatch {
  return {
    seat: 0,
    ticket: ticket(),
    cards: new Map<string, OplayCard>([
      [
        "ST31-003",
        {
          code: "ST31-003",
          type: "CHARACTER",
          power: 3000,
          cost: 2,
          counter: 1000,
        },
      ],
      [
        "ST31-016",
        {
          code: "ST31-016",
          type: "EVENT",
          power: null,
          cost: 1,
          counter: null,
        },
      ],
    ]),
  };
}

function instance(
  instanceId: string,
  code: string,
  zone: string,
  extra: Partial<OplayInstance> = {},
): OplayInstance {
  return {
    instanceId,
    code,
    owner: instanceId.startsWith("p0") ? 0 : 1,
    zone,
    orientation: "active",
    attachedDon: [],
    enteredTurn: null,
    ...extra,
  };
}

/**
 * Turn 3, seat 0's second turn: three DON!! (one rested), a Character from
 * turn 1, a two-card hand; the other seat has a rested Character and a
 * hidden hand of six.
 */
function mainState(overrides: Partial<OplayView> = {}): OplayState {
  const instances: Record<string, OplayInstance> = {};
  const add = (card: OplayInstance): string => {
    instances[card.instanceId] = card;
    return card.instanceId;
  };
  const leader0 = add(
    instance("p0-leader", deckManifests[LUFFY]!.leader, "leader"),
  );
  const leader1 = add(
    instance("p1-leader", deckManifests[ZORO]!.leader, "leader"),
  );
  const hand0 = [
    add(instance("p0-c1", "ST31-003", "hand")),
    add(instance("p0-c2", "ST31-003", "hand")),
  ];
  const char0 = add(
    instance("p0-c3", "ST31-002", "character", { enteredTurn: 1 }),
  );
  const don0 = [
    add(instance("p0-don0", "DON", "costArea")),
    add(instance("p0-don1", "DON", "costArea")),
    add(instance("p0-don2", "DON", "costArea", { orientation: "rested" })),
  ];
  const hand1 = Array.from({ length: 6 }, (_, i) =>
    add(instance(`p1-c${i}`, "hidden", "hand")),
  );
  const char1 = add(
    instance("p1-c10", "ST32-004", "character", {
      orientation: "rested",
      attachedDon: ["p1-don0"],
      enteredTurn: 2,
    }),
  );
  add(instance("p1-don0", "DON", "costArea"));
  const deck = (seat: 0 | 1, count: number): string[] =>
    Array.from({ length: count }, (_, i) =>
      add(instance(`p${seat}-d${i}`, "hidden", "deck")),
    );
  const life = (seat: 0 | 1): string[] =>
    Array.from({ length: 5 }, (_, i) =>
      add(instance(`p${seat}-l${i}`, "hidden", "life")),
    );
  const view: OplayView = {
    turnPlayer: 0,
    turnNumber: 3,
    phase: "main",
    firstPlayer: 0,
    players: {
      "0": {
        id: 0,
        leaderInstanceId: leader0,
        deck: deck(0, 38),
        hand: hand0,
        characters: [char0],
        stage: null,
        trash: [],
        life: life(0),
        donDeck: [],
        costArea: don0,
      },
      "1": {
        id: 1,
        leaderInstanceId: leader1,
        deck: deck(1, 38),
        hand: hand1,
        characters: [char1],
        stage: null,
        trash: [],
        life: life(1),
        donDeck: [],
        costArea: [],
      },
    },
    instances,
    battle: null,
    setup: null,
    result: { kind: "ongoing" },
    pendingEffect: null,
    ...overrides,
  };
  return {
    t: "state",
    seq: 7,
    view,
    events: [],
    offers: { facts: { "p1-c10": { p: 7000 } } },
  };
}

describe("an OPlayTCG state as a table snapshot", () => {
  it("reads the main phase of the seat's own turn", () => {
    const table = tableSnapshot(mainState(), match());
    expect(table?.decision).toEqual({ kind: "main", player: 0 });
    const snapshot = table!.snapshot;
    expect(snapshot).toMatchObject({
      turn: 3,
      turnPlayer: "p1",
      seat: "p1",
      first: "p1",
      step: { kind: "main" },
    });
    expect(snapshot.players.p1.hand).toEqual([
      { id: "p0-c1", cardNumber: "ST31-003" },
      { id: "p0-c2", cardNumber: "ST31-003" },
    ]);
    // The given DON!! is on the card, not in the cost area.
    expect(snapshot.players.p1.don).toEqual({ active: 2, rested: 1 });
    expect(snapshot.players.p2.hand).toBe(6);
    expect(snapshot.players.p2.characters).toEqual([
      {
        id: "p1-c10",
        cardNumber: "ST32-004",
        rested: true,
        don: 1,
        power: 7000,
      },
    ]);
    expect(snapshot.players.p2.deckList).toEqual(list(ZORO));
  });

  it("imports into a position whose moves name OPlayTCG's ids", () => {
    const snapshot = tableSnapshot(mainState(), match())!.snapshot;
    const { state, simIds } = importPosition(snapshot);
    const plays = getLegalActions(state, "p1").flatMap((action) =>
      action.type === "play-card" ? [action.cardInstanceId] : [],
    );
    expect(plays.length).toBeGreaterThan(0);
    for (const card of plays) {
      expect(["p0-c1", "p0-c2"]).toContain(simIds.get(card));
    }
  });

  it("marks a card whose ability is spent this turn", () => {
    const table = tableSnapshot(
      mainState({ activatedThisTurn: ["p0-c3#2"] }),
      match(),
    );
    expect(table!.snapshot.players.p1.characters[0]).toMatchObject({
      id: "p0-c3",
      activatedThisTurn: true,
    });
    const { state } = importPosition(table!.snapshot);
    expect(state.oncePerTurn).toContain("3:p1:p1-card-1:activate-main");
  });

  it("marks a card the server says cannot attack", () => {
    const state = mainState();
    state.offers = {
      facts: {
        "p0-c3": { p: 2000, atkVeto: { code: "cannotAttackEffect" } },
      },
    };
    const snapshot = tableSnapshot(state, match())!.snapshot;
    expect(snapshot.players.p1.characters[0]?.cannotAttack).toBe(true);
  });

  it.skipIf(!existsSync(modelPath))(
    "never offers that card's attacks to the model",
    async () => {
      const state = mainState();
      state.offers = {
        facts: {
          "p0-c3": { p: 2000, atkVeto: { code: "cannotAttackEffect" } },
        },
      };
      const snapshot = tableSnapshot(state, match())!.snapshot;
      const decision = await new Decider(modelPath).decide(snapshot);
      expect(decision.offered.length).toBeGreaterThan(0);
      expect(
        decision.offered.filter(
          (summary) =>
            summary.startsWith("Attack") && summary.includes("ST31-002"),
        ),
      ).toEqual([]);
    },
  );

  it("is not the seat's to answer on the other seat's turn", () => {
    expect(
      tableSnapshot(mainState({ turnPlayer: 1 }), match()),
    ).toBeUndefined();
  });

  it("reads a battle at the seat's block step as the defender's", () => {
    const state = mainState({
      turnPlayer: 1,
      turnNumber: 4,
      battle: {
        attackerInstanceId: "p1-c10",
        targetInstanceId: "p0-leader",
        step: "block",
      },
    });
    const table = tableSnapshot(state, match());
    expect(table?.snapshot.step).toEqual({
      kind: "block",
      attacker: "p1-c10",
      target: "p0-leader",
      attackPower: 7000,
    });
  });

  it("separates defender thisBattle Counter power into step.counterPower", () => {
    const state = mainState({
      turnPlayer: 1,
      turnNumber: 4,
      battle: {
        attackerInstanceId: "p1-c10",
        targetInstanceId: "p0-leader",
        step: "counter",
      },
    });
    state.view.instances["p0-leader"]!.powerModifiers = [
      { amount: 2000, duration: "thisBattle" },
    ];
    state.offers = {
      facts: {
        "p1-c10": { p: 7000 },
        "p0-leader": { p: 7000 },
      },
    };
    const table = tableSnapshot(state, match());
    expect(table?.snapshot.step).toEqual({
      kind: "counter",
      attacker: "p1-c10",
      target: "p0-leader",
      attackPower: 7000,
      counterPower: 2000,
    });
    expect(table?.snapshot.players.p1.leader.power).toBe(5000);
    expect(table?.snapshot.players.p1.leader.powerModifiers).toBeUndefined();
  });

  it("maps baseOverride power modifiers into basePowerOverrides instead of additive power", () => {
    const state = mainState();
    state.view.instances["p0-leader"]!.powerModifiers = [
      { amount: 7000, duration: "thisTurn", baseOverride: true },
    ];
    state.offers = {
      facts: {
        "p0-leader": { p: 7000 },
      },
    };
    const table = tableSnapshot(state, match());
    expect(table?.snapshot.players.p1.leader.powerModifiers).toBeUndefined();
    expect(table?.snapshot.players.p1.leader.basePowerOverrides).toEqual([
      { value: 7000, expiresAtTurn: 3 },
    ]);
    const { state: imported } = importPosition(table!.snapshot);
    expect(imported.players.p1.leaderBasePowers).toEqual([
      { value: 7000, expiresAtTurn: 3 },
    ]);
    expect(imported.players.p1.leaderPowerModifiers).toEqual([]);
  });

  it("answers the first pending set, the client's order", () => {
    const state = mainState({
      pendingLifeTrigger: {
        player: 0,
        lifeCardInstanceId: "p0-l0",
        hasTrigger: false,
      },
      pendingDeckLook: { player: 1 },
    });
    expect(openDecision(state.view)).toMatchObject({
      kind: "pending",
      pending: "pendingLifeTrigger",
      player: 0,
    });
  });
});

describe("decisions with nothing for the model to weigh", () => {
  it("leaves a battle at damage to its attacker to resolve", () => {
    const state = mainState({
      battle: {
        attackerInstanceId: "p0-c3",
        targetInstanceId: "p1-leader",
        step: "damage",
      },
    });
    const decision = openDecision(state.view);
    expect(decision).toEqual({ kind: "resolve-battle", player: 0 });
    expect(fallbackIntent(decision!, state.view)).toEqual({
      type: "resolveBattle",
      player: 0,
    });
  });

  it("offers an activation cost's hand cards, never the effect's own card", () => {
    const view = mainState().view;
    const pending = {
      player: 0,
      sourceInstanceId: "p0-c1",
      trashFromHand: 1,
    };
    expect(pendingCandidates(view, pending, "pendingActivationCost")).toEqual([
      "p0-c2",
    ]);
    expect(
      pendingCandidates(
        view,
        { ...pending, trashFromHand: 0 },
        "pendingActivationCost",
      ),
    ).toEqual([]);
  });

  it("reads a pending's named candidate list over its other ids", () => {
    const view = mainState().view;
    expect(
      pendingCandidates(
        view,
        {
          player: 0,
          sourceInstanceId: "p0-c3",
          legalTargets: ["p1-c10"],
        },
        "pendingEffect",
      ),
    ).toEqual(["p1-c10"]);
  });
});

describe("a bridge move as an OPlayTCG intent", () => {
  const state = mainState();
  const main = { kind: "main", player: 0 } as const;

  it("plays a Character, an Event, and gives an active DON!!", () => {
    expect(
      oplayIntent({ kind: "play", card: "p0-c1" }, state, match(), main),
    ).toEqual({
      type: "playCharacter",
      player: 0,
      cardInstanceId: "p0-c1",
    });
    state.view.instances["p0-c2"]!.code = "ST31-016";
    expect(
      oplayIntent({ kind: "play", card: "p0-c2" }, state, match(), main),
    ).toMatchObject({
      type: "playEvent",
    });
    expect(
      oplayIntent(
        { kind: "attach-don", target: "p0-leader" },
        state,
        match(),
        main,
      ),
    ).toEqual({
      type: "giveDon",
      player: 0,
      donInstanceId: "p0-don0",
      targetInstanceId: "p0-leader",
    });
  });

  it("names the weakest Character a sixth one replaces", () => {
    const state = mainState();
    const board = state.view.players["0"].characters;
    for (let i = 0; i < 4; i++) {
      const id = `p0-b${i}`;
      state.view.instances[id] = {
        ...state.view.instances["p0-c3"]!,
        instanceId: id,
      };
      board.push(id);
    }
    state.offers = {
      facts: Object.fromEntries(
        board.map((id, i) => [id, { p: id === "p0-b2" ? 1000 : 5000 + i }]),
      ),
    };
    expect(
      oplayIntent({ kind: "play", card: "p0-c1" }, state, match(), main),
    ).toMatchObject({ type: "playCharacter", replaceInstanceId: "p0-b2" });
  });

  it("passes a block and a Counter step the way the client does", () => {
    const battle = {
      attackerInstanceId: "p1-c10",
      targetInstanceId: "p0-leader",
      step: "block",
    };
    expect(
      oplayIntent({ kind: "no-block" }, state, match(), {
        kind: "block",
        player: 0,
        battle,
      }),
    ).toEqual({ type: "declareBlocker", player: 0, blockerInstanceId: null });
    expect(
      oplayIntent({ kind: "no-counter" }, state, match(), {
        kind: "counter",
        player: 0,
        battle,
      }),
    ).toEqual({ type: "declareCounter", player: 0, done: true });
  });

  it("answers a pending with the cards chosen, or declines it", () => {
    const decision = {
      kind: "pending",
      player: 0,
      pending: "pendingDeckLook",
      value: { player: 0, lookedAtInstanceIds: ["p0-d0", "p0-d1"] },
    } as const;
    expect(
      oplayIntent(
        { kind: "choose", cards: ["p0-d1"] },
        state,
        match(),
        decision,
      ),
    ).toEqual({
      type: "resolveDeckLook",
      player: 0,
      chosenInstanceIds: ["p0-d1"],
    });
    expect(fallbackIntent(decision, state.view)).toEqual({
      type: "resolveDeckLook",
      player: 0,
      chosenInstanceIds: [],
    });
  });

  it("plays an Event's [Main] from hand, and any Counter as a Counter", () => {
    const state = mainState();
    state.view.instances["p0-c2"]!.code = "ST31-016";
    expect(
      oplayIntent({ kind: "activate", card: "p0-c2" }, state, match(), main),
    ).toEqual({ type: "playEvent", player: 0, cardInstanceId: "p0-c2" });
    expect(
      oplayIntent({ kind: "counter", card: "p0-c2" }, state, match(), {
        kind: "counter",
        player: 0,
        battle: {
          attackerInstanceId: "p1-c10",
          targetInstanceId: "p0-leader",
          step: "counter",
        },
      }),
    ).toEqual({ type: "playCounter", player: 0, cardInstanceId: "p0-c2" });
  });

  it("returns a DON!! from the cost area, else one given to a card", () => {
    const state = mainState();
    const decision = {
      kind: "pending",
      player: 0,
      pending: "pendingSelfReturnDon",
      value: { player: 0, remaining: 1 },
    } as const;
    expect(
      oplayIntent(
        { kind: "choose", cards: [], donPool: "rested" },
        state,
        match(),
        decision,
      ),
    ).toEqual({
      type: "resolveSelfReturnDon",
      player: 0,
      donInstanceId: "p0-don2",
    });
    expect(fallbackIntent(decision, state.view)).toEqual({
      type: "resolveSelfReturnDon",
      player: 0,
      donInstanceId: "p0-don2",
    });
    state.view.players["0"].costArea = [];
    state.view.instances["p0-c3"]!.attachedDon = ["p0-don0"];
    expect(fallbackIntent(decision, state.view)).toEqual({
      type: "resolveSelfReturnDon",
      player: 0,
      hostInstanceId: "p0-c3",
    });
  });

  it("tags damage replacement, deck-to-Life, and rested-DON count pendings with verbs", () => {
    const dmg = tableSnapshot(
      mainState({
        pendingDamageReplacement: {
          player: 0,
          options: ["p0-c3"],
          instanceId: "p0-c3",
          code: "EB05-052",
        },
      }),
      match(),
    );
    expect(dmg?.snapshot.step).toMatchObject({
      kind: "effect",
      candidates: ["p0-c3"],
      verbs: [{ kind: "damageReplacement" }],
    });

    const donChoice = tableSnapshot(
      mainState({
        pendingDonChoice: {
          player: 0,
          sourceInstanceId: "p0-leader",
          code: "ST21-001",
          max: 2,
          give: { targetInstanceId: "p0-c3", amount: 2 },
        },
      }),
      match(),
    );
    expect(donChoice?.snapshot.step).toMatchObject({
      kind: "effect",
      prompt: "don-count",
      candidates: ["p0-c3"],
      verbs: [{ kind: "giveDon", amount: 2 }],
    });

    const deckLife = tableSnapshot(
      mainState({
        pendingDeckToLife: { player: 0, max: 1 },
      }),
      match(),
    );
    expect(deckLife?.snapshot.step).toMatchObject({
      kind: "effect",
      prompt: "don-count",
      verbs: [{ kind: "deckToLife" }],
    });
  });

  it("tops a forced discard up to its count with the cheapest cards", () => {
    const state = mainState();
    state.offers = { facts: { "p0-c1": { c: 5 }, "p0-c2": { c: 1 } } };
    expect(
      fallbackIntent(
        {
          kind: "pending",
          player: 0,
          pending: "pendingDiscard",
          value: { player: 0, amount: 1 },
        },
        state.view,
        state.offers.facts,
      ),
    ).toEqual({
      type: "resolveDiscard",
      player: 0,
      cardInstanceIds: ["p0-c2"],
    });
  });

  it("never activates a Life card that has no [Trigger]", () => {
    expect(
      oplayIntent({ kind: "trigger", activate: true }, state, match(), {
        kind: "pending",
        player: 0,
        pending: "pendingLifeTrigger",
        value: { player: 0, hasTrigger: false },
      }),
    ).toEqual({ type: "resolveLifeTrigger", player: 0, activate: false });
  });
});

describe("a match followed frame by frame", () => {
  function session(moves: Decision["move"][]) {
    const sent: { intent: { type: string }; reqId: number }[] = [];
    const asked: TableSnapshot[] = [];
    const run = new OplaySession({
      mode: "auto",
      decider: {
        decide: (snapshot) => {
          asked.push(snapshot);
          const move = moves.shift() ?? { kind: "end-turn" };
          return Promise.resolve({ move, summary: move.kind, offered: [] });
        },
      },
      send: (frame) => {
        sent.push(JSON.parse(frame) as (typeof sent)[number]);
      },
    });
    run.sent(JSON.stringify({ t: "cpu", ticket: ticket() }));
    run.received(
      JSON.stringify({ t: "welcome", matchId: "m", seat: 0, cards: [] }),
    );
    return { run, sent, asked };
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("answers its own decision once and the refused one again, marked refused", async () => {
    const { run, sent, asked } = session([
      { kind: "play", card: "p0-c1" },
      { kind: "end-turn" },
    ]);
    run.received(JSON.stringify(mainState()));
    run.received(JSON.stringify(mainState()));
    await settle();
    expect(sent.map((frame) => frame.intent.type)).toEqual(["playCharacter"]);
    run.received(
      JSON.stringify({ t: "reject", reqId: sent[0]!.reqId, code: "x" }),
    );
    await settle();
    expect(asked[1]?.refused).toBe(true);
    expect(sent.map((frame) => frame.intent.type)).toEqual([
      "playCharacter",
      "endTurn",
    ]);
  });

  it("finds a card's [Activate: Main] by its ability index and remembers it", async () => {
    const { run, sent } = session([
      { kind: "activate", card: "p0-c3" },
      { kind: "activate", card: "p0-c3" },
    ]);
    run.received(JSON.stringify(mainState()));
    await settle();
    run.received(
      JSON.stringify({
        t: "reject",
        reqId: sent[0]!.reqId,
        reason: "Esa habilidad no es [Activate: Main].",
        code: "notActivateMain",
      }),
    );
    await settle();
    expect(sent.map((frame) => frame.intent)).toMatchObject([
      { type: "activateAbility", abilityIndex: 0 },
      { type: "activateAbility", abilityIndex: 1 },
    ]);
    run.received(JSON.stringify({ ...mainState(), seq: 8 }));
    await settle();
    expect(sent[2]!.intent).toMatchObject({
      type: "activateAbility",
      abilityIndex: 1,
    });
  });

  it("pays a refused activation's cost with the cheapest hand cards", async () => {
    const { run, sent } = session([{ kind: "activate", card: "p0-c3" }]);
    const state = mainState();
    state.offers = { facts: { "p0-c1": { c: 4 }, "p0-c2": { c: 1 } } };
    run.received(JSON.stringify(state));
    await settle();
    run.received(
      JSON.stringify({
        t: "reject",
        reqId: sent[0]!.reqId,
        reason: "Debes elegir exactamente 1 carta(s) para el coste.",
      }),
    );
    await settle();
    expect(sent[1]!.intent).toMatchObject({
      type: "activateAbility",
      costCardInstanceIds: ["p0-c2"],
    });
  });

  it("withholds a refused move for the rest of the turn", async () => {
    const { run, sent, asked } = session([
      { kind: "attack", attacker: "p0-c3", target: "p1-leader" },
      { kind: "end-turn" },
      { kind: "end-turn" },
    ]);
    run.received(JSON.stringify(mainState()));
    await settle();
    run.received(
      JSON.stringify({
        t: "reject",
        reqId: sent[0]!.reqId,
        code: "cannotAttackEffect",
      }),
    );
    await settle();
    run.received(JSON.stringify({ ...mainState(), seq: 9 }));
    await settle();
    expect(asked[2]?.withheld).toEqual(["attack"]);
    run.received(JSON.stringify({ ...mainState({ turnNumber: 5 }), seq: 10 }));
    await settle();
    expect(asked[3]?.withheld).toBeUndefined();
  });

  it("tops a refused answer up to the count its refusal names", async () => {
    const { run, sent } = session([{ kind: "choose", cards: ["p0-c1"] }]);
    const state = mainState({
      pendingKOReplacement: {
        player: 0,
        costKind: "trashFromHand",
        handOptions: ["p0-c1", "p0-c2"],
      },
    });
    run.received(JSON.stringify(state));
    await settle();
    expect(sent[0]!.intent).toMatchObject({
      type: "resolveKOReplacement",
      lifeCardInstanceIds: ["p0-c1"],
    });
    run.received(
      JSON.stringify({
        t: "reject",
        reqId: sent[0]!.reqId,
        reason: "Debes elegir exactamente 2 carta(s) de tu mano.",
      }),
    );
    await settle();
    expect(sent[1]!.intent).toMatchObject({
      type: "resolveKOReplacement",
      lifeCardInstanceIds: ["p0-c1", "p0-c2"],
    });
  });

  it("gives the game up as stuck when its fallback is refused", async () => {
    const { run, sent } = session([{ kind: "defer", reason: "test" }]);
    run.received(JSON.stringify(mainState()));
    await settle();
    expect(sent.map((frame) => frame.intent.type)).toEqual(["endTurn"]);
    run.received(
      JSON.stringify({ t: "reject", reqId: sent[0]!.reqId, reason: "no" }),
    );
    expect(await run.done).toMatchObject({ winner: null, reason: "stuck: no" });
    expect(sent).toHaveLength(1);
  });

  it("reports the winner when the game ends", async () => {
    const { run } = session([]);
    run.received(
      JSON.stringify(
        mainState({ result: { kind: "win", winner: 0, reason: "life" } }),
      ),
    );
    const result = await run.done;
    expect(result).toMatchObject({
      matchId: "m",
      seat: 0,
      winner: 0,
      reason: "life",
    });
  });

  it("carries live cost, granted keywords, face-up Life and offers pools", () => {
    const state = mainState();
    state.view.instances["p1-c10"]!.grantedKeywords = [
      "Blocker",
      "DoubleAttack",
    ];
    state.view.instances["p0-l0"]!.code = "ST31-003";
    state.view.instances["p0-l0"]!.faceUp = true;
    state.offers = {
      facts: {
        "p1-c10": { p: 7000, c: 1 },
      },
      players: [{ onPlayNegated: true }, { onPlayNegated: false }],
      main: {
        player: 0,
        hand: { "p0-c1": { veto: null }, "p0-c2": { veto: { code: "x" } } },
        attack: { "p0-c3": { targets: ["p1-leader"] } },
        activate: {
          "p0-leader": [
            {
              idx: 2,
              sel: { count: 1, from: "hand" },
              pool: ["p0-c1", "p0-c2"],
            },
          ],
        },
      },
    };
    const snapshot = tableSnapshot(state, match())!.snapshot;
    expect(snapshot.players.p1.onPlayNegated).toBe(true);
    expect(snapshot.players.p1.faceUpLife).toEqual([
      { index: 0, card: { id: "p0-l0", cardNumber: "ST31-003" } },
    ]);
    expect(snapshot.legal).toMatchObject({
      playableHand: ["p0-c1"],
      attacks: { "p0-c3": ["p1-leader"] },
      activations: {
        "p0-leader": [
          { index: 2, costCount: 1, costCandidates: ["p0-c1", "p0-c2"] },
        ],
      },
    });
    const imported = importPosition(snapshot);
    const oppChar = imported.state.players.p2.board[0]!;
    expect(effectiveCost(imported.state, "p2", oppChar)).toBe(1);
    expect(
      hasKeyword(imported.state, "p2", oppChar.instanceId, "Blocker"),
    ).toBe(true);
    expect(
      hasKeyword(imported.state, "p2", oppChar.instanceId, "Double Attack"),
    ).toBe(true);
    expect(imported.state.players.p1.onPlayNegatedUntilTurn).toBe(3);
    expect(imported.state.players.p1.life[0]?.faceUp).toBe(true);
  });

  it("reads an activation cost's pool and count from offers.decision when trashFromHand is 0", () => {
    const state = mainState({
      pendingActivationCost: {
        player: 0,
        sourceInstanceId: "p0-c3",
        code: "OP17-042",
        trashFromHand: 0,
      },
    });
    state.offers = {
      facts: { "p0-c1": { c: 4 }, "p0-c2": { c: 1 } },
      decision: {
        activationCost: {
          payable: true,
          sel: { count: 2, from: "hand", verb: "vReveal" },
          pool: ["p0-c1", "p0-c2"],
        },
      },
    };
    const table = tableSnapshot(state, match())!;
    expect(table.snapshot.step).toMatchObject({
      kind: "effect",
      prompt: "cost",
      candidates: ["p0-c1", "p0-c2"],
      min: 2,
      remaining: 2,
    });
    expect(
      oplayIntent(
        { kind: "choose", cards: ["p0-c1"] },
        state,
        match(),
        table.decision,
      ),
    ).toEqual({
      type: "resolveActivationCost",
      player: 0,
      pay: true,
      costCardInstanceIds: ["p0-c1", "p0-c2"],
    });
  });

  it("declines a K.O. replacement cleanly when fewer hand cards remain than debuffAmount", () => {
    const state = mainState({
      pendingKOReplacement: {
        player: 0,
        instanceId: "p0-c3",
        costKind: "trashFromHand",
        debuffAmount: 3,
        handOptions: ["p0-c1", "p0-c2"],
      },
    });
    const table = tableSnapshot(state, match())!;
    expect(
      oplayIntent(
        { kind: "choose", cards: ["p0-c1"] },
        state,
        match(),
        table.decision,
      ),
    ).toEqual({
      type: "resolveKOReplacement",
      player: 0,
      use: false,
    });
  });

  it("acknowledges a non-Trigger Life reveal without asking the decider or counting a fallback", async () => {
    const { run, sent, asked } = session([]);
    const state = mainState({
      pendingLifeTrigger: {
        player: 0,
        lifeCardInstanceId: "p0-l0",
        code: "ST31-003",
        hasTrigger: false,
      },
    });
    run.received(JSON.stringify(state));
    await settle();
    expect(asked).toHaveLength(0);
    expect(sent[0]?.intent).toEqual({
      type: "resolveLifeTrigger",
      player: 0,
      activate: false,
    });
    run.received(
      JSON.stringify(
        mainState({ result: { kind: "win", winner: 0, reason: "life" } }),
      ),
    );
    const result = await run.done;
    expect(result.fallbacks).toBe(0);
  });

  it("honours chooseGoFirst on the pre-game turn-order choice and logs a redacted ticket", async () => {
    const logged: Record<string, unknown>[] = [];
    const sent: { intent: Record<string, unknown> }[] = [];
    const run = new OplaySession({
      mode: "auto",
      chooseGoFirst: () => false,
      decider: {
        decide: () =>
          Promise.resolve({
            move: { kind: "keep" },
            summary: "keep",
            offered: [],
          }),
      },
      send: (frame) => {
        sent.push(JSON.parse(frame) as (typeof sent)[number]);
      },
      onLog: (entry) => {
        logged.push(entry);
      },
    });
    run.sent(JSON.stringify({ t: "cpu", ticket: ticket() }));
    run.received(
      JSON.stringify({ t: "welcome", matchId: "m", seat: 0, cards: [] }),
    );
    run.received(
      JSON.stringify(
        mainState({
          setup: { pendingFirstChoice: { chooser: 0 } },
        }),
      ),
    );
    await settle();
    expect(sent[0]?.intent).toEqual({
      type: "chooseTurnOrder",
      player: 0,
      goFirst: false,
    });
    const ticketLog = logged.find(
      (e) => (e.message as { t?: string } | undefined)?.t === "cpu",
    );
    expect(JSON.stringify(ticketLog)).not.toContain('"userId"');
  });

  it("pilots seat 1 in Solo mode while leaving seat 0 to the person", async () => {
    const sent: { intent: { type: string; player: number } }[] = [];
    const asked: TableSnapshot[] = [];
    const run = new OplaySession({
      mode: "auto",
      playSeat: 1,
      decider: {
        decide: (snapshot) => {
          asked.push(snapshot);
          return Promise.resolve({
            move: { kind: "end-turn" },
            summary: "end-turn",
            offered: [],
          });
        },
      },
      send: (frame) => {
        sent.push(JSON.parse(frame) as (typeof sent)[number]);
      },
    });
    run.sent(JSON.stringify({ t: "solo", ticket: ticket() }));
    run.received(
      JSON.stringify({ t: "welcome", matchId: "solo-m", seat: 0, cards: [] }),
    );
    // Seat 0's turn: ignored by AI.
    run.received(JSON.stringify(mainState({ turnPlayer: 0 })));
    await settle();
    expect(sent).toHaveLength(0);
    // Seat 1's turn: answered by AI as player 1.
    run.received(JSON.stringify({ ...mainState({ turnPlayer: 1 }), seq: 8 }));
    await settle();
    expect(asked).toHaveLength(1);
    expect(asked[0]?.seat).toBe("p2");
    expect(sent).toMatchObject([
      { t: "intent", intent: { type: "endTurn", player: 1 }, reqId: 1001 },
    ]);
  });

  it("maps face-down position chooses on pendingTrashLife and pendingOpponentLifeToHand to max count instead of 0", () => {
    const base = mainState({ turnPlayer: 0 });
    const m = match();
    for (const [pending, type] of [
      ["pendingTrashLife", "resolveTrashLife"],
      ["pendingOpponentLifeToHand", "resolveOpponentLifeToHand"],
    ] as const) {
      const state: OplayState = {
        ...base,
        view: {
          ...base.view,
          [pending]: { player: 0, max: 1 },
        },
      };
      const decision = openDecision(state.view)!;
      expect(
        oplayIntent(
          { kind: "choose", cards: [], position: "top" },
          state,
          m,
          decision,
        ),
      ).toEqual({ type, player: 0, count: 1 });
      expect(
        oplayIntent(
          { kind: "choose", cards: [], decline: true },
          state,
          m,
          decision,
        ),
      ).toEqual({ type, player: 0, count: 0 });
      expect(fallbackIntent(decision, state.view)).toEqual({
        type,
        player: 0,
        count: 0,
      });
    }
  });

  it("maps pendingLifeScry and pendingOpponentDonChoice positive vs decline moves accurately", () => {
    const base = mainState({ turnPlayer: 0 });
    const m = match();

    const scryState: OplayState = {
      ...base,
      view: {
        ...base.view,
        pendingLifeScry: {
          player: 0,
          sourceInstanceId: "p0-leader",
          selfTopInstanceId: "p0-l0",
          oppTopInstanceId: "p1-l0",
        },
      },
    };
    const scryDec = openDecision(scryState.view)!;
    expect(
      oplayIntent(
        { kind: "choose", cards: ["p0-l0"], position: "bottom" },
        scryState,
        m,
        scryDec,
      ),
    ).toEqual({
      type: "resolveLifeScry",
      player: 0,
      pile: "self",
      placement: "bottom",
    });
    expect(
      oplayIntent(
        { kind: "choose", cards: ["p1-l0"], position: "bottom" },
        scryState,
        m,
        scryDec,
      ),
    ).toEqual({
      type: "resolveLifeScry",
      player: 0,
      pile: "opponent",
      placement: "bottom",
    });
    expect(
      oplayIntent(
        { kind: "choose", cards: [], decline: true },
        scryState,
        m,
        scryDec,
      ),
    ).toEqual({
      type: "resolveLifeScry",
      player: 0,
      pile: "none",
      placement: "top",
    });

    const donChoiceState: OplayState = {
      ...base,
      view: {
        ...base.view,
        pendingOpponentDonChoice: { player: 0, debuffAmount: 2000 },
      },
    };
    const donDec = openDecision(donChoiceState.view)!;
    expect(
      oplayIntent(
        { kind: "choose", cards: ["p0-don0"], donPool: "active" },
        donChoiceState,
        m,
        donDec,
      ),
    ).toEqual({
      type: "resolveOpponentDonChoice",
      player: 0,
      returnDon: true,
      donInstanceId: "p0-don0",
    });
    expect(
      oplayIntent(
        { kind: "choose", cards: [], decline: true },
        donChoiceState,
        m,
        donDec,
      ),
    ).toEqual({
      type: "resolveOpponentDonChoice",
      player: 0,
      returnDon: false,
    });
  });

  it("preserves defender thisBattle Counter power on mid-battle effect steps while splitting it on block/counter steps", () => {
    const base = mainState({ turnPlayer: 1 });
    const m = match();
    const withBattleBuff: OplayState = {
      ...base,
      view: {
        ...base.view,
        turnPlayer: 1,
        battle: {
          attackerInstanceId: "p1-leader",
          targetInstanceId: "p0-leader",
          step: "counter",
        },
        instances: {
          ...base.view.instances,
          "p0-leader": {
            ...base.view.instances["p0-leader"]!,
            powerModifiers: [
              {
                amount: 2000,
                duration: "thisBattle",
                sourceInstanceId: "p0-c1",
              },
            ],
          },
        },
      },
      offers: {
        facts: {
          "p0-leader": { p: 7000 },
          "p1-leader": { p: 6000 },
        },
      },
    };

    const counterTab = tableSnapshot(withBattleBuff, m)!;
    expect(counterTab.snapshot.step.kind).toBe("counter");
    expect(counterTab.snapshot.players.p1.leader.power).toBe(5000);
    if (counterTab.snapshot.step.kind === "counter") {
      expect(counterTab.snapshot.step.counterPower).toBe(2000);
    }

    const effectDuringBattle: OplayState = {
      ...withBattleBuff,
      view: {
        ...withBattleBuff.view,
        pendingActivationCost: {
          player: 0,
          sourceInstanceId: "p0-c2",
          trashFromHand: 1,
        },
      },
    };
    const effectTab = tableSnapshot(effectDuringBattle, m)!;
    expect(effectTab.snapshot.step.kind).toBe("effect");
    expect(effectTab.snapshot.players.p1.leader.power).toBe(5000);
    const { state: imported } = importPosition(effectTab.snapshot);
    expect(
      imported.players.p1.leaderPowerModifiers.reduce(
        (s, x) => s + x.amount,
        5000,
      ),
    ).toBe(5000);
    expect(imported.phase).toBe("block");
    expect(imported.activeAttack?.counterPower).toBe(2000);
  });

  it.skipIf(!existsSync(modelPath))(
    "reconstructs OP17-048 Shiki's [On Your Opponent's Attack] target step onto the active attacker even alongside OP17-040 Newgate",
    async () => {
      const xebecDeck = "(Blue) Rocks.D.Xebec - Official Feature Deck";
      const m: OplayMatch = {
        seat: 0,
        ticket: {
          ...ticket(),
          human: {
            userId: "u",
            leader: "OP17-039",
            deck: list(xebecDeck),
            cards: [],
          },
        },
        cards: new Map(),
      };
      const base = mainState({ turnPlayer: 1, turnNumber: 12 });
      const costFrame: OplayState = {
        ...base,
        view: {
          ...base.view,
          turnPlayer: 1,
          turnNumber: 12,
          battle: {
            attackerInstanceId: "p1-c10",
            targetInstanceId: "p0-leader",
            step: "block",
          },
          pendingActivationCost: {
            player: 0,
            sourceInstanceId: "p0-c3",
            code: "OP17-048",
            abilityIndex: 1,
            trigger: "OnOpponentAttack",
            trashFromHand: 1,
          },
          players: {
            ...base.view.players,
            0: {
              ...base.view.players[0],
              life: [],
              hand: ["p0-c1", "p0-c2"],
              characters: ["p0-c3", "p0-c4"],
            },
            1: {
              ...base.view.players[1],
              characters: ["p1-c10", "p1-c11"],
            },
          },
          instances: {
            ...base.view.instances,
            "p0-leader": {
              ...base.view.instances["p0-leader"]!,
              code: "OP17-039",
              orientation: "rested",
            },
            "p1-leader": {
              ...base.view.instances["p1-leader"]!,
              code: "OP18-060",
            },
            "p0-c1": {
              ...base.view.instances["p0-c1"]!,
              code: "OP17-048",
              zone: "hand",
            },
            "p0-c2": {
              ...base.view.instances["p0-c2"]!,
              code: "OP17-058",
              zone: "hand",
            },
            "p0-c3": {
              ...base.view.instances["p0-c3"]!,
              code: "OP17-048",
              zone: "character",
              orientation: "rested",
              enteredTurn: 9,
            },
            "p0-c4": {
              ...base.view.instances["p0-c3"]!,
              instanceId: "p0-c4",
              code: "OP17-040",
              zone: "character",
              orientation: "rested",
              enteredTurn: 7,
            },
            "p1-c10": {
              ...base.view.instances["p1-c10"]!,
              code: "OP18-119",
              zone: "character",
              orientation: "rested",
              attachedDon: [],
              enteredTurn: 12,
              grantedKeywords: ["Rush"],
            },
            "p1-c11": {
              ...base.view.instances["p1-c10"]!,
              instanceId: "p1-c11",
              code: "OP18-088",
              zone: "character",
              orientation: "rested",
              attachedDon: [],
              enteredTurn: 10,
            },
          },
        },
        offers: {
          facts: {
            "p0-leader": { p: 5000 },
            "p0-c3": { p: 9000, c: 7 },
            "p0-c4": { p: 8000, c: 6 },
            "p1-c10": { p: 7000, c: 7, kw: ["Rush"] },
            "p1-c11": { p: 6000, c: 6 },
          },
        },
      };

      const decider = new Decider(modelPath);
      const costDec = await decider.decide(
        tableSnapshot(costFrame, m)!.snapshot,
      );
      expect(costDec.move).toEqual({ kind: "choose", cards: ["p0-c1"] });

      const paidId = "p0-c1";
      const targetFrame: OplayState = {
        ...costFrame,
        seq: costFrame.seq + 1,
        events: [
          { type: "CARD_TRASHED", player: 0, instanceId: paidId },
          {
            type: "EFFECT_ACTIVATED",
            instanceId: "p0-c3",
            code: "OP17-048",
            trigger: "OnOpponentAttack",
          },
        ],
        view: {
          ...costFrame.view,
          pendingActivationCost: null,
          pendingEffect: {
            player: 0,
            sourceInstanceId: "p0-c3",
            code: "OP17-048",
            abilityIndex: 1,
            legalTargets: ["p1-c11", "p1-c10"],
            min: 0,
            max: 1,
          },
          players: {
            ...costFrame.view.players,
            0: {
              ...costFrame.view.players[0],
              hand: ["p0-c2"],
              trash: [paidId],
            },
          },
          instances: {
            ...costFrame.view.instances,
            [paidId]: {
              ...costFrame.view.instances[paidId]!,
              zone: "trash",
            },
          },
        },
        offers: {
          ...costFrame.offers,
          decision: {
            effect: {
              offered: ["p1-c11", "p1-c10"],
              verbs: [{ k: "power", n: -3000 }],
            },
          },
        },
      };

      const targetSnap = tableSnapshot(targetFrame, m)!.snapshot;
      const targetDec = await decider.decide(targetSnap);
      expect(targetDec.summary.startsWith("evaluated target:")).toBe(false);
      expect(targetDec.summary.startsWith("guessed")).toBe(false);
      expect(targetDec.move).toEqual({ kind: "choose", cards: ["p1-c10"] });

      // Even a cold decider without prior `#inEffect` memory sees the active
      // battle in `importPosition` and debuffs the live attacker (`p1-c10`).
      const coldDec = await new Decider(modelPath).decide(targetSnap);
      expect(coldDec.move).toEqual({ kind: "choose", cards: ["p1-c10"] });
    },
  );

  it("never emits a silent zero/false/none decline intent when answering any of the 41 PendingKinds positively", () => {
    const base = mainState({ turnPlayer: 0 });
    const m = match();
    const payloads: Record<
      PendingKind,
      {
        value: Record<string, unknown>;
        move: Parameters<typeof oplayIntent>[0];
      }
    > = {
      pendingEffect: {
        value: { player: 0, legalTargets: ["p1-c10"], min: 0, max: 1 },
        move: { kind: "choose", cards: ["p1-c10"] },
      },
      pendingOrderChoice: {
        value: { player: 0, optionIds: [12, 13] },
        move: { kind: "choose", cards: [] },
      },
      pendingLifeTrigger: {
        value: { player: 0, lifeCardInstanceId: "p0-l0", hasTrigger: true },
        move: { kind: "trigger", activate: true },
      },
      pendingDeckLook: {
        value: {
          player: 0,
          lookedAtInstanceIds: ["p0-d0", "p0-d1"],
          candidateInstanceIds: ["p0-d0"],
          toHand: 1,
        },
        move: { kind: "choose", cards: ["p0-d0"] },
      },
      pendingDiscard: {
        value: { player: 0, amount: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingScry: {
        value: { player: 0, cards: ["p0-d0", "p0-d1"] },
        move: { kind: "choose", cards: ["p0-d0", "p0-d1"], position: "top" },
      },
      pendingVariableSelect: {
        value: { player: 0, candidates: ["p0-c3"] },
        move: { kind: "choose", cards: ["p0-c3"] },
      },
      pendingLifeScry: {
        value: {
          player: 0,
          selfTopInstanceId: "p0-l0",
          oppTopInstanceId: "p1-l0",
        },
        move: { kind: "choose", cards: ["p0-l0"], position: "bottom" },
      },
      pendingLifeReorder: {
        value: { player: 0, lifeInstanceIds: ["p0-l0", "p0-l1"], toDeckTop: 0 },
        move: { kind: "choose", cards: ["p0-l1", "p0-l0"] },
      },
      pendingDeckSearch: {
        value: { player: 0, candidateInstanceIds: ["p0-d0"], max: 1 },
        move: { kind: "choose", cards: ["p0-d0"] },
      },
      pendingTrashEventActivate: {
        value: { player: 0, options: ["p0-c1"], max: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingActivationCost: {
        value: { player: 0, sourceInstanceId: "p0-c2", trashFromHand: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingHandPlay: {
        value: { player: 0, handOptions: ["p0-c1"], max: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingModalChoice: {
        value: {
          player: 0,
          options: [
            { text: "A", available: true },
            { text: "B", available: true },
          ],
        },
        move: { kind: "choose", cards: [], modeIndex: 1 },
      },
      pendingCostGuess: {
        value: { player: 0 },
        move: { kind: "choose", cards: [], guess: 5 },
      },
      pendingLifePlacement: {
        value: { player: 0, instanceId: "p0-c1" },
        move: { kind: "choose", cards: [], position: "bottom" },
      },
      pendingHandToLife: {
        value: { player: 0, min: 1, max: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingLifeEndToHand: {
        value: { player: 0, required: false },
        move: { kind: "choose", cards: [], position: "bottom" },
      },
      pendingKOReplacement: {
        value: {
          player: 0,
          instanceId: "p0-c3",
          handOptions: ["p0-c1"],
          amount: 1,
        },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingRestReplacement: {
        value: { player: 0, restOptions: ["p0-c3"] },
        move: { kind: "choose", cards: ["p0-c3"] },
      },
      pendingDamageReplacement: {
        value: { player: 0, options: ["p0-c3"] },
        move: { kind: "choose", cards: ["p0-c3"] },
      },
      pendingOpponentBounce: {
        value: { player: 0, options: ["p0-c3"] },
        move: { kind: "choose", cards: ["p0-c3"] },
      },
      pendingOpponentDonChoice: {
        value: { player: 0, debuffAmount: 2000 },
        move: { kind: "choose", cards: ["p0-don0"], donPool: "active" },
      },
      pendingOpponentPlay: {
        value: { player: 0, handOptions: ["p0-c1"], max: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingStartGameStage: {
        value: { player: 0, options: ["p0-c1"], max: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingOpponentTrashToDeck: {
        value: { player: 0, options: ["p0-c1"], amount: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
      pendingStartOfTurn: {
        value: { player: 0 },
        move: { kind: "choose", cards: [] },
      },
      pendingConditionalReturn: {
        value: { player: 0, candidates: ["p0-c3"] },
        move: { kind: "choose", cards: ["p0-c3"] },
      },
      pendingDeckBottomOrder: {
        value: { player: 0, cards: ["p0-d0", "p0-d1"] },
        move: { kind: "choose", cards: ["p0-d1", "p0-d0"] },
      },
      pendingEffectPlayRoom: {
        value: { player: 0 },
        move: { kind: "choose", cards: ["p0-c3"] },
      },
      pendingDonChoice: {
        value: { player: 0, max: 2 },
        move: { kind: "choose", cards: [], count: 2 },
      },
      pendingMill: {
        value: { player: 0, count: 2 },
        move: { kind: "choose", cards: [] },
      },
      pendingLifeToHand: {
        value: { player: 0 },
        move: { kind: "choose", cards: [] },
      },
      pendingRevealLifePlay: {
        value: { player: 0 },
        move: { kind: "choose", cards: [] },
      },
      pendingOpponentReturnDon: {
        value: { player: 0 },
        move: { kind: "choose", cards: ["p0-don0"], donPool: "active" },
      },
      pendingSelfReturnDon: {
        value: { player: 0 },
        move: { kind: "choose", cards: ["p0-don2"], donPool: "rested" },
      },
      pendingDeckToLife: {
        value: { player: 0, max: 1 },
        move: { kind: "choose", cards: [], position: "top" },
      },
      pendingOpponentLifeToHand: {
        value: { player: 0, max: 1 },
        move: { kind: "choose", cards: [], position: "top" },
      },
      pendingOpponentAddDon: {
        value: { player: 0 },
        move: { kind: "choose", cards: [] },
      },
      pendingTrashLife: {
        value: { player: 0, max: 1 },
        move: { kind: "choose", cards: [], position: "top" },
      },
      pendingAttackTax: {
        value: { player: 0, count: 1 },
        move: { kind: "choose", cards: ["p0-c1"] },
      },
    };

    expect(Object.keys(payloads).sort()).toEqual([...PENDING_KINDS].sort());

    for (const pending of PENDING_KINDS) {
      const { value, move } = payloads[pending];
      const state: OplayState = {
        ...base,
        view: {
          ...base.view,
          [pending]: value,
        },
      };
      const decision = openDecision(state.view)!;
      expect(decision).toBeDefined();
      const out = oplayIntent(move, state, m, decision) as unknown as Record<
        string,
        unknown
      >;
      expect(out, `missing intent for ${pending}`).toBeDefined();
      expect(out.count, `${pending} emitted count=0`).not.toBe(0);
      expect(out.amount, `${pending} emitted amount=0`).not.toBe(0);
      expect(out.accept, `${pending} emitted accept=false`).not.toBe(false);
      expect(out.activate, `${pending} emitted activate=false`).not.toBe(false);
      expect(out.pay, `${pending} emitted pay=false`).not.toBe(false);
      expect(out.use, `${pending} emitted use=false`).not.toBe(false);
      expect(out.returnDon, `${pending} emitted returnDon=false`).not.toBe(
        false,
      );
      expect(out.choice, `${pending} emitted choice=none`).not.toBe("none");
      expect(out.pile, `${pending} emitted pile=none`).not.toBe("none");
      for (const arrKey of [
        "targetInstanceIds",
        "chosenInstanceIds",
        "cardInstanceIds",
        "returnInstanceIds",
      ]) {
        if (pending !== "pendingScry" && Array.isArray(out[arrKey])) {
          expect(
            (out[arrKey] as unknown[]).length,
            `${pending} emitted empty ${arrKey}`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });

  it("splits defender thisBattle counter buffs on opponent-turn mid-battle effect steps and keeps OP16-055 at 6000", () => {
    const base = mainState({
      turnPlayer: 1,
      turnNumber: 8,
      battle: {
        attackerInstanceId: "p1-leader",
        targetInstanceId: "p0-leader",
        step: "block",
      },
      pendingReactionChoice: {
        player: 0,
        sourceInstanceId: "p0-c3",
      },
    });
    base.view.instances["p0-leader"]!.powerModifiers = [
      {
        amount: 3000,
        duration: "thisBattle",
        sourceInstanceId: "p0-c3",
      },
    ];
    base.offers = {
      facts: {
        "p0-leader": { p: 8000 },
        "p1-leader": { p: 5000 },
      },
    };
    const midBattleEffect = tableSnapshot(base, match())!;
    const importedEffect = importPosition(midBattleEffect.snapshot);
    expect(importedEffect.state.activeAttack?.counterPower).toBe(3000);
    expect(
      importedEffect.state.players.p1.leaderPowerModifiers.reduce(
        (sum, mod) => sum + mod.amount,
        0,
      ),
    ).toBe(0);

    const mr2State = mainState({
      turnPlayer: 1,
      turnNumber: 6,
      battle: {
        attackerInstanceId: "p1-c10",
        targetInstanceId: "p0-c3",
        step: "counter",
      },
    });
    mr2State.view.instances["p0-c3"]!.orientation = "rested";
    mr2State.view.instances["p1-c10"] = instance(
      "p1-c10",
      "OP16-055",
      "character",
      {
        orientation: "rested",
        attachedDon: ["p1-don0"],
        enteredTurn: 2,
        powerModifiers: [
          {
            amount: 5000,
            duration: "thisTurn",
            baseOverride: true,
            sourceInstanceId: "p1-c10",
          },
        ],
      },
    );
    mr2State.offers = {
      facts: {
        "p0-leader": { p: 5000 },
        "p0-c3": { p: 6000, c: 4 },
        "p1-leader": { p: 5000 },
        "p1-c10": { p: 6000, c: 2 },
      },
    };
    const mr2Snap = tableSnapshot(mr2State, match())!;
    const importedMr2 = importPosition(mr2Snap.snapshot);
    const mr2Board = importedMr2.state.players.p2.board.find(
      (c) => c.cardNumber === "OP16-055",
    );
    expect(mr2Board).toBeDefined();
    expect(importedMr2.state.activeAttack?.battleAttackBonus).toBe(0);
  });

  it("emits prompt 'play-room' with playRoomCard for pendingEffectPlayRoom", () => {
    const playRoomState = mainState({
      turnPlayer: 0,
      turnNumber: 11,
      pendingEffectPlayRoom: {
        player: 0,
        instanceId: "p0-c21",
        rested: false,
        effectSourceInstanceId: "p0-c3",
      },
    });
    playRoomState.view.instances["p0-c21"] = instance(
      "p0-c21",
      "OP17-048",
      "hand",
    );
    playRoomState.view.players["0"].hand.push("p0-c21");
    const snap = tableSnapshot(playRoomState, match())!;
    expect(snap.snapshot.step).toMatchObject({
      kind: "effect",
      prompt: "play-room",
      source: "p0-c3",
      candidates: playRoomState.view.players["0"].characters,
      playRoomCard: { id: "p0-c21", cardNumber: "OP17-048" },
    });
  });
});
