import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  battleAttackPower,
  currentPower,
  getLegalActions,
  observe,
} from "@one-piece-sim/engine-core";
import { deckManifests } from "@one-piece-sim/decks";
import {
  engineCardNumber,
  importPosition,
} from "../tools/table-bridge/position.js";
import { Decider, simMove } from "../tools/table-bridge/decide.js";
import type { SimSide, TableSnapshot } from "../tools/table-bridge/snapshot.js";

const LUFFY = "(Red) Monkey.D.Luffy - Starter Deck 31";
const ZORO = "(Green) Roronoa Zoro - Starter Deck 32";

function list(deckId: string): string[] {
  return Object.entries(deckManifests[deckId]!.cards).flatMap(
    ([card, copies]) => Array<string>(copies).fill(card),
  );
}

function side(deckId: string, overrides: Partial<SimSide>): SimSide {
  return {
    deckList: list(deckId),
    leader: {
      id: `${deckId}-leader`,
      cardNumber: deckManifests[deckId]!.leader,
      rested: false,
      don: 0,
    },
    hand: 5,
    characters: [],
    stage: null,
    trash: [],
    life: 5,
    deckCount: 40,
    don: { active: 0, rested: 0 },
    ...overrides,
  };
}

function luffyMain(): TableSnapshot {
  return {
    version: 1,
    turn: 3,
    turnPlayer: "p1",
    seat: "p1",
    step: { kind: "main" },
    players: {
      p1: side(LUFFY, {
        hand: [
          { id: "h1", cardNumber: "ST31-003" },
          { id: "h2", cardNumber: "OP11-009" },
          { id: "h3", cardNumber: "P-101" },
          { id: "h4", cardNumber: "OP04-016" },
          { id: "h5", cardNumber: "ST23-004" },
        ],
        characters: [
          {
            id: "c1",
            cardNumber: "ST31-002",
            rested: false,
            don: 0,
          },
        ],
        deckCount: 38,
        don: { active: 3, rested: 0 },
      }),
      p2: side(ZORO, {
        hand: 6,
        characters: [
          {
            id: "z1",
            cardNumber: "ST32-004",
            rested: true,
            don: 1,
            power: 7000,
          },
        ],
        deckCount: 38,
        don: { active: 0, rested: 1 },
      }),
    },
  };
}

describe("OPTCGSim bridge position import", () => {
  it("places every zone the snapshot names, on the snapshot's turn and seat", () => {
    const { state, simIds } = importPosition(luffyMain());
    expect(state.turn).toBe(3);
    expect(state.phase).toBe("main");
    expect(state.activePlayer).toBe("p1");
    const luffy = state.players.p1;
    expect(luffy.hand.map((card) => card.cardNumber)).toEqual([
      "ST31-003",
      "OP11-009",
      "P-101",
      "OP04-016",
      "ST23-004",
    ]);
    expect(luffy.board.map((card) => card.cardNumber)).toEqual(["ST31-002"]);
    expect(luffy.activeDon).toHaveLength(3);
    expect(luffy.life).toHaveLength(5);
    expect(luffy.deck).toHaveLength(38);
    expect(state.players.p2.hand).toHaveLength(6);
    expect(simIds.get(luffy.board[0]!.instanceId)).toBe("c1");
    expect(simIds.get("p1-leader")).toBe(`${LUFFY}-leader`);
  });

  it("carries a power the sim shows but the engine cannot derive", () => {
    const { state } = importPosition(luffyMain());
    const zoroCharacter = state.players.p2.board[0]!;
    expect(zoroCharacter.attachedDon).toHaveLength(1);
    expect(currentPower(state, "p2", zoroCharacter.instanceId, false)).toBe(
      7000,
    );
  });

  it("offers the Character from an earlier turn an attack, and the hand to play", () => {
    const { state, simIds } = importPosition(luffyMain());
    const actions = getLegalActions(state, "p1");
    const moves = actions.map((action) => simMove(action, simIds, state.phase));
    expect(moves).toContainEqual(
      expect.objectContaining({ kind: "attack", attacker: "c1" }),
    );
    expect(moves).toContainEqual({ kind: "play", card: "h1" });
    expect(moves).toContainEqual({ kind: "end-turn" });
  });

  it("poses a block with the attack the snapshot describes", () => {
    const snapshot = luffyMain();
    snapshot.seat = "p2";
    snapshot.players.p2.characters.push({
      id: "z2",
      cardNumber: "ST32-002",
      rested: false,
      don: 0,
    });
    snapshot.step = {
      kind: "block",
      attacker: "c1",
      target: `${ZORO}-leader`,
      attackPower: 6000,
    };
    const { state, simIds } = importPosition(snapshot);
    expect(state.phase).toBe("block");
    expect(state.activePlayer).toBe("p2");
    const moves = getLegalActions(state, "p2").map((action) =>
      simMove(action, simIds, state.phase),
    );
    expect(moves).toContainEqual({ kind: "no-block" });
  });

  it("imports an opponent Leader that has only a build or no catalog manifest", () => {
    for (const oppLeader of ["ST10-002", "OP11-040"]) {
      const snapshot = luffyMain();
      delete snapshot.players.p2.deckList;
      snapshot.players.p2.leader = {
        id: "opp-leader",
        cardNumber: oppLeader,
        rested: false,
        don: 0,
      };
      const { state } = importPosition(snapshot);
      expect(observe(state, "p1").opponent.leader.cardNumber).toBe(oppLeader);
      expect(state.players.p2.deck.length).toBeGreaterThan(0);
    }
  });

  it("preserves explicit keyword expiries across turns when importing a position", () => {
    const snapshot = luffyMain();
    snapshot.turn = 4;
    snapshot.players.p1.characters = [
      {
        id: "c-blk",
        cardNumber: "ST31-002",
        rested: false,
        don: 0,
        keywords: ["Blocker"],
        keywordExpiries: { Blocker: 6 },
      },
    ];
    const { state } = importPosition(snapshot);
    expect(state.players.p1.board[0]?.blockerUntilTurn).toBe(6);
  });

  it("shifts modifier expiries when extra turns advance the engine turn past snapshot.turn", () => {
    const snapshot = luffyMain();
    snapshot.turn = 12;
    snapshot.first = "p1";
    snapshot.turnPlayer = "p1";
    snapshot.players.p2.characters = [
      {
        id: "opp-c1",
        cardNumber: "ST32-002",
        rested: true,
        don: 0,
        powerModifiers: [{ amount: 2000, expiresAtTurn: 12 }],
        keywords: ["Blocker"],
        keywordExpiries: { Blocker: 12 },
      },
    ];
    const { state } = importPosition(snapshot);
    expect(state.turn).toBe(13);
    expect(state.players.p2.board[0]?.powerModifiers?.[0]?.expiresAtTurn).toBe(
      13,
    );
    expect(state.players.p2.board[0]?.blockerUntilTurn).toBe(13);
    expect(() => getLegalActions(state, "p1")).not.toThrow();
  });
});

describe("OPTCGSim card ids", () => {
  it("reads an alternate printing as its base card", () => {
    expect(engineCardNumber("op11-009_p1")).toBe("OP11-009");
  });

  it("names a card the engine does not know, so the seat can hand it back", () => {
    expect(() => engineCardNumber("ZZ99-999")).toThrow(/ZZ99-999/);
  });

  it("names every unknown card on the table, and whose deck it is in", () => {
    const snapshot = luffyMain();
    snapshot.players.p1.deckList!.push("ZZ99-001", "ZZ99-001");
    snapshot.players.p2.trash.push({ id: "t1", cardNumber: "ZZ99-002" });
    expect(() => importPosition(snapshot)).toThrow(
      "cards this engine does not know: the AI's deck has ZZ99-001; the other deck has ZZ99-002",
    );
  });
});

const modelPath = join(process.cwd(), "packages/web/src/scorer-model.json");

describe.skipIf(!existsSync(modelPath))("OPTCGSim bridge decision", () => {
  it("answers with a move that names the sim's own cards", async () => {
    const decision = await new Decider(modelPath).decide(luffyMain());
    const names = new Set([
      "c1",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      `${LUFFY}-leader`,
      `${ZORO}-leader`,
      "z1",
    ]);
    const move = decision.move as Record<string, string>;
    for (const key of ["card", "target", "attacker", "blocker"]) {
      if (move[key] !== undefined) expect(names).toContain(move[key]);
    }
    expect(decision.move.kind).not.toBe("defer");
    expect(decision.offered.length).toBeGreaterThan(1);
  });

  it("answers an effect it cannot replay with the strongest opposing target", async () => {
    const snapshot = luffyMain();
    snapshot.players.p2.characters.push({
      id: "z2",
      cardNumber: "ST32-002",
      rested: false,
      don: 0,
      power: 3000,
    });
    snapshot.step = {
      kind: "effect",
      source: "h1",
      candidates: ["z2", "z1"],
      revealed: [],
      remaining: 1,
    };
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move).toEqual({ kind: "choose", cards: ["z1"] });
  });

  it("targets the battle defender on a defensive battle-power effect", async () => {
    const snapshot = luffyMain();
    snapshot.turn = 4;
    snapshot.turnPlayer = "p2";
    snapshot.step = {
      kind: "effect",
      source: "e1",
      sourceCard: "OP17-056",
      prompt: "target",
      candidates: [`${LUFFY}-leader`, "c1"],
      revealed: [],
      remaining: 1,
      min: 0,
      optional: true,
      battle: {
        attacker: `${ZORO}-leader`,
        target: `${LUFFY}-leader`,
        attackPower: 6000,
      },
      verbs: [{ kind: "power", amount: 2000 }],
    };
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move).toEqual({
      kind: "choose",
      cards: [`${LUFFY}-leader`],
    });
  });

  it("blocks a 0-Life lethal attack when hand holds zero reachable Counter", async () => {
    const snapshot = luffyMain();
    snapshot.turn = 4;
    snapshot.turnPlayer = "p2";
    snapshot.players.p1.life = 0;
    snapshot.players.p1.don = { active: 0, rested: 4 };
    snapshot.players.p1.hand = [
      { id: "h1", cardNumber: "OP17-046" },
      { id: "h2", cardNumber: "OP17-048" },
      { id: "h3", cardNumber: "OP17-049" },
    ];
    snapshot.players.p1.characters = [
      {
        id: "blk1",
        cardNumber: "OP17-046",
        rested: false,
        don: 0,
      },
    ];
    snapshot.step = {
      kind: "block",
      attacker: `${ZORO}-leader`,
      target: `${LUFFY}-leader`,
      attackPower: 6000,
    };
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move).toEqual({ kind: "block", blocker: "blk1" });
  });

  it("never declines an already-paid hostile power debuff when an opposing target exists", async () => {
    const snapshot = luffyMain();
    snapshot.turn = 6;
    snapshot.turnPlayer = "p2";
    snapshot.players.p1.characters = [
      {
        id: "shiki1",
        cardNumber: "OP17-048",
        rested: false,
        don: 0,
        power: 8000,
      },
    ];
    snapshot.players.p1.hand = [{ id: "h1", cardNumber: "OP17-046" }];
    snapshot.players.p2.characters = [
      {
        id: "z1",
        cardNumber: "ST32-002",
        rested: true,
        don: 0,
        power: 5000,
      },
      {
        id: "z2",
        cardNumber: "ST32-003",
        rested: false,
        don: 0,
        power: 6000,
      },
    ];
    snapshot.step = {
      kind: "effect",
      source: "shiki1",
      sourceCard: "OP17-048",
      prompt: "target",
      candidates: ["z1", "z2"],
      revealed: [],
      remaining: 1,
      min: 0,
      optional: true,
      battle: {
        attacker: "z1",
        target: `${LUFFY}-leader`,
        attackPower: 5000,
      },
      verbs: [{ kind: "power", amount: -3000 }],
    };
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move.kind).toBe("choose");
    if (decision.move.kind === "choose") {
      expect(decision.move.cards.length).toBe(1);
      expect(["z1", "z2"]).toContain(decision.move.cards[0]);
    }
  });

  it("replays opponent [On Play] prompts like OP17-049 Linlin through the engine policy", async () => {
    const snapshot = luffyMain();
    snapshot.turn = 10;
    snapshot.turnPlayer = "p2";
    snapshot.players.p1.life = 3;
    snapshot.players.p1.hand = [
      { id: "h1", cardNumber: "ST31-002" },
      { id: "h2", cardNumber: "ST31-003" },
      { id: "h3", cardNumber: "ST31-004" },
    ];
    snapshot.players.p2.characters = [
      {
        id: "opp-linlin",
        cardNumber: "OP17-049",
        rested: false,
        don: 0,
        playedThisTurn: true,
      },
    ];
    snapshot.step = {
      kind: "effect",
      source: "opp-linlin",
      sourceCard: "OP17-049",
      prompt: "mode",
      candidates: [],
      revealed: [],
      remaining: 1,
      modes: [
        { text: "Trash 1 card from your Life.", available: true },
        { text: "You discard 2 from your hand.", available: true },
      ],
    };
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move.kind).toBe("choose");
    if (decision.move.kind === "choose") {
      expect([0, 1]).toContain(decision.move.modeIndex);
      expect(decision.summary).not.toContain("evaluated mode:");
    }
  });

  it("does not pay a defensive pump into a battle the table has already stopped with counter power", async () => {
    // OPlayTCG match f613453e frame 178: snapshot Leader reads 5000 because tableSnapshot subtracts step.battle.counterPower.
    const snapshot = JSON.parse(
      `{"version":1,"turn":10,"turnPlayer":"p1","seat":"p2","step":{"kind":"effect","source":"p1-c10","sourceCard":"OP17-048","candidates":["p1-c13","p1-c29","p1-c39","p1-c35","p1-c31","p1-c1"],"revealed":[],"remaining":1,"min":1,"optional":true,"prompt":"cost","battle":{"attacker":"p0-c42","target":"p1-leader","attackPower":6000,"counterPower":3000}},"first":"p2","players":{"p1":{"leader":{"id":"p0-leader","cardNumber":"ST30-001","rested":true,"don":0,"power":6000},"hand":[{"id":"p0-c26","cardNumber":"OP12-018"},{"id":"p0-c16","cardNumber":"OP04-016"},{"id":"p0-c40","cardNumber":"EB02-021"},{"id":"p0-c32","cardNumber":"EB02-021"},{"id":"p0-c14","cardNumber":"OP12-037"},{"id":"p0-c39","cardNumber":"OP12-015"}],"characters":[{"id":"p0-c15","cardNumber":"OP12-015","rested":false,"don":1,"power":5000,"cost":4,"cannotBlock":true},{"id":"p0-c42","cardNumber":"ST30-012","rested":true,"don":0,"power":6000,"cost":4,"cannotBlock":true},{"id":"p0-c27","cardNumber":"OP12-015","rested":false,"don":0,"power":4000,"cost":4,"cannotBlock":true},{"id":"p0-c20","cardNumber":"EB02-017","rested":false,"don":0,"power":2000,"cost":1,"cannotBlock":true}],"stage":{"id":"p0-c21","cardNumber":"ST31-005","rested":false},"trash":[{"id":"p0-c7","cardNumber":"OP18-038"},{"id":"p0-c10","cardNumber":"OP18-038"},{"id":"p0-c12","cardNumber":"ST31-001"},{"id":"p0-c22","cardNumber":"ST31-001"},{"id":"p0-c45","cardNumber":"PRB02-005"},{"id":"p0-c23","cardNumber":"OP01-016"},{"id":"p0-c36","cardNumber":"OP01-016"},{"id":"p0-c3","cardNumber":"OP18-038"},{"id":"p0-c13","cardNumber":"OP17-017"},{"id":"p0-c5","cardNumber":"OP17-017"}],"life":0,"knownDeckTop":{"id":"p0-c30","cardNumber":"ST30-012"},"deckCount":29,"don":{"active":9,"rested":0}},"p2":{"deckList":["EB05-028","EB05-028","OP08-051","OP08-051","OP17-040","OP17-040","OP17-040","OP17-040","OP17-042","OP17-042","OP17-042","OP17-044","OP17-045","OP17-045","OP17-045","OP17-045","OP17-046","OP17-046","OP17-046","OP17-046","OP17-048","OP17-048","OP17-048","OP17-048","OP17-049","OP17-049","OP17-049","OP17-049","OP17-050","OP17-050","OP17-052","OP17-052","OP17-052","OP17-052","OP17-054","OP17-054","OP17-054","OP17-054","OP17-055","OP17-055","OP17-055","OP17-055","OP17-056","OP17-056","OP17-056","OP17-056","OP17-118","OP17-118","OP17-118","OP17-118"],"leader":{"id":"p1-leader","cardNumber":"OP17-039","rested":true,"don":2,"power":5000},"hand":[{"id":"p1-c13","cardNumber":"OP08-051"},{"id":"p1-c29","cardNumber":"OP08-051"},{"id":"p1-c39","cardNumber":"OP17-118"},{"id":"p1-c35","cardNumber":"OP17-118"},{"id":"p1-c31","cardNumber":"OP17-056"},{"id":"p1-c1","cardNumber":"OP17-048"}],"characters":[{"id":"p1-c42","cardNumber":"OP17-045","rested":false,"don":0,"power":4000,"cost":2,"cannotBlock":true},{"id":"p1-c34","cardNumber":"OP17-049","rested":true,"don":0,"power":7000,"cost":5,"cannotBlock":true},{"id":"p1-c14","cardNumber":"OP17-040","rested":true,"don":0,"power":8000,"cost":6,"activatedThisTurn":true,"cannotBlock":true},{"id":"p1-c10","cardNumber":"OP17-048","rested":true,"don":0,"power":9000,"cost":7,"cannotBlock":true}],"stage":null,"trash":[{"id":"p1-c15","cardNumber":"OP17-044"},{"id":"p1-c9","cardNumber":"OP17-052"},{"id":"p1-c32","cardNumber":"OP17-056"},{"id":"p1-c5","cardNumber":"OP17-050"},{"id":"p1-c44","cardNumber":"OP17-055"},{"id":"p1-c23","cardNumber":"OP17-040"},{"id":"p1-c6","cardNumber":"OP17-040"},{"id":"p1-c21","cardNumber":"OP17-054"},{"id":"p1-c41","cardNumber":"OP17-049"},{"id":"p1-c17","cardNumber":"OP17-055"},{"id":"p1-c3","cardNumber":"OP17-048"},{"id":"p1-c27","cardNumber":"OP17-046"},{"id":"p1-c30","cardNumber":"OP17-046"},{"id":"p1-c24","cardNumber":"OP17-118"},{"id":"p1-c22","cardNumber":"OP17-045"}],"life":1,"faceUpLife":[{"index":0,"card":{"id":"p1-c38","cardNumber":"OP17-044"}}],"knownDeckTop":{"id":"p1-c4","cardNumber":"OP17-042"},"deckCount":24,"don":{"active":0,"rested":7},"handTrashedThisTurn":true}}}`,
    ) as TableSnapshot;
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move).toEqual({ kind: "choose", cards: [], decline: true });
    expect(decision.summary).toContain("Shiki");
  });

  it("declines a 0-candidate search prompt without leaking bottom-deck order cards", async () => {
    const snapshot = luffyMain();
    snapshot.step = {
      kind: "effect",
      source: "p1-c1",
      sourceCard: "OP17-109",
      prompt: "search",
      candidates: [],
      revealed: [
        { id: "d1", cardNumber: "ST31-002" },
        { id: "d2", cardNumber: "ST31-003" },
      ],
      remaining: 1,
      min: 0,
      optional: true,
    };
    const decision = await new Decider(modelPath).decide(snapshot);
    expect(decision.move).toEqual({
      kind: "choose",
      cards: [],
      decline: true,
    });
    expect(decision.summary).toBe("no legal targets");
  });

  it("evaluates damage replacement and rested-DON count prompts without falling back to guess", async () => {
    const decider = new Decider(modelPath);

    const dmg = luffyMain();
    dmg.turn = 6;
    dmg.turnPlayer = "p2";
    dmg.players.p1.life = 0;
    dmg.players.p1.characters = [
      {
        id: "gloriosa",
        cardNumber: "EB05-052",
        rested: false,
        don: 0,
      },
    ];
    dmg.step = {
      kind: "effect",
      source: "gloriosa",
      sourceCard: "EB05-052",
      prompt: "target",
      candidates: ["gloriosa"],
      revealed: [],
      remaining: 1,
      min: 0,
      optional: true,
      verbs: [{ kind: "damageReplacement" }],
    };
    const dmgDecision = await decider.decide(dmg);
    expect(dmgDecision.summary).not.toContain("guessed");
    expect(dmgDecision.move).toEqual({
      kind: "choose",
      cards: ["gloriosa"],
    });

    const donCount = luffyMain();
    donCount.players.p1.don = { active: 2, rested: 3 };
    donCount.players.p1.characters = [
      {
        id: "c1",
        cardNumber: "ST31-002",
        rested: false,
        don: 0,
      },
    ];
    donCount.step = {
      kind: "effect",
      source: `${LUFFY}-leader`,
      sourceCard: "ST21-001",
      prompt: "don-count",
      candidates: ["c1"],
      revealed: [],
      remaining: 2,
      min: 0,
      optional: true,
      verbs: [{ kind: "giveDon", amount: 2 }],
    };
    const donDecision = await decider.decide(donCount);
    expect(donDecision.summary).not.toContain("guessed");
    expect(donDecision.move.kind).toBe("choose");
    if (donDecision.move.kind === "choose") {
      expect(typeof donDecision.move.count).toBe("number");
    }
  });

  it("evaluates Life placement position prompts and prefers active targets on rest effects without falling back to guess", async () => {
    const decider = new Decider(modelPath);

    const posSnap = luffyMain();
    posSnap.players.p1.hand = [
      { id: "cp1", cardNumber: "OP18-100" },
      { id: "cp2", cardNumber: "OP18-109" },
    ];
    posSnap.step = {
      kind: "effect",
      source: "kalifa-board",
      sourceCard: "OP18-100",
      prompt: "position",
      candidates: ["cp2"],
      revealed: [],
      remaining: 1,
      min: 1,
      optional: false,
    };
    const posDecision = await decider.decide(posSnap);
    expect(posDecision.summary).not.toContain("guessed");
    expect(posDecision.move.kind).toBe("choose");
    if (posDecision.move.kind === "choose") {
      expect(["top", "bottom"]).toContain(posDecision.move.position);
    }

    const restSnap = luffyMain();
    restSnap.players.p2.leader.rested = true;
    restSnap.players.p2.characters = [
      {
        id: "active-enemy",
        cardNumber: "ST32-004",
        rested: false,
        don: 0,
        power: 5000,
      },
    ];
    restSnap.step = {
      kind: "effect",
      source: "kalifa-trig",
      sourceCard: "OP18-100",
      prompt: "target",
      candidates: [restSnap.players.p2.leader.id, "active-enemy"],
      revealed: [],
      remaining: 1,
      min: 0,
      optional: true,
      verbs: [{ kind: "rest" }],
    };
    const restDecision = await decider.decide(restSnap);
    expect(restDecision.summary).not.toContain("guessed");
    expect(restDecision.move).toEqual({
      kind: "choose",
      cards: ["active-enemy"],
    });
  });

  it("keeps #inEffect intact across OP18-105 Spandam's delegated [Trigger] handoff to OP18-100 Kalifa", async () => {
    const decider = new Decider(modelPath);
    const base = luffyMain();
    base.turn = 4;
    base.turnPlayer = "p2";
    base.seat = "p1";
    base.players.p1.leader.cardNumber = "OP18-079";
    base.players.p1.deckList = Array<string>(40)
      .fill("OP18-109")
      .concat(
        Array<string>(5).fill("OP18-100"),
        Array<string>(5).fill("OP18-105"),
      );
    base.players.p1.hand = [{ id: "h-kalifa", cardNumber: "OP18-100" }];
    base.players.p1.trash = [];
    base.players.p2.leader.rested = true;
    base.players.p2.characters = [
      {
        id: "opp-active",
        cardNumber: "ST32-002",
        rested: false,
        don: 0,
        power: 4000,
      },
    ];

    const trigSnap: TableSnapshot = {
      ...base,
      step: {
        kind: "trigger",
        card: { id: "life-spandam", cardNumber: "OP18-105" },
      },
    };
    const trigDec = await decider.decide(trigSnap);
    if (trigDec.move.kind === "trigger" && trigDec.move.activate) {
      const pickCpSnap: TableSnapshot = {
        ...base,
        step: {
          kind: "effect",
          source: "life-spandam",
          sourceCard: "OP18-105",
          prompt: "target",
          candidates: ["h-kalifa"],
          revealed: [],
          remaining: 1,
          min: 0,
          optional: true,
        },
      };
      const cpDec = await decider.decide(pickCpSnap);
      if (cpDec.move.kind === "choose" && cpDec.move.cards[0] === "h-kalifa") {
        const kalifaTargetSnap: TableSnapshot = {
          ...base,
          players: {
            ...base.players,
            p1: {
              ...base.players.p1,
              hand: [],
              trash: [{ id: "h-kalifa", cardNumber: "OP18-100" }],
            },
          },
          step: {
            kind: "effect",
            source: "h-kalifa",
            sourceCard: "OP18-100",
            prompt: "target",
            candidates: [base.players.p2.leader.id, "opp-active"],
            revealed: [],
            remaining: 1,
            min: 0,
            optional: true,
            verbs: [{ kind: "rest" }],
          },
        };
        const delegatedDec = await decider.decide(kalifaTargetSnap);
        expect(delegatedDec.summary).not.toContain("guessed");
        expect(delegatedDec.summary).not.toContain("evaluated target");
      }
    }
  });

  it("does not double-count OP16-055's attacking base-power copy during block or counter import", () => {
    for (const withOverride of [false, true]) {
      const base = luffyMain();
      base.turn = 6;
      base.turnPlayer = "p2";
      base.seat = "p1";
      base.players.p1.characters = [
        {
          id: "p1-stussy",
          cardNumber: "OP17-054",
          rested: true,
          don: 0,
          power: 5000,
        },
      ];
      base.players.p2.characters = [
        {
          id: "p2-mr2",
          cardNumber: "OP16-055",
          rested: true,
          don: 1,
          power: 6000,
          ...(withOverride
            ? { basePowerOverrides: [{ value: 5000, expiresAtTurn: 6 }] }
            : {}),
        },
      ];
      const snap: TableSnapshot = {
        ...base,
        step: {
          kind: "counter",
          attacker: "p2-mr2",
          target: "p1-stussy",
          attackPower: 6000,
        },
      };
      const { state } = importPosition(snap);
      const obs = observe(state, "p1");
      const mr2 = obs.opponent.board.find((c) => c.cardNumber === "OP16-055");
      expect(mr2?.currentPower).toBe(6000);
      expect(battleAttackPower(state)).toBe(6000);
    }
  });

  it("evaluates pending play-room choices by value instead of falling back to guess", async () => {
    const decider = new Decider(modelPath);
    const snap = luffyMain();
    snap.turn = 11;
    snap.players.p1.hand = [{ id: "h-shiki", cardNumber: "ST31-004" }];
    snap.players.p1.characters = [
      { id: "c1", cardNumber: "ST31-002", rested: false, don: 0, power: 2000 },
      { id: "c2", cardNumber: "ST31-003", rested: false, don: 0, power: 4000 },
      { id: "c3", cardNumber: "ST31-004", rested: false, don: 0, power: 6000 },
      { id: "c4", cardNumber: "ST31-001", rested: false, don: 0, power: 8000 },
      { id: "c5", cardNumber: "OP11-009", rested: false, don: 0, power: 5000 },
    ];
    snap.step = {
      kind: "effect",
      source: "c5",
      sourceCard: "OP11-009",
      prompt: "play-room",
      candidates: ["c1", "c2", "c3", "c4", "c5"],
      revealed: [],
      remaining: 1,
      min: 1,
      optional: false,
      playRoomCard: { id: "h-shiki", cardNumber: "ST31-004" },
    };
    const dec = await decider.decide(snap);
    expect(dec.summary).toMatch(/^evaluated play-room:/);
    expect(dec.summary).not.toContain("guessed");
    expect(dec.move.kind).toBe("choose");
    if (dec.move.kind === "choose") {
      expect(["c1", "c2", "c3", "c4", "c5"]).toContain(dec.move.cards[0]);
    }
  });
});
