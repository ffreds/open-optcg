import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { describe, expect, it } from "vitest";
import { cardRegistry } from "@one-piece-sim/cards";
import {
  backfillHandOnlyView,
  extractKnownCodes,
  padDeckTo50,
  parseWireLog,
  summarizeOppTurns,
} from "../ml/bridge/harvest-match-replays.js";
import type { OplayView } from "../tools/oplaytcg/protocol.js";
import {
  SNAPSHOT_VERSION,
  type TableSnapshot,
} from "../tools/table-bridge/snapshot.js";

function makeMinimalView(): OplayView {
  return {
    turnPlayer: 0,
    turnNumber: 3,
    phase: "main",
    firstPlayer: 0,
    result: { kind: "ongoing" },
    players: {
      "0": {
        id: 0,
        leaderInstanceId: "p0-leader",
        deck: ["p0-c10"],
        hand: ["p0-c1", "p0-c2"],
        characters: [],
        stage: null,
        trash: [],
        life: ["p0-c20"],
        donDeck: 7,
        costArea: ["p0-don0", "p0-don1"],
      },
      "1": {
        id: 1,
        leaderInstanceId: "p1-leader",
        deck: ["p1-c10"],
        hand: ["p1-c1"],
        characters: ["p1-c5"],
        stage: null,
        trash: [],
        life: ["p1-c20"],
        donDeck: 8,
        costArea: ["p1-don0"],
      },
    },
    instances: {
      "p0-leader": {
        instanceId: "p0-leader",
        code: "OP18-001",
        owner: 0,
        zone: "leader",
        orientation: "active",
        attachedDon: [],
      },
      "p0-c1": {
        instanceId: "p0-c1",
        code: "hidden",
        owner: 0,
        zone: "hand",
        orientation: "active",
        attachedDon: [],
      },
      "p0-c2": {
        instanceId: "p0-c2",
        code: "hidden",
        owner: 0,
        zone: "hand",
        orientation: "active",
        attachedDon: [],
      },
      "p0-c10": {
        instanceId: "p0-c10",
        code: "hidden",
        owner: 0,
        zone: "deck",
        orientation: "active",
        attachedDon: [],
      },
      "p0-c20": {
        instanceId: "p0-c20",
        code: "hidden",
        owner: 0,
        zone: "life",
        orientation: "active",
        attachedDon: [],
      },
      "p0-don0": {
        instanceId: "p0-don0",
        code: "DON",
        owner: 0,
        zone: "costArea",
        orientation: "active",
        attachedDon: [],
      },
      "p0-don1": {
        instanceId: "p0-don1",
        code: "DON",
        owner: 0,
        zone: "costArea",
        orientation: "active",
        attachedDon: [],
      },
      "p1-leader": {
        instanceId: "p1-leader",
        code: "OP18-079",
        owner: 1,
        zone: "leader",
        orientation: "active",
        attachedDon: [],
      },
      "p1-c1": {
        instanceId: "p1-c1",
        code: "hidden",
        owner: 1,
        zone: "hand",
        orientation: "active",
        attachedDon: [],
      },
      "p1-c5": {
        instanceId: "p1-c5",
        code: "OP18-099",
        owner: 1,
        zone: "characters",
        orientation: "active",
        attachedDon: [],
      },
      "p1-c10": {
        instanceId: "p1-c10",
        code: "hidden",
        owner: 1,
        zone: "deck",
        orientation: "active",
        attachedDon: [],
      },
      "p1-c20": {
        instanceId: "p1-c20",
        code: "hidden",
        owner: 1,
        zone: "life",
        orientation: "active",
        attachedDon: [],
      },
      "p1-don0": {
        instanceId: "p1-don0",
        code: "DON",
        owner: 1,
        zone: "costArea",
        orientation: "active",
        attachedDon: [],
      },
    },
  } as unknown as OplayView;
}

describe("match replay flywheel", () => {
  it("backfills only the target seat's current hand and never leaks deck, life, or opponent hand", () => {
    const view = makeMinimalView();
    const laterView = structuredClone(view);
    laterView.instances["p0-c1"]!.code = "OP18-004";
    laterView.instances["p0-c10"]!.code = "OP18-006";
    laterView.instances["p0-c20"]!.code = "OP18-008";
    laterView.instances["p1-c1"]!.code = "OP18-111";

    const known = extractKnownCodes([
      { seq: 1, view, events: [] },
      { seq: 2, view: laterView, events: [] },
    ]);

    expect(known.get("p0-c1")).toBe("OP18-004");
    expect(known.get("p0-c10")).toBe("OP18-006");

    const { view: backfilled, knownHandRatio } = backfillHandOnlyView(
      view,
      0,
      known,
      [],
      false,
    );
    expect(knownHandRatio).toBe(0.5);
    expect(backfilled.instances["p0-c1"]!.code).toBe("OP18-004");
    expect(backfilled.instances["p0-c2"]!.code).toBe("hidden");
    expect(backfilled.instances["p0-c10"]!.code).toBe("hidden");
    expect(backfilled.instances["p0-c20"]!.code).toBe("hidden");
    expect(backfilled.instances["p1-c1"]!.code).toBe("hidden");
  });

  it("pads a partial seen human pool to 50 valid cards within the 4-copy cap", () => {
    const padded = padDeckTo50(
      "OP18-001",
      { "OP18-004": 3, "OP18-006": 2 },
      new Map(),
    );
    expect(padded).toHaveLength(50);
    const counts = new Map<string, number>();
    for (const c of padded) {
      expect(cardRegistry.has(c)).toBe(true);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    for (const n of counts.values()) expect(n).toBeLessThanOrEqual(4);
    expect(counts.get("OP18-004")).toBeGreaterThanOrEqual(3);
    expect(counts.get("OP18-006")).toBeGreaterThanOrEqual(2);
  });

  it("summarizes opponent next-turn threat vector and per-unit attacks", () => {
    const view = makeMinimalView();
    const cardRows = new Map([["OP18-004", 42]]);
    const known = new Map([["p0-c1", "OP18-004"]]);
    const summaries = summarizeOppTurns(
      [
        {
          seq: 1,
          view,
          events: [
            { type: "TURN_STARTED", player: 0, turnNumber: 4 },
            {
              type: "CARD_PLAYED",
              player: 0,
              instanceId: "p0-c1",
              code: "OP18-004",
              cost: 4,
            },
            { type: "ATTACK_DECLARED", attacker: "p0-c1", target: "p1-leader" },
            {
              type: "BATTLE_RESOLVED",
              attacker: "p0-c1",
              target: "p1-leader",
              attackerPower: 6000,
            },
            { type: "LIFE_LOST", player: 1, remaining: 3 },
            { type: "CARD_KO", instanceId: "p1-c5", code: "OP18-099" },
          ],
        },
      ],
      1,
      0,
      known,
      cardRows,
    );

    const s = summaries.get(4);
    expect(s).toBeDefined();
    expect(s!.playedRows).toEqual([42]);
    expect(s!.attacksByUnit["p0-c1"]).toBe(6000);
    expect(s!.threat).toHaveLength(12);
    expect(s!.threat[0]).toBeCloseTo(0.25);
    expect(s!.threat[1]).toBeCloseTo(0.4);
    expect(s!.threat[2]).toBe(1);
    expect(s!.threat[4]).toBe(1);
    expect(s!.threat[5]).toBeCloseTo(1 / 6);
    expect(s!.threat[6]).toBeCloseTo(6000 / 15000);
    expect(s!.threat[8]).toBeCloseTo(1 / 6);
    expect(s!.threat[9]).toBeCloseTo(0.2);
    expect(s!.threat[11]).toBe(1);
  });

  it("parses human-vs-human spectator wire logs with no observer seat", () => {
    const dir = mkdtempSync(join(tmpdir(), "hvh-replay-"));
    try {
      const logPath = join(dir, "spectator-match.jsonl");
      const v = makeMinimalView();
      const endView = structuredClone(v);
      endView.result = { kind: "win", winner: 1 };
      const lines = [
        JSON.stringify({
          dir: "in",
          message: { t: "state", seq: 1, events: [], view: v },
        }),
        JSON.stringify({
          dir: "in",
          message: { t: "state", seq: 2, events: [], view: v },
        }),
        JSON.stringify({
          dir: "in",
          message: { t: "state", seq: 3, events: [], view: v },
        }),
        JSON.stringify({
          dir: "in",
          message: { t: "state", seq: 4, events: [], view: endView },
        }),
      ];
      writeFileSync(logPath, `${lines.join("\n")}\n`);
      const parsed = parseWireLog(logPath);
      expect(parsed).not.toBeNull();
      expect(parsed!.observerSeat).toBeNull();
      expect(parsed!.winner).toBe(1);
      expect(parsed!.frames).toHaveLength(4);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("resets a midgame TableSnapshot in ml/bridge/server.ts with determinization", async () => {
    const p1Deck = padDeckTo50("OP18-001", {}, new Map());
    const p2Deck = padDeckTo50("OP18-079", {}, new Map());
    const snapshot: TableSnapshot = {
      version: SNAPSHOT_VERSION,
      turn: 5,
      turnPlayer: "p1",
      seat: "p1",
      step: { kind: "main" },
      first: "p1",
      players: {
        p1: {
          deckList: p1Deck,
          leader: {
            id: "p0-leader",
            cardNumber: "OP18-001",
            rested: false,
            don: 0,
          },
          hand: p1Deck
            .slice(0, 5)
            .map((cardNumber, i) => ({ id: `p0-h${i}`, cardNumber })),
          characters: [],
          stage: null,
          trash: [],
          life: 4,
          deckCount: 41,
          don: { active: 5, rested: 0 },
        },
        p2: {
          deckList: p2Deck,
          leader: {
            id: "p1-leader",
            cardNumber: "OP18-079",
            rested: false,
            don: 0,
          },
          hand: 5,
          characters: [],
          stage: null,
          trash: [],
          life: 4,
          deckCount: 41,
          don: { active: 4, rested: 0 },
        },
      },
    };

    const child = spawn("node_modules/.bin/tsx", ["ml/bridge/server.ts"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, SYS1_RENDER: "" },
    });
    const rl = createInterface({ input: child.stdout });
    const nextLine = (): Promise<Record<string, unknown>> =>
      new Promise((resolve, reject) => {
        rl.once("line", (line) => {
          resolve(JSON.parse(line) as Record<string, unknown>);
        });
        child.once("error", reject);
      });

    try {
      child.stdin.write(
        `${JSON.stringify({
          cmd: "reset",
          games: [
            {
              id: 0,
              p1: "replay:OP18-001",
              p2: "replay:OP18-079",
              seed: "s-a",
              snapshot,
            },
            {
              id: 1,
              p1: "replay:OP18-001",
              p2: "replay:OP18-079",
              seed: "s-b",
              snapshot,
            },
          ],
        })}\n`,
      );
      const reply = (await nextLine()) as {
        results: {
          id: number;
          done: boolean;
          failed?: unknown;
          turn?: number;
          seat?: string;
        }[];
      };
      expect(reply.results).toHaveLength(2);
      for (const r of reply.results) {
        expect(r.failed).toBeUndefined();
        expect(r.done).toBe(false);
        expect(r.turn).toBe(5);
        expect(r.seat).toBe("p1");
      }
    } finally {
      rl.close();
      child.kill();
    }
  }, 15_000);
});
