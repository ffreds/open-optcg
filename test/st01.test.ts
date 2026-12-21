import { describe, expect, it } from "vitest";
import { currentPower } from "@one-piece-sim/engine-core";
import {
  character,
  covers,
  instance,
  scenario,
  type Game,
} from "./support/index.js";

const P1 = "(Red) Monkey.D.Luffy - Starter Deck 31";
const P2 = "(Green) Roronoa Zoro - Starter Deck 32";

const table = (seed: string) =>
  scenario().decks(P1, P2).seed(seed).atTurn(11, { active: "p1" }).bareTable();

function drive(game: Game, ...picks: string[]) {
  const queue = [...picks];
  for (let guard = 0; guard < 40 && game.state.pendingEffect; guard++) {
    const options = game
      .legalActions()
      .filter((action) => action.type === "resolve-effect")
      .map((action) => action.optionId);
    const index = queue.findIndex((id) => options.includes(id));
    const pick =
      index >= 0
        ? queue.splice(index, 1)[0]!
        : options.includes("apply")
          ? "apply"
          : options[0]!;
    game.play({ type: "resolve-effect", optionId: pick });
  }
}

describe("ST01-011 Brook", () => {
  covers("ST01-011", "[On Play]");

  it("gives two rested DON!! to the Leader", () => {
    const game = table("st01-brook-leader")
      .withHand("p1", [instance("brook", "ST01-011")])
      .withDon("p1", { active: 6, rested: 2 })
      .build();
    const attached = game.state.players.p1.leaderAttachedDon.length;

    game.play({ type: "play-card", cardNumber: "ST01-011" });
    drive(game, "p1-leader");

    expect(game.state.players.p1.leaderAttachedDon).toHaveLength(attached + 2);
  });

  it("gives both to one Character instead", () => {
    const game = table("st01-brook-character")
      .withHand("p1", [instance("brook", "ST01-011")])
      .withBoard("p1", [character("luffy", "ST23-004")])
      .withDon("p1", { active: 6, rested: 2 })
      .build();

    game.play({ type: "play-card", cardNumber: "ST01-011" });
    drive(game, "luffy");

    const luffy = game.state.players.p1.board.find(
      (card) => card.instanceId === "luffy",
    )!;
    expect(luffy.attachedDon).toHaveLength(2);
  });
});

const attack = (game: Game, attackerInstanceId: string, target = "p2-leader") =>
  game.play({ type: "attack", attackerInstanceId, targetInstanceId: target });

const blockers = (game: Game) =>
  game
    .legalActions("p2")
    .flatMap((action) =>
      action.type === "block" ? [action.blockerInstanceId] : [],
    );

const boardCard = (game: Game, player: "p1" | "p2", id: string) =>
  game.state.players[player].board.find((card) => card.instanceId === id);

const sunnyBlockers = () => [
  character("chopper", "ST01-006"),
  character("kid", "ST02-013"),
];

describe("ST01-001 Monkey.D.Luffy (Leader)", () => {
  covers("ST01-001", "[Activate: Main]");

  it("gives one rested DON!! to a Character, once per turn", () => {
    const game = table("st01-001-give")
      .withLeader("p1", "ST01-001")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withDon("p1", { rested: 2 })
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "p1-leader" });
    drive(game, "zoro");

    expect(boardCard(game, "p1", "zoro")?.attachedDon).toHaveLength(1);
    expect(game.state.players.p1.restedDon).toHaveLength(1);
    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "p1-leader",
        ),
    ).toBe(false);
  });
});

describe("ST01-002 Usopp", () => {
  covers("ST01-002", "[When Attacking]", "[Trigger]");

  it("with DON!! x2, shuts off Blockers of 5000 or more for the battle", () => {
    const game = table("st01-002-blockers")
      .withBoard("p1", [character("usopp", "ST01-002")])
      .withBoard("p2", sunnyBlockers())
      .withLife("p2", 3)
      .withGivenDon("p1", "usopp", 2)
      .build();

    attack(game, "usopp");
    drive(game);

    expect(blockers(game)).toEqual(["chopper"]);
  });

  it("with one DON!! leaves every Blocker available", () => {
    const game = table("st01-002-one-don")
      .withBoard("p1", [character("usopp", "ST01-002")])
      .withBoard("p2", sunnyBlockers())
      .withLife("p2", 3)
      .withGivenDon("p1", "usopp", 1)
      .build();

    attack(game, "usopp");
    drive(game);

    expect(blockers(game).sort()).toEqual(["chopper", "kid"]);
  });

  it("plays itself from Life", () => {
    const game = table("st01-002-trigger")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withLife("p2", [instance("usopp", "ST01-002"), instance("x", "FIX-001")])
      .build();

    attack(game, "zoro");
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    drive(game);

    expect(boardCard(game, "p2", "usopp")).toBeDefined();
  });
});

describe("ST01-004 Sanji", () => {
  covers("ST01-004", "static");

  const fresh = (seed: string, don: number) =>
    table(seed)
      .withBoard("p1", [character("sanji", "ST01-004", { playedTurn: 11 })])
      .withLife("p2", 3)
      .withGivenDon("p1", "sanji", don)
      .build();

  const canSwing = (game: Game) =>
    game
      .legalActions()
      .some(
        (action) =>
          action.type === "attack" && action.attackerInstanceId === "sanji",
      );

  it("attacks the turn it is played with DON!! x2", () => {
    expect(canSwing(fresh("st01-004-rush", 2))).toBe(true);
  });

  it("waits a turn with only one DON!!", () => {
    expect(canSwing(fresh("st01-004-no-rush", 1))).toBe(false);
  });
});

describe("ST01-005 Jinbe", () => {
  covers("ST01-005", "[When Attacking]");

  it("pumps another card +1000 for the turn", () => {
    const game = table("st01-005-buff")
      .withBoard("p1", [
        character("jinbe", "ST01-005"),
        character("zoro", "ST01-013"),
      ])
      .withLife("p2", 3)
      .withGivenDon("p1", "jinbe", 1)
      .build();

    attack(game, "jinbe");
    drive(game, "zoro");

    expect(currentPower(game.state, "p1", "zoro")).toBe(6_000);
  });

  it("never offers itself as the target", () => {
    const game = table("st01-005-not-self")
      .withBoard("p1", [character("jinbe", "ST01-005")])
      .withLife("p2", 3)
      .withGivenDon("p1", "jinbe", 1)
      .build();

    attack(game, "jinbe");

    const options = game
      .legalActions()
      .flatMap((action) =>
        action.type === "resolve-effect" ? [action.optionId] : [],
      );
    expect(options).not.toContain("jinbe");
  });
});

describe("ST01-006 Tony Tony.Chopper", () => {
  covers("ST01-006", "[Blocker]");

  it("can block", () => {
    const game = table("st01-006-block")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withBoard("p2", [character("chopper", "ST01-006")])
      .withLife("p2", 3)
      .build();

    attack(game, "zoro");
    drive(game);

    expect(blockers(game)).toEqual(["chopper"]);
  });
});

describe("ST01-007 Nami", () => {
  covers("ST01-007", "[Activate: Main]");

  it("gives one rested DON!! to the Leader, once per turn", () => {
    const game = table("st01-007-give")
      .withBoard("p1", [character("nami", "ST01-007")])
      .withDon("p1", { rested: 2 })
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "nami" });
    drive(game, "p1-leader");

    expect(game.state.players.p1.leaderAttachedDon).toHaveLength(1);
    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "activate-main" &&
            action.sourceInstanceId === "nami",
        ),
    ).toBe(false);
  });
});

describe("ST01-012 Monkey.D.Luffy", () => {
  covers("ST01-012", "[Rush]", "[When Attacking]");

  it("attacks the turn it is played", () => {
    const game = table("st01-012-rush")
      .withBoard("p1", [character("luffy", "ST01-012", { playedTurn: 11 })])
      .withLife("p2", 3)
      .build();

    expect(
      game
        .legalActions()
        .some(
          (action) =>
            action.type === "attack" && action.attackerInstanceId === "luffy",
        ),
    ).toBe(true);
  });

  it("with DON!! x2, the opponent cannot block at all", () => {
    const game = table("st01-012-no-block")
      .withBoard("p1", [character("luffy", "ST01-012")])
      .withBoard("p2", sunnyBlockers())
      .withLife("p2", 3)
      .withGivenDon("p1", "luffy", 2)
      .build();

    attack(game, "luffy");
    drive(game);

    expect(blockers(game)).toEqual([]);
  });

  it("with one DON!!, Blockers still work", () => {
    const game = table("st01-012-one-don")
      .withBoard("p1", [character("luffy", "ST01-012")])
      .withBoard("p2", sunnyBlockers())
      .withLife("p2", 3)
      .withGivenDon("p1", "luffy", 1)
      .build();

    attack(game, "luffy");
    drive(game);

    expect(blockers(game).sort()).toEqual(["chopper", "kid"]);
  });
});

describe("ST01-013 Roronoa Zoro", () => {
  covers("ST01-013", "static");

  it("is 7000 on its own turn with one DON!!", () => {
    const game = table("st01-013-own-turn")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withGivenDon("p1", "zoro", 1)
      .build();

    expect(currentPower(game.state, "p1", "zoro")).toBe(7_000);
  });

  it("is 5000 with no DON!!", () => {
    const game = table("st01-013-bare")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .build();

    expect(currentPower(game.state, "p1", "zoro")).toBe(5_000);
  });
});

describe("ST01-014 Guard Point", () => {
  covers("ST01-014", "[Counter]", "[Trigger]");

  it("adds 3000 for the battle", () => {
    const game = scenario()
      .decks(P1, P2)
      .seed("st01-014-counter")
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withHand("p1", [instance("guard", "ST01-014")])
      .withLife("p1", 3)
      .build();

    game.play({ type: "attack", targetInstanceId: "p1-leader" });
    drive(game);
    game.pass();
    game.play({ type: "activate-counter-event", cardNumber: "ST01-014" });
    drive(game, "p1-leader");

    expect(game.state.activeAttack?.counterPower).toBe(3_000);
  });

  it("gives +1000 for the turn off a Life card", () => {
    const game = table("st01-014-trigger")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withBoard("p2", [character("target", "FIX-001")])
      .withLife("p2", [instance("guard", "ST01-014"), instance("x", "FIX-001")])
      .build();
    const before = currentPower(game.state, "p2", "target");

    attack(game, "zoro");
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    drive(game, "target");

    expect(currentPower(game.state, "p2", "target")).toBe(before + 1_000);
  });
});

describe("ST01-015 Gum-Gum Jet Pistol", () => {
  covers("ST01-015", "[Main]", "[Trigger]");

  it("K.O.s a 6000 but cannot reach a 7000", () => {
    const game = table("st01-015-main")
      .withHand("p1", [instance("pistol", "ST01-015")])
      .withBoard("p2", [
        character("six", "ST01-012"),
        character("seven", "ST02-013"),
      ])
      .build();

    game.play({ type: "activate-main", cardNumber: "ST01-015" });
    const options = game
      .legalActions()
      .flatMap((action) =>
        action.type === "resolve-effect" ? [action.optionId] : [],
      );
    expect(options).not.toContain("seven");
    drive(game, "six");

    expect(boardCard(game, "p2", "six")).toBeUndefined();
    expect(boardCard(game, "p2", "seven")).toBeDefined();
  });

  it("does the same off a Life card", () => {
    const game = table("st01-015-trigger")
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withLife("p2", [
        instance("pistol", "ST01-015"),
        instance("x", "FIX-001"),
      ])
      .build();

    attack(game, "zoro");
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    drive(game, "zoro");

    expect(boardCard(game, "p1", "zoro")).toBeUndefined();
  });
});

describe("ST01-016 Diable Jambe", () => {
  covers("ST01-016", "[Main]", "[Trigger]");

  it("lets the chosen Straw Hat attack past every Blocker this turn", () => {
    const game = table("st01-016-main")
      .withHand("p1", [instance("jambe", "ST01-016")])
      .withBoard("p1", [character("zoro", "ST01-013")])
      .withBoard("p2", sunnyBlockers())
      .withLife("p2", 3)
      .build();

    game.play({ type: "activate-main", cardNumber: "ST01-016" });
    drive(game, "zoro");
    attack(game, "zoro");
    drive(game);

    expect(blockers(game)).toEqual([]);
  });

  it("K.O.s a cost-3-or-less Blocker off a Life card", () => {
    const game = table("st01-016-trigger")
      .withBoard("p1", [
        character("zoro", "ST01-013"),
        character("chopper", "ST01-006"),
      ])
      .withLife("p2", [instance("jambe", "ST01-016"), instance("x", "FIX-001")])
      .build();

    attack(game, "zoro");
    while (game.state.phase === "block" || game.state.phase === "counter") {
      game.pass();
    }
    game.play({ type: "resolve-trigger", summary: "Activate Trigger" });
    drive(game, "chopper");

    expect(boardCard(game, "p1", "chopper")).toBeUndefined();
  });
});

describe("ST01-017 Thousand Sunny", () => {
  covers("ST01-017", "[Activate: Main]");

  it("rests to pump a Straw Hat +1000 for the turn", () => {
    const game = table("st01-017-sunny")
      .withStage("p1", instance("sunny", "ST01-017"))
      .withBoard("p1", [character("zoro", "ST01-013")])
      .build();

    game.play({ type: "activate-main", sourceInstanceId: "sunny" });
    drive(game, "zoro");

    expect(game.state.players.p1.stage?.rested).toBe(true);
    expect(currentPower(game.state, "p1", "zoro")).toBe(6_000);
  });
});
