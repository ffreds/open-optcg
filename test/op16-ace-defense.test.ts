import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, instance, scenario } from "./support/index.js";

const ACE = "(Red) Portgas.D.Ace - Official Feature Deck";
// Use Katakuri so no matchup module intercepts ahead of op16-ace-defense.
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP16-001";
const MODULE = "op16-ace-defense";
const MAIN_MODULE = "op16-ace";

async function chosen(
  game: ReturnType<ReturnType<typeof scenario>["build"]>,
  disable: readonly string[] = [],
) {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

function newgateUnderAttack(
  seed: string,
  options: {
    life: number;
    threat?: boolean;
    hand?: readonly string[];
    attackerDon?: number;
  },
) {
  const board = [
    character("attacker", "OP14-101", { playedTurn: 1 }),
    ...(options.threat === true
      ? [character("threat", "OP14-101", { playedTurn: 1 })]
      : []),
  ];
  const scene = scenario()
    .decks(ACE, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .withRestedLeader("p2")
    .withBoard("p1", [
      character("newgate", "OP16-003", { playedTurn: 10, rested: true }),
    ])
    .withBoard("p2", board)
    .withHand(
      "p1",
      (options.hand ?? ["OP16-017"]).map((cardNumber, index) =>
        instance(index === 0 ? "oars" : `counter-${index}`, cardNumber),
      ),
    )
    .withLife("p1", options.life);
  if (options.attackerDon !== undefined) {
    scene.withGivenDon("p2", "attacker", options.attackerDon);
  }
  const game = scene.build();
  game.play({
    type: "attack",
    attackerInstanceId: "attacker",
    targetInstanceId: "newgate",
  });
  while (game.state.phase === "block") game.pass();
  return game;
}

describe("OP-16 Ace spends a Counter to keep its own big body", () => {
  it("saves Newgate with the 1000 while the turn is survivable", async () => {
    const game = newgateUnderAttack("ace-save", { life: 3 });
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
    if (action.type !== "counter") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("oars");
  });

  it("lets Newgate die once the module is off, which is the bug", async () => {
    const game = newgateUnderAttack("ace-save-off", { life: 3 });

    const action = await chosen(game, [MODULE]);
    expect(action.type).toBe("pass");
  });
});

describe("OP-16 Ace defends its body while the Leader is still in danger", () => {
  const posed = (seed: string) =>
    newgateUnderAttack(seed, { life: 1, threat: true });

  it("spends the Counter on Newgate anyway", async () => {
    const game = posed("ace-unsaveable");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
    if (action.type !== "counter") throw new Error("unreachable");
    expect(action.cardInstanceId).toBe("oars");
  });

  it("takes the K.O. once the module is off", async () => {
    const game = posed("ace-unsaveable-off");

    const action = await chosen(game, [MODULE]);
    expect(action.type).toBe("pass");
  });
});

describe("OP-16 Ace pays more than one card for its own 10000", () => {
  const posed = (seed: string) =>
    newgateUnderAttack(seed, {
      life: 3,
      hand: ["OP16-017", "OP13-007", "OP17-016"],
      attackerDon: 3,
    });

  it("opens a multi-card Counter line to keep it", async () => {
    const game = posed("ace-multi");
    expect(game.state.phase).toBe("counter");

    const action = await chosen(game);
    expect(action.type).toBe("counter");
  });

  it("declines the whole line once the module is off", async () => {
    const game = posed("ace-multi-off");

    const action = await chosen(game, [MODULE]);
    expect(action.type).toBe("pass");
  });
});

function twoAttacksAtTheLeader(seed: string, secondDon = 1) {
  return scenario()
    .decks(ACE, OPPONENT)
    .seed(seed)
    .atTurn(12, { active: "p2" })
    .withRestedLeader("p2")
    .withBoard("p1", [character("luffy", "OP16-015", { playedTurn: 10 })])
    .withBoard("p2", [
      character("first", "ST31-002", { playedTurn: 1 }),
      character("second", "ST31-002", { playedTurn: 1 }),
    ])
    .withHand("p1", [
      instance("marco-1", "OP16-014"),
      instance("marco-2", "OP16-014"),
    ])
    .withGivenDon("p2", "second", secondDon)
    .withLife("p1", 3)
    .build();
}

async function defend(
  game: ReturnType<typeof twoAttacksAtTheLeader>,
  attacker: string,
  disable: readonly string[] = [],
): Promise<string | undefined> {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  game.play({
    type: "attack",
    attackerInstanceId: attacker,
    targetInstanceId: "p1-leader",
  });
  let offered: string | undefined;
  while (game.state.activeAttack && game.state.activePlayer === "p1") {
    const action = await agent.chooseAction(observe(game.state, "p1"));
    if (
      offered === undefined &&
      action.type === "resolve-effect" &&
      action.sourceCardNumber === "OP16-015"
    ) {
      offered = action.optionId;
    }
    game.submit(action);
  }
  return offered;
}

describe("OP-16 Ace pays for the 7000 once a turn, not once an attack", () => {
  it("pays on the first attack and declines on the second", async () => {
    const game = twoAttacksAtTheLeader("ace-7000-twice");

    expect(await defend(game, "first")).toBe("apply");
    expect(game.state.players.p1.leaderBasePowers?.[0]?.value).toBe(7000);

    expect(await defend(game, "second")).toBe("skip");
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "marco-2",
    );
  });

  it("declines against an attack the 7000 has already turned away", async () => {
    const game = twoAttacksAtTheLeader("ace-7000-already-safe", 0);

    expect(await defend(game, "first")).toBe("apply");
    expect(await defend(game, "second")).toBe("skip");
    expect(game.state.players.p1.hand.map((card) => card.instanceId)).toContain(
      "marco-2",
    );
  });

  it("pays a second time once the module is off, which is the bug", async () => {
    const game = twoAttacksAtTheLeader("ace-7000-twice-off");

    expect(await defend(game, "first", [MAIN_MODULE])).toBe("apply");
    expect(await defend(game, "second", [MAIN_MODULE])).toBe("apply");
    expect(
      game.state.players.p1.trash.map((card) => card.instanceId),
    ).toContain("marco-2");
  });
});
