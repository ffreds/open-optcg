import { describe, expect, it } from "vitest";
import { assertGameStateInvariants, observe } from "@one-piece-sim/engine-core";
import { cardRegistry } from "@one-piece-sim/cards";
import { deckManifests } from "@one-piece-sim/decks";
import { CompactModel, type CompactPack } from "@one-piece-sim/agents/scorer";
import {
  CARD_NUMBERS,
  GLOBAL_NUMBERS,
  KINDS,
  OPTION_NUMBERS,
  TYPES,
  ZONES,
} from "../packages/agents/src/scorer/compact.js";
import type { Tensor } from "../packages/agents/src/scorer/model.js";
import {
  chooseWithCliffLookahead,
  determinizeForViewer,
  isCliffDecision,
} from "../tools/table-bridge/cliff-lookahead.js";
import { Decider } from "../tools/table-bridge/decide.js";
import { character, copies, instance, scenario } from "./support/index.js";

const CARDS = [...cardRegistry.keys()].sort();

function naiveCliffBlindModel(): CompactModel {
  const d = 8;
  const tensors = new Map<string, Tensor>();
  const zeros = (name: string, shape: number[]) => {
    tensors.set(name, {
      data: new Float32Array(shape.reduce((a, b) => a * b, 1)),
      shape,
    });
  };
  const linear = (name: string, input: number, output: number) => {
    zeros(`${name}.w`, [input, output]);
    zeros(`${name}.b`, [output]);
  };
  const mlp = (name: string, input: number) => {
    linear(`${name}.layers.0`, input, d);
    linear(`${name}.layers.2`, d, d);
  };
  const norm = (name: string) => {
    tensors.set(`${name}.weight`, {
      data: new Float32Array(d).fill(1),
      shape: [d],
    });
    zeros(`${name}.bias`, [d]);
  };

  zeros("card.weight", [CARDS.length + 1, d]);
  zeros("zone.weight", [ZONES.length, d]);

  // Channel 1 = 1.0 prevents LayerNorm from collapsing scalar-multiple type vectors (+3 vs +1) to identical directions.
  const typeData = new Float32Array(TYPES.length * d);
  for (let t = 0; t < TYPES.length; t += 1) typeData[t * d + 1] = 1.0;
  typeData[TYPES.indexOf("attack") * d] = 3.0;
  typeData[TYPES.indexOf("pass") * d] = 1.0;
  typeData[TYPES.indexOf("block") * d] = -2.0;
  tensors.set("type.weight", { data: typeData, shape: [TYPES.length, d] });

  const kindData = new Float32Array(KINDS.length * d);
  kindData[KINDS.indexOf("confirm") * d] = 3.0;
  kindData[KINDS.indexOf("skip") * d] = -2.0;
  tensors.set("kind.weight", { data: kindData, shape: [KINDS.length, d] });

  mlp("card_num", CARD_NUMBERS);
  mlp("glob", GLOBAL_NUMBERS);
  mlp("option_num", OPTION_NUMBERS);
  for (const name of ["option_card", "searched_card", "ptr1", "ptr2", "pool"]) {
    linear(name, d, d);
  }
  norm("blocks.0.norm1");
  linear("blocks.0.qkv", d, 3 * d);
  linear("blocks.0.out", d, d);
  norm("blocks.0.norm2");
  linear("blocks.0.ff.layers.0", d, 4 * d);
  linear("blocks.0.ff.layers.2", 4 * d, d);
  norm("norm");

  const p0 = new Float32Array(d * d);
  p0[0] = 1.0;
  tensors.set("policy.layers.0.w", { data: p0, shape: [d, d] });
  zeros("policy.layers.0.b", [d]);
  const p2 = new Float32Array(d * d);
  p2[0] = 1.0;
  tensors.set("policy.layers.2.w", { data: p2, shape: [d, d] });
  zeros("policy.layers.2.b", [d]);
  const pout = new Float32Array(d);
  pout[0] = 1.0;
  tensors.set("policy_out.w", { data: pout, shape: [d, 1] });
  zeros("policy_out.b", [1]);

  mlp("value", d);
  linear("value_out", d, 1);

  return new CompactModel(
    { d, layers: 1, heads: 2, cards: CARDS.length },
    tensors,
    CARDS,
  );
}

describe("table-bridge gated non-cheating cliff lookahead", () => {
  it("determinizes hidden cards while preserving invariants, viewer hand, and face-up Life", () => {
    const game = scenario()
      .decks(
        "(Blue) Rocks.D.Xebec - Official Feature Deck",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("det-invariants")
      .atTurn(7, { active: "p1" })
      .withLife("p1", [
        instance("p1-life-up", "OP17-046", { faceUp: true }),
        instance("p1-life-down", "OP17-054"),
      ])
      .build();

    const obs = observe(game.state, "p1");
    const origHand = game.state.players.p1.hand.map((c) => c.instanceId);
    const detA = determinizeForViewer(
      game.state,
      "p1",
      obs.legalActions,
      "seed-a",
    );
    const detB = determinizeForViewer(
      game.state,
      "p1",
      obs.legalActions,
      "seed-b",
    );

    assertGameStateInvariants(detA);
    assertGameStateInvariants(detB);
    expect(detA.players.p1.hand.map((c) => c.instanceId)).toEqual(origHand);
    expect(detA.players.p1.life[0]?.instanceId).toBe("p1-life-up");
    expect(detA.players.p1.life[0]?.faceUp).toBe(true);
    expect(detA.players.p2.deck.map((c) => c.instanceId).join(",")).not.toEqual(
      detB.players.p2.deck.map((c) => c.instanceId).join(","),
    );
  });

  it("overrides 1-ply self-deckout on OP17-039 Rocks.D.Xebec at deck = 2 and deck = 3 to skip", async () => {
    const model = naiveCliffBlindModel();
    const p1Deck = "(Blue) Rocks.D.Xebec - Official Feature Deck";
    const p2Deck = "(Red) Monkey.D.Luffy - Starter Deck 31";
    const ownDeck = { ...deckManifests[p1Deck]!.cards };

    for (const deckLeft of [2, 3] as const) {
      const game = scenario()
        .decks(p1Deck, p2Deck)
        .seed(`cliff-xebec-d${String(deckLeft)}`)
        .atTurn(19, { active: "p1" })
        .bareTable()
        .withDeckTop("p1", copies(deckLeft + 2, "OP17-054", "p1d"))
        .withDeckTop("p2", copies(12, "ST31-003", "p2d"))
        .withLife("p1", 2)
        .withLife("p2", 1)
        .withHand("p1", [
          instance("h1", "OP17-054"),
          instance("h2", "OP17-054"),
        ])
        .withHand("p2", copies(2, "ST31-003", "p2h"))
        .withDon("p1", { active: 0, rested: 10 })
        .withTrash("p1", copies(15, "OP17-048", "p1t"))
        .build();
      game.play({
        type: "attack",
        attackerInstanceId: "p1-leader",
        targetInstanceId: "p2-leader",
      });
      const obs = observe(game.state, "p1");
      expect(isCliffDecision(obs, obs.legalActions)).toBe(true);

      const res = await chooseWithCliffLookahead(
        game.state,
        "p1",
        obs,
        model,
        model,
        ownDeck,
      );
      expect(res.overridden).toBe(true);
      expect(res.action.type).toBe("resolve-effect");
      if (res.action.type === "resolve-effect") {
        expect(res.action.option.kind).toBe("skip");
      }
    }
  });

  it("overrides 1-ply Do-not-block at 0 Life when conserving Counter is needed against follow-up attackers", async () => {
    const model = naiveCliffBlindModel();
    const p1Deck = "(Red) Monkey.D.Luffy - Starter Deck 31";
    const p2Deck = "(Blue) Rocks.D.Xebec - Official Feature Deck";
    const ownDeck = { ...deckManifests[p2Deck]!.cards };

    const game = scenario()
      .decks(p1Deck, p2Deck)
      .seed("cliff-unblockable-block-first")
      .atTurn(11, { active: "p1" })
      .bareTable()
      .withDeckTop("p1", copies(18, "ST31-003", "p1d"))
      .withDeckTop("p2", copies(18, "OP17-054", "p2d"))
      .withLife("p1", 2)
      .withLife("p2", 0)
      .withBoard("p1", [
        character("unblockable6k", "ST31-002", {
          playedTurn: 9,
          unblockableUntilTurn: 11,
        }),
      ])
      .withBoard("p2", [character("gloriosa1", "OP17-046", { playedTurn: 10 })])
      .withHand("p2", [
        instance("c2k", "ST21-002"),
        instance("fodder", "OP17-054"),
      ])
      .withDon("p1", { active: 0, rested: 10 })
      .build();
    game.play({
      type: "attack",
      attackerInstanceId: "p1-leader",
      targetInstanceId: "p2-leader",
    });

    const obs = observe(game.state, "p2");
    expect(isCliffDecision(obs, obs.legalActions)).toBe(true);
    const res = await chooseWithCliffLookahead(
      game.state,
      "p2",
      obs,
      model,
      model,
      ownDeck,
    );
    expect(res.overridden).toBe(true);
    expect(res.action.type).toBe("block");
  });

  it("drives Decider.decide(snapshot) end-to-end across non-cliff and 0-Life cliff frames without deferring", async () => {
    const modelPath = new URL(
      "../packages/web/src/scorer-model.json",
      import.meta.url,
    );
    const fs = await import("node:fs");
    if (!fs.existsSync(modelPath)) return;
    const pack = JSON.parse(fs.readFileSync(modelPath, "utf8")) as CompactPack;
    const decider = new Decider({ pack, adapters: [], release: "test" });
    const deckId = "(Red) Monkey.D.Luffy - Starter Deck 31";
    const deckList = Object.entries(deckManifests[deckId]!.cards).flatMap(
      ([card, count]) => Array<string>(count).fill(card),
    );
    const basePlayers = (life: number) => ({
      p1: {
        leader: {
          id: "opp-l",
          cardNumber: "ST31-001",
          rested: true,
          don: 0,
          power: 5000,
        },
        hand: 5,
        characters: [],
        stage: null,
        trash: [],
        life: 4,
        deckCount: 30,
        don: { active: 0, rested: 5 },
      },
      p2: {
        deckList,
        leader: {
          id: "our-l",
          cardNumber: "ST31-001",
          rested: false,
          don: 0,
          power: 5000,
        },
        hand: [
          { id: "h1", cardNumber: "ST21-002" },
          { id: "h2", cardNumber: "ST31-003" },
        ],
        characters: [],
        stage: null,
        trash: [],
        life,
        deckCount: 25,
        don: { active: 6, rested: 0 },
      },
    });

    const nonCliffMain = await decider.decide({
      version: 1,
      turn: 6,
      turnPlayer: "p2",
      seat: "p2",
      step: { kind: "main" },
      players: basePlayers(4),
    });
    expect(nonCliffMain.move.kind).not.toBe("defer");

    const zeroLifeCounter = await decider.decide({
      version: 1,
      turn: 7,
      turnPlayer: "p1",
      seat: "p2",
      step: {
        kind: "counter",
        attacker: "opp-l",
        target: "our-l",
        attackPower: 5000,
      },
      players: basePlayers(0),
    });
    expect(zeroLifeCounter.move.kind).toBe("counter");
  });
});
